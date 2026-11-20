import { cookies, headers } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { isInternalIDEUser } from '@/lib/ide-access';

export type AdminAccessResult = 'allowed' | 'denied' | 'hidden' | 'unavailable';

function isLoopbackHost(host: string | null): boolean {
  if (!host) return false;
  try {
    const hostname = new URL(`http://${host}`).hostname;
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

/**
 * Gate server-side para el área administrativa (/admin/*).
 *
 * - 'hidden': producción sin ENABLE_INTERNAL_IDE → la ruta no debe existir (404).
 * - 'allowed': dev en loopback, o usuario con rol admin/super_admin (o id en
 *   INTERNAL_IDE_ADMIN_IDS) según isInternalIDEUser — misma regla que /ide y
 *   /api/admin/access.
 * - 'denied': hay sesión pero el usuario no es interno.
 * - 'unavailable': faltan credenciales de Supabase.
 */
export async function checkAdminAccess(): Promise<AdminAccessResult> {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_INTERNAL_IDE !== 'true') {
    return 'hidden';
  }

  if (process.env.NODE_ENV === 'development') {
    const host = (await headers()).get('host');
    if (isLoopbackHost(host)) {
      return 'allowed';
    }
  }

  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return 'unavailable';
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {},
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user && isInternalIDEUser(user) ? 'allowed' : 'denied';
}
