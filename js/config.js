// ─────────────────────────────────────────────────────────────
//  Site settings. Fill SUPABASE_URL and SUPABASE_ANON_KEY to go live.
//  While they are empty the site runs in DEMO mode with fake data.
//  (The anon key is public by design — security is enforced by the
//   Row Level Security rules in supabase/schema.sql.)
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  APP_NAME: 'Warwick BuySell',

  SUPABASE_URL: '',        // e.g. 'https://abcdxyz.supabase.co'
  SUPABASE_ANON_KEY: '',   // Project Settings → API → anon public key

  // Who may sign up (must match the regex in supabase/schema.sql)
  ALLOWED_DOMAINS: ['warwick.ac.uk', 'live.warwick.ac.uk'],

  // Shown in the footer and Terms page for complaints / data requests
  ADMIN_EMAIL: 'baurzhan.talipov@warwick.ac.uk',

  MAX_PHOTOS: 6,
  MAX_ACTIVE_LISTINGS: 20,   // must match the trigger in schema.sql
  PAGE_SIZE: 24,
};
