// Real backend: Supabase (Auth with email one-time code, Postgres, Storage).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { CONFIG } from './config.js';

const BUCKET = 'listing-photos';
const CARD_FIELDS = 'id,title,price,category,size,condition,photos,created_at,status';

function friendly(e) {
  const m = e?.message || String(e);
  if (e?.code === '23505' && /duplicate/i.test(m)) {
    if (/reports/i.test(m)) return 'You have already reported this listing.';
    return 'You already have an active listing with this title. Mark the old one as sold or delete it first.';
  }
  if (/ACTIVE_LIMIT/.test(m)) return `You can have at most ${CONFIG.MAX_ACTIVE_LISTINGS} active listings at a time.`;
  if (/Database error saving new user|WARWICK_ONLY/i.test(m)) return 'Only University of Warwick email addresses can sign up.';
  if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a minute and try again.';
  if (/expired|invalid/i.test(m) && /token|otp|code/i.test(m)) return 'This code is invalid or has expired.';
  if (/row-level security/i.test(m)) return 'You are not allowed to do that.';
  return m;
}

export function createSupabaseApi() {
  const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  const check = ({ data, error }) => { if (error) throw new Error(friendly(error)); return data; };
  const uid = async () => (await sb.auth.getSession()).data.session?.user?.id;
  const clean = (s) => String(s).replace(/[%_,()*\\"']/g, ' ').trim();

  const api = {
    photoUrl(path) {
      if (!path) return '';
      if (/^(data:|blob:|https?:)/.test(path)) return path;
      return `${CONFIG.SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
    },

    // ── Auth ──────────────────────────────────────────────
    async getUser() {
      const { data } = await sb.auth.getSession();
      return data.session?.user ?? null;
    },
    async sendCode(email) {
      check(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }));
    },
    async verifyCode(email, token) {
      return check(await sb.auth.verifyOtp({ email, token, type: 'email' })).user;
    },
    async signOut() { await sb.auth.signOut(); },

    // { first_name, last_name, banned, is_admin } or null if not registered yet
    async me() { return check(await sb.rpc('me')); },

    async createProfile({ first_name, last_name }) {
      const user = await api.getUser();
      check(await sb.from('profiles').insert({ id: user.id, email: user.email, first_name, last_name }));
    },

    // ── Listings ──────────────────────────────────────────
    async searchListings(f, page = 0) {
      const size = CONFIG.PAGE_SIZE;
      let q = sb.from('listings').select(CARD_FIELDS, { count: 'exact' }).eq('status', 'active');
      if (f.q && clean(f.q)) { const s = clean(f.q); q = q.or(`title.ilike.%${s}%,description.ilike.%${s}%`); }
      if (f.cat) q = q.eq('category', f.cat);
      if (f.size) q = q.eq('size', f.size);
      if (f.cond?.length) q = q.in('condition', f.cond);
      if (f.min !== '' && f.min != null) q = q.gte('price', Number(f.min));
      if (f.max !== '' && f.max != null) q = q.lte('price', Number(f.max));
      if (f.sort === 'price_asc') q = q.order('price', { ascending: true });
      else if (f.sort === 'price_desc') q = q.order('price', { ascending: false });
      q = q.order('created_at', { ascending: false }).range(page * size, page * size + size - 1);
      const { data, count, error } = await q;
      if (error) throw new Error(friendly(error));
      return { items: data, hasMore: (count ?? 0) > (page + 1) * size, total: count ?? 0 };
    },

    async getListing(id) {
      return check(await sb.from('listings')
        .select('*, seller:profiles(first_name,last_name)').eq('id', id).maybeSingle());
    },

    async createListing(fields, blobs) {
      const me = await uid();
      const id = crypto.randomUUID();
      const paths = [];
      try {
        for (let i = 0; i < blobs.length; i++) {
          const path = `${me}/${id}/${i}-${Math.random().toString(36).slice(2, 8)}.jpg`;
          check(await sb.storage.from(BUCKET).upload(path, blobs[i], { contentType: 'image/jpeg' }));
          paths.push(path);
        }
        check(await sb.from('listings').insert({ ...fields, id, seller_id: me, photos: paths }));
        return id;
      } catch (e) {
        if (paths.length) await sb.storage.from(BUCKET).remove(paths);
        throw e;
      }
    },

    async myListings() {
      return check(await sb.from('listings').select('*')
        .eq('seller_id', await uid()).order('created_at', { ascending: false }));
    },

    async markSold(id) { check(await sb.from('listings').update({ status: 'sold' }).eq('id', id)); },

    async deleteListing(l) {
      check(await sb.from('listings').delete().eq('id', l.id));
      if (l.photos?.length) await sb.storage.from(BUCKET).remove(l.photos);
    },

    async reportListing(listing_id, reason, details) {
      check(await sb.from('reports').insert({ listing_id, reporter_id: await uid(), reason, details: details || null }));
    },

    // ── Admin ─────────────────────────────────────────────
    async listReports() {
      return check(await sb.from('reports')
        .select('id,reason,details,status,created_at, listing:listings(id,title,status,seller_id,photos,contact_email), reporter:profiles(first_name,last_name)')
        .eq('status', 'open').order('created_at', { ascending: false }));
    },
    async resolveReport(id, status) {
      check(await sb.from('reports').update({ status }).eq('id', id));
    },
    async removeListing(id) {
      check(await sb.from('listings').update({ status: 'removed' }).eq('id', id));
      check(await sb.from('reports').update({ status: 'resolved' }).eq('listing_id', id).eq('status', 'open'));
    },
    async setBan(user_id, banned) {
      check(await sb.rpc('admin_set_ban', { target: user_id, value: banned }));
    },
    async adminStats() {
      const count = async (q) => { const { count, error } = await q; if (error) throw new Error(friendly(error)); return count ?? 0; };
      const head = (t) => sb.from(t).select('id', { count: 'exact', head: true });
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
      const [users, active, sold, sold7] = await Promise.all([
        count(head('profiles')),
        count(head('listings').eq('status', 'active')),
        count(head('listings').eq('status', 'sold')),
        count(head('listings').eq('status', 'sold').gte('sold_at', weekAgo)),
      ]);
      return { users, active, sold, sold7 };
    },
    async adminSearchListings(qs) {
      let q = sb.from('listings').select(CARD_FIELDS + ',seller_id,contact_email, seller:profiles(first_name,last_name)')
        .order('created_at', { ascending: false }).limit(60);
      if (qs && clean(qs)) q = q.or(`title.ilike.%${clean(qs)}%,contact_email.ilike.%${clean(qs)}%`);
      return check(await q);
    },
  };
  return api;
}
