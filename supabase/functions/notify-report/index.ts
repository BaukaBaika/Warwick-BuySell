// Supabase Edge Function: emails the admin whenever a new report is created.
// Triggered by a Database Webhook (INSERT on public.reports). Sends via Resend.
//
// Secrets to set (Dashboard → Edge Functions → Secrets):
//   RESEND_API_KEY   – from resend.com
//   ADMIN_EMAIL      – where reports should go
//   WEBHOOK_SECRET   – any random string; also put it in the webhook's HTTP header "x-webhook-secret"
//   SITE_URL         – e.g. https://baukabaika.github.io/Warwick-BuySell/
//   FROM_EMAIL       – optional, e.g. "Warwick BuySell <reports@yourdomain.co.uk>"
//                      (default onboarding@resend.dev can only send to your own Resend account email)
import { createClient } from 'npm:@supabase/supabase-js@2';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

Deno.serve(async (req) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) {
    return new Response('Forbidden', { status: 403 });
  }
  const payload = await req.json();
  const r = payload.record;
  if (payload.type !== 'INSERT' || !r) return new Response('ignored');

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: listing } = await sb.from('listings').select('id,title,contact_email,price').eq('id', r.listing_id).maybeSingle();
  const { data: reporter } = await sb.from('profiles').select('first_name,last_name,email').eq('id', r.reporter_id).maybeSingle();
  const site = (Deno.env.get('SITE_URL') ?? '').replace(/\/?$/, '/');

  const html = `
    <h2>New report on Warwick BuySell</h2>
    <p><b>Listing:</b> ${esc(listing?.title)} (£${esc(listing?.price)})<br>
       <b>Seller:</b> ${esc(listing?.contact_email)}<br>
       <b>Reason:</b> ${esc(r.reason)}<br>
       <b>Details:</b> ${esc(r.details || '—')}<br>
       <b>Reported by:</b> ${esc(reporter?.first_name)} ${esc(reporter?.last_name)} (${esc(reporter?.email)})</p>
    <p><a href="${site}#item-${esc(r.listing_id)}">Open the listing</a> · <a href="${site}#admin">Open moderation</a></p>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('FROM_EMAIL') ?? 'Warwick BuySell <onboarding@resend.dev>',
      to: [Deno.env.get('ADMIN_EMAIL')],
      subject: `Report: ${listing?.title ?? 'listing'} — ${r.reason}`,
      html,
    }),
  });
  return new Response(res.ok ? 'sent' : await res.text(), { status: res.ok ? 200 : 500 });
});
