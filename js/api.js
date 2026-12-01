// Picks the backend: real Supabase when configured, otherwise in-memory demo.
import { CONFIG } from './config.js';

export const DEMO = !CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_ANON_KEY;

export const api = DEMO
  ? (await import('./api-demo.js')).createDemoApi()
  : (await import('./api-supabase.js')).createSupabaseApi();
