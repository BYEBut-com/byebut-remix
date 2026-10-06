import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  // Soporta tanto la nueva sb_publishable_ key como la legacy anon JWT key
  const key =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error(
      'Missing Supabase env vars: VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required.'
    );
  }

  return createBrowserClient(url, key);
}
