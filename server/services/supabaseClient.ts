/**
 * ByeBut Backend - Supabase Client (Service Role)
 *
 * This client uses the SUPABASE_SECRET_KEY (new) or SUPABASE_SERVICE_ROLE_KEY (legacy)
 * to bypass RLS and perform admin operations (user management, data seeding).
 * NEVER expose this key to the frontend.
 *
 * For user-facing operations, use the publishable key via the frontend client.
 *
 * NOTA: Supabase cambió el sistema de API keys en 2024. Las keys legacy (anon, service_role)
 * serán deprecadas a finales de 2026. Usar las nuevas keys (sb_publishable, sb_secret).
 * Documentación: https://supabase.com/docs/guides/getting-started/api-keys
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
// Priorizar nueva Secret Key (sb_secret) sobre legacy Service Role Key
const serviceRoleKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    '[Supabase Service] Missing SUPABASE_URL or SUPABASE_SECRET_KEY/SUPABASE_SERVICE_ROLE_KEY. ' +
    'Check your .env file.'
  );
}

export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
  db: {
    schema: 'public',
  },
});

/**
 * Get the Supabase anon client for user-facing operations
 * (e.g., verifying JWT tokens from frontend requests)
 */
// Priorizar nueva Publishable Key (sb_publishable) sobre legacy Anon Key
const anonKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

export const supabaseAnon = createClient(supabaseUrl, anonKey);

/**
 * Verify a Supabase JWT token from the Authorization header.
 * Returns the decoded user if valid, null otherwise.
 */
export async function verifySupabaseToken(token: string) {
  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) {
      return null;
    }
    return data.user;
  } catch {
    return null;
  }
}

export default supabaseAdmin;
