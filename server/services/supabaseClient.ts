/**
 * ByeBut Backend - Supabase Client (Service Role)
 *
 * This client uses the SUPABASE_SECRET_KEY (new) or SUPABASE_SERVICE_ROLE_KEY (legacy)
 * to bypass RLS and perform admin operations (user management, data seeding).
 * NEVER expose this key to the frontend.
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 *
 * For user-facing operations, use the publishable key via the frontend client.
 *
 * NOTA: Supabase cambió el sistema de API keys en 2024. Las keys legacy (anon, service_role)
 * serán deprecadas a finales de 2026. Usar las nuevas keys (sb_publishable, sb_secret).
 * Documentación: https://supabase.com/docs/guides/getting-started/api-keys
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Constants
const SUPABASE_URL_ENV = 'SUPABASE_URL';
const SUPABASE_SERVICE_ROLE_KEY_ENV = 'SUPABASE_SERVICE_ROLE_KEY';
const SUPABASE_SECRET_KEY_ENV = 'SUPABASE_SECRET_KEY';
const ENV_FILE = '.env';
const PUBLIC_SCHEMA = 'public';

dotenv.config({ path: ENV_FILE });

const supabaseUrl = process.env[SUPABASE_URL_ENV] || '';
const serviceRoleKey =
  process.env[SUPABASE_SERVICE_ROLE_KEY_ENV] || process.env[SUPABASE_SECRET_KEY_ENV] || '';

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    '[Supabase Service] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY/SUPABASE_SECRET_KEY. ' +
      'Check your environment variables (Railway dashboard or .env file).'
  );
  console.error('Current env vars:', {
    SUPABASE_URL: supabaseUrl ? '***' : 'MISSING',
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey ? '***' : 'MISSING',
    NODE_ENV: process.env.NODE_ENV,
  });
}

export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
  db: {
    schema: PUBLIC_SCHEMA,
  },
});

/**
 * Obtiene el cliente anon de Supabase para operaciones orientadas al usuario
 * (ej: verificar tokens JWT desde requests del frontend)
 *
 * @returns Cliente de Supabase configurado con la clave anon
 */
// Priorizar nueva Publishable Key (sb_publishable) sobre legacy Anon Key
const anonKey = process.env.SUPABASE_ANON_KEY || '';

// Log environment variable status for debugging
console.log('[Supabase Client] Environment variables status:', {
  supabaseUrl: supabaseUrl ? 'LOADED' : 'MISSING',
  serviceRoleKey: serviceRoleKey ? 'LOADED' : 'MISSING',
  anonKey: anonKey ? 'LOADED' : 'MISSING',
  allEnvVars: Object.keys(process.env).filter((k) => k.includes('SUPABASE')),
});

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
