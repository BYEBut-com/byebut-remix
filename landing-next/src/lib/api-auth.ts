import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';

/**
 * Extrae y valida el access token del request (Authorization: Bearer o cookies
 * byebut_session / sb-*-auth-token), siguiendo el mismo patrón que
 * app/api/checkout/route.ts.
 *
 * Retorna el usuario de Supabase autenticado o null.
 */
export async function getAuthenticatedUser(
  request: NextRequest | Request
): Promise<User | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) return null;

  let accessToken: string | undefined;

  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    accessToken = authHeader.slice(7);
  }

  if (!accessToken) {
    const cookieHeader = request.headers.get('cookie');
    if (cookieHeader) {
      const cookies = cookieHeader.split(';').map((c) => c.trim());
      const byebutCookie = cookies.find((c) => c.startsWith('byebut_session='));
      if (byebutCookie) {
        accessToken = decodeURIComponent(byebutCookie.split('=')[1]);
      } else {
        const sbCookie = cookies.find(
          (c) => c.startsWith('sb-') && c.includes('-auth-token')
        );
        if (sbCookie) {
          try {
            const parsed = JSON.parse(
              decodeURIComponent(sbCookie.split('=')[1])
            );
            accessToken = parsed.access_token || parsed;
          } catch {
            // ignore malformed cookie
          }
        }
      }
    }
  }

  if (!accessToken || typeof accessToken !== 'string') return null;

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(accessToken);

  if (error || !user) return null;
  return user;
}
