// In-memory fake backend so the site can be previewed without Supabase.
// Same interface as api-supabase.js. Everything resets on page reload.
import { CONFIG } from './config.js';
import { universityForEmail } from './constants.js';

const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const DAY = 864e5;

function placeholder(label, hue) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
<stop offset="0" stop-color="hsl(${hue},38%,90%)"/><stop offset="1" stop-color="hsl(${hue},34%,76%)"/></linearGradient></defs>
<rect width="800" height="1000" fill="url(#g)"/>
<ellipse cx="400" cy="760" rx="230" ry="26" fill="hsl(${hue},30%,62%)" opacity=".45"/>
<rect x="250" y="330" width="300" height="410" rx="28" fill="hsl(${hue},30%,96%)"/>
<rect x="250" y="330" width="300" height="70" rx="28" fill="hsl(${hue},40%,55%)" opacity=".35"/>
<text x="400" y="590" font-family="Helvetica,Arial,sans-serif" font-size="44" font-weight="600" text-anchor="middle" fill="hsl(${hue},40%,28%)">${label}</text>
</svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

const SELLERS = {
  s1: { first_name: 'Amelia', last_name: 'Clarke', uni: 'university-of-leeds', domain: 'leeds.ac.uk' },
  s2: { first_name: 'Rohan', last_name: 'Patel', uni: 'university-of-bristol', domain: 'bristol.ac.uk' },
  s3: { first_name: 'Li', last_name: 'Wei', uni: 'university-of-manchester', domain: 'student.manchester.ac.uk' },
  s4: { first_name: 'Hannah', last_name: 'Okafor', uni: 'university-of-edinburgh', domain: 'ed.ac.uk' },
};

const seed = [
  ['s1', 'IKEA MALM desk, white', 'Sturdy desk, 140×65 cm. Small scratch on the left side. Collection from campus halls, I can help carry it to the car park.', 'furniture', null, 'good', 35, 'Desk', 28, 2],
  ['s2', 'Dell 27" monitor (P2722H)', '1080p IPS monitor with HDMI + DisplayPort cables. Perfect for second-screen study setup.', 'electronics', null, 'like_new', 90, 'Monitor', 260, 0.2],
  ['s3', 'North Face puffer jacket', 'Black, 700-fill. Worn one winter, very warm. Selling because I am going back home.', 'clothing', 'M', 'like_new', 70, 'Jacket', 220, 1],
  ['s4', 'Kettle + toaster set', 'Matching set, both work perfectly. Moving out of halls, need gone by Friday.', 'kitchen', null, 'good', 12, 'Kettle', 30, 0.5],
  ['s1', 'Operations Management (Slack, 10th ed.)', 'Core first-year business textbook. A few highlighted pages, otherwise clean.', 'books', null, 'good', 25, 'Textbook', 200, 3],
  ['s2', 'Hybrid bike, 54 cm frame', 'Gears recently serviced, includes D-lock and lights. Great for getting around the city.', 'bikes', null, 'good', 120, 'Bike', 160, 4],
  ['s3', 'Nike Air Force 1', 'White, worn a handful of times. Original box included.', 'shoes', 'UK 8', 'like_new', 45, 'Trainers', 10, 1.5],
  ['s4', 'Yoga mat + resistance bands', 'Mat is 6 mm, bands are 3 strengths. Cleaned.', 'sports', null, 'good', 0, 'Yoga mat', 120, 6],
  ['s1', 'Desk lamp with USB charger', 'Warm/cool light, dimmable. Free to whoever picks it up first.', 'electronics', null, 'fair', 8, 'Lamp', 45, 7],
  ['s2', 'Wool coat, camel', 'Classic long coat, dry cleaned. Size S, fits true to size.', 'clothing', 'S', 'good', 40, 'Coat', 35, 9],
  ['s3', 'Bean bag chair', 'Grey, very comfy. Slightly faded.', 'furniture', null, 'fair', 15, 'Bean bag', 300, 10],
  ['me', 'Mini fridge, 45 L', 'Fits under a desk, quiet. Collect from my halls.', 'kitchen', null, 'good', 30, 'Fridge', 190, 0.1],
];

export function createDemoApi() {
  let session = null;
  let profile = null;
  let listings = seed.map(([seller, title, description, category, size, condition, price, label, hue, ago], i) => ({
    id: 'demo-' + (i + 1),
    seller_id: seller,
    title, description, category, size, condition, price,
    contact_email: seller === 'me' ? 'you@ucl.ac.uk' : `${SELLERS[seller].first_name.toLowerCase()}.${SELLERS[seller].last_name.toLowerCase()}@${SELLERS[seller].domain}`,
    university_id: seller === 'me' ? 'university-college-london' : SELLERS[seller].uni,
    photos: [placeholder(label, hue), placeholder(label, hue + 30)],
    status: 'active',
    created_at: new Date(Date.now() - ago * DAY).toISOString(),
    sold_at: null,
  }));
  let reports = [{
    id: 'r1', listing_id: 'demo-9', reporter_id: 's2', reason: 'duplicate',
    details: 'Same lamp is posted twice by this seller.', status: 'open',
    created_at: new Date(Date.now() - 3600e3).toISOString(),
  }];
  const banned = new Set();
  const favs = new Set(['demo-2']);
  let myUni = 'university-college-london';

  const sellerOf = (l) => (l.seller_id === 'me' ? profile : SELLERS[l.seller_id]) ?? { first_name: 'Student', last_name: '' };
  const meId = () => 'me';

  return {
    photoUrl: (p) => p || '',

    async getUser() { return session; },
    async sendCode(email) { await delay(500); },
    async verifyCode(email, code) {
      await delay(400);
      if (code !== '123456') throw new Error('This code is invalid or has expired. (Demo code: 123456)');
      session = { id: meId(), email };
      myUni = universityForEmail(email)?.id ?? myUni;
      listings.forEach((l) => { if (l.seller_id === 'me') { l.contact_email = email; l.university_id = myUni; } });
      return session;
    },
    async signOut() { session = null; profile = null; },
    async me() {
      if (!profile) return null;
      const u = universityForEmail(session.email);
      return { ...profile, university_id: u?.id, university_name: u?.name, banned: false, is_admin: true };
    },
    async createProfile(p) { await delay(); profile = { first_name: p.first_name, last_name: p.last_name }; },

    async searchListings(f, page = 0) {
      await delay();
      const s = (f.q || '').toLowerCase().trim();
      let r = listings.filter((l) => l.status === 'active' && !banned.has(l.seller_id)
        && (!s || (l.title + ' ' + l.description).toLowerCase().includes(s))
        && (!f.cat || l.category === f.cat)
        && (!f.unis?.length || f.unis.includes(l.university_id))
        && (!f.size || l.size === f.size)
        && (!f.cond?.length || f.cond.includes(l.condition))
        && (f.min === '' || f.min == null || l.price >= Number(f.min))
        && (f.max === '' || f.max == null || l.price <= Number(f.max)));
      r.sort((a, b) => f.sort === 'price_asc' ? a.price - b.price
        : f.sort === 'price_desc' ? b.price - a.price
        : b.created_at.localeCompare(a.created_at));
      const n = CONFIG.PAGE_SIZE;
      return { items: r.slice(page * n, page * n + n), hasMore: r.length > (page + 1) * n, total: r.length };
    },
    async getListing(id) {
      await delay(150);
      const l = listings.find((x) => x.id === id);
      return l ? { ...l, seller: sellerOf(l) } : null;
    },
    async createListing(fields, blobs) {
      await delay(600);
      const active = listings.filter((l) => l.seller_id === 'me' && l.status === 'active');
      if (active.length >= CONFIG.MAX_ACTIVE_LISTINGS) throw new Error(`You can have at most ${CONFIG.MAX_ACTIVE_LISTINGS} active listings at a time.`);
      const norm = (t) => t.trim().toLowerCase();
      if (active.some((l) => norm(l.title) === norm(fields.title)))
        throw new Error('You already have an active listing with this title. Mark the old one as sold or delete it first.');
      const id = 'demo-' + Date.now();
      listings.unshift({ ...fields, id, seller_id: 'me', university_id: myUni, photos: blobs.map((b) => URL.createObjectURL(b)),
        status: 'active', created_at: new Date().toISOString(), sold_at: null });
      return id;
    },
    async myListings() { await delay(150); return listings.filter((l) => l.seller_id === 'me'); },
    async markSold(id) {
      const l = listings.find((x) => x.id === id);
      Object.assign(l, { status: 'sold', sold_at: new Date().toISOString() });
    },
    async deleteListing(l) { listings = listings.filter((x) => x.id !== l.id); reports = reports.filter((r) => r.listing_id !== l.id); },
    async favouriteIds() { return new Set(favs); },
    async setFavourite(id, on) { on ? favs.add(id) : favs.delete(id); },
    async favouriteListings() { await delay(150); return listings.filter((l) => favs.has(l.id) && l.status === 'active'); },
    async reportListing(listing_id, reason, details) {
      await delay();
      if (reports.some((r) => r.listing_id === listing_id && r.reporter_id === 'me')) throw new Error('You have already reported this listing.');
      reports.unshift({ id: 'r' + Date.now(), listing_id, reporter_id: 'me', reason, details, status: 'open', created_at: new Date().toISOString() });
    },

    async listReports() {
      await delay(150);
      return reports.filter((r) => r.status === 'open').map((r) => {
        const l = listings.find((x) => x.id === r.listing_id);
        const rep = r.reporter_id === 'me' ? profile : SELLERS[r.reporter_id];
        return { ...r, listing: l ? { ...l } : null, reporter: rep };
      });
    },
    async resolveReport(id, status) { reports.find((r) => r.id === id).status = status; },
    async removeListing(id) {
      listings.find((l) => l.id === id).status = 'removed';
      reports.forEach((r) => { if (r.listing_id === id && r.status === 'open') r.status = 'resolved'; });
    },
    async setBan(user_id, value) {
      if (value) { banned.add(user_id); listings.forEach((l) => { if (l.seller_id === user_id && l.status === 'active') l.status = 'removed'; }); }
      else banned.delete(user_id);
    },
    async adminStats() {
      const weekAgo = Date.now() - 7 * DAY;
      const sold = listings.filter((l) => l.status === 'sold');
      return {
        users: Object.keys(SELLERS).length + 1,
        active: listings.filter((l) => l.status === 'active').length,
        sold: sold.length,
        sold7: sold.filter((l) => new Date(l.sold_at) >= weekAgo).length,
      };
    },
    async adminSearchListings(q) {
      await delay(150);
      const s = (q || '').toLowerCase();
      return listings.filter((l) => !s || (l.title + ' ' + l.contact_email).toLowerCase().includes(s))
        .map((l) => ({ ...l, seller: sellerOf(l) }));
    },
  };
}
