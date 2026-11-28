/**
 * Cliente Supabase con service role para el gate MFA del login web.
 *
 * mfa_settings tiene RLS "service_role_all" únicamente (migración
 * 20261123000008) — el route handler necesita la clave de servicio para
 * leer/escribir factores y códigos SMS.
 *
 * Env vars (server-only, NUNCA NEXT_PUBLIC_):
 *   SUPABASE_URL o NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY o SUPABASE_SECRET_KEY (nueva sb_secret_)
 *
 * Si falta config devuelve null → el login degrada a normal (MFA no
 * enforceable sin acceso a mfa_settings; mismo criterio fail-open que
 * el import dinámico de mfaService en Express).
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cached: SupabaseClient | null | undefined;

export function getMfaAdminClient(): SupabaseClient | null {
  if (cached !== undefined) return cached;

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    cached = null;
    return null;
  }

  cached = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cached;
}
