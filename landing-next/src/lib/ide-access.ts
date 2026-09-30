import { createClient } from '@supabase/supabase-js';

interface IDEAccessResult {
  allowed: boolean;
  status: 401 | 503;
}

function isLoopbackHost(host: string | null): boolean {
  if (!host) return false;

  try {
    const hostname = new URL(`http://${host}`).hostname;
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

export async function authorizeIDEAccess(
  requestHeaders: Headers,
  sessionToken?: string,
): Promise<IDEAccessResult> {
  if (process.env.NODE_ENV === 'development' && isLoopbackHost(requestHeaders.get('host'))) {
    return { allowed: true, status: 401 };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey || !sessionToken) {
    return { allowed: false, status: !supabaseUrl || !supabaseKey ? 503 : 401 };
  }

  const { data: { user }, error } = await createClient(
    supabaseUrl,
    supabaseKey,
    { auth: { persistSession: false, autoRefreshToken: false } },
  ).auth.getUser(sessionToken);

  return { allowed: !error && !!user, status: 401 };
}