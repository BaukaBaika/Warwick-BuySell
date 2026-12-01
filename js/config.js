// ─────────────────────────────────────────────────────────────
//  Site settings. Fill SUPABASE_URL and SUPABASE_ANON_KEY to go live.
//  While they are empty the site runs in DEMO mode with fake data.
//  (The anon key is public by design — security is enforced by the
//   Row Level Security rules in supabase/schema.sql.)
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  APP_NAME: 'Warwick BuySell',

  SUPABASE_URL: 'https://osfdlqikwgqldinvkdaj.supabase.co',        // e.g. 'https://abcdxyz.supabase.co'
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9zZmRscWlrd2dxbGRpbnZrZGFqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzMyMzQsImV4cCI6MjExMTcwOTIzNH0.kSbs5B4VhiDwHGR49TUN-GhUqnTDMjXuvKYxX0Iegog',   // Project Settings → API → anon public key

  // Who may sign up (must match the regex in supabase/schema.sql)
  ALLOWED_DOMAINS: ['warwick.ac.uk', 'live.warwick.ac.uk'],

  // Shown in the footer and Terms page for complaints / data requests
  ADMIN_EMAIL: 'baurzhan.talipov@warwick.ac.uk',

  MAX_PHOTOS: 6,
  MAX_ACTIVE_LISTINGS: 20,   // must match the trigger in schema.sql
  PAGE_SIZE: 24,
};
