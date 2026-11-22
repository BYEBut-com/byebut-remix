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

import { createClient, type User } from '@supabase/supabase-js';
import crypto from 'node:crypto';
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

// ─── Cache de verificación JWT ─────────────────────────────────────────────
// auth.getUser() es una llamada de red a Supabase por CADA request autenticado
// (~150-300ms). Cacheamos el user por hash del token con TTL corto para no
// pagar ese costo en cada request. La ventana máxima de revocación residual es
// AUTH_CACHE_TTL_MS (default 60s). AUTH_CACHE=off desactiva el cache.
const AUTH_CACHE_ENABLED = process.env.AUTH_CACHE !== 'off';
const AUTH_CACHE_TTL_MS = Math.max(
  0,
  Number(process.env.AUTH_CACHE_TTL_MS ?? 60_000) || 60_000
);
const AUTH_CACHE_MAX_ENTRIES = 5000;
const authCache = new Map<string, { user: User; expiresAt: number }>();

function authCacheKey(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function jwtExpMs(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return typeof decoded.exp === 'number' ? decoded.exp * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Verify a Supabase JWT token from the Authorization header.
 * Returns the decoded user if valid, null otherwise.
 */
export async function verifySupabaseToken(token: string) {
  const cacheKey = authCacheKey(token);
  if (AUTH_CACHE_ENABLED && AUTH_CACHE_TTL_MS > 0) {
    const hit = authCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.user;
    }
    authCache.delete(cacheKey);
  }

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) {
      return null;
    }

    if (AUTH_CACHE_ENABLED && AUTH_CACHE_TTL_MS > 0) {
      const expMs = jwtExpMs(token);
      const expiresAt = Math.min(Date.now() + AUTH_CACHE_TTL_MS, expMs ?? Infinity);
      if (expiresAt > Date.now()) {
        if (authCache.size >= AUTH_CACHE_MAX_ENTRIES) {
          const oldest = authCache.keys().next().value;
          if (oldest !== undefined) authCache.delete(oldest);
        }
        authCache.set(cacheKey, { user: data.user, expiresAt });
      }
    }

    return data.user;
  } catch {
    return null;
  }
}

export default supabaseAdmin;
