import { createClient, type User } from '@supabase/supabase-js';

interface IDEAccessResult {
  allowed: boolean;
  status: 200 | 401 | 403 | 404 | 503;
}

export function isInternalIDEUser(user: Pick<User, 'id' | 'app_metadata'>): boolean {
  const role = user.app_metadata?.role;
  const allowedIds = (process.env.INTERNAL_IDE_ADMIN_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

  return role === 'admin' || role === 'super_admin' || allowedIds.includes(user.id);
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
    return { allowed: true, status: 200 };
  }

  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_INTERNAL_IDE !== 'true') {
    return { allowed: false, status: 404 };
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

  if (error || !user) {
    return { allowed: false, status: 401 };
  }

  return isInternalIDEUser(user)
    ? { allowed: true, status: 200 }
    : { allowed: false, status: 403 };
}