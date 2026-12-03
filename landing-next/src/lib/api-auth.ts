import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';

/**
 * Extrae y valida el access token del request (Authorization: Bearer o cookies
 * byebut_session / sb-*-auth-token), siguiendo el mismo patrón que
 * app/api/checkout/route.ts.
 *
 * La cookie httpOnly `byebut_session` guarda el access token del login y NO
 * se refresca (~1h de vida). La cookie `sb-*-auth-token` del cliente Supabase
 * sí se auto-refresca. Por eso se prueban los candidatos en orden y se usa el
 * primero que Supabase valide — si byebut_session expiró pero la sesión
 * Supabase sigue viva, el request no cae en 401.
 *
 * Retorna el usuario de Supabase autenticado o null.
 */
export async function getAuthenticatedUser(request: NextRequest | Request): Promise<User | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) return null;

  const candidates: string[] = [];

  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    candidates.push(authHeader.slice(7));
  }

  const cookieHeader = request.headers.get('cookie');
  if (cookieHeader) {
    const cookies = cookieHeader.split(';').map((c) => c.trim());
    const byebutCookie = cookies.find((c) => c.startsWith('byebut_session='));
    if (byebutCookie) {
      candidates.push(decodeURIComponent(byebutCookie.split('=')[1]));
    }
    const sbCookie = cookies.find((c) => c.startsWith('sb-') && c.includes('-auth-token'));
    if (sbCookie) {
      try {
        const parsed = JSON.parse(decodeURIComponent(sbCookie.split('=')[1]));
        const token = parsed.access_token || parsed;
        if (typeof token === 'string') candidates.push(token);
      } catch {
        // ignore malformed cookie
      }
    }
  }

  if (candidates.length === 0) return null;

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  for (const accessToken of candidates) {
    if (!accessToken || typeof accessToken !== 'string') continue;
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(accessToken);
    if (!error && user) return user;
  }

  return null;
}
