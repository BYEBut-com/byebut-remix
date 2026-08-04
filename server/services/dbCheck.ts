/**
 * ByeBut Backend – Database Connectivity & Health Service
 *
 * NOTA: Supabase cambió el sistema de API keys en 2024. Las keys legacy (anon, service_role)
 * serán deprecadas a finales de 2026. Usar las nuevas keys (sb_publishable, sb_secret).
 * Documentación: https://supabase.com/docs/guides/getting-started/api-keys
 */

import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

export interface DbHealthResult {
  status: 'healthy' | 'unhealthy' | 'not_configured';
  latencyMs?: number;
  message?: string;
}

export async function checkDatabaseHealth(): Promise<DbHealthResult> {
  const start = Date.now();

  try {
    // Acepta nueva Secret Key o legacy Service Role Key
    if (!process.env.SUPABASE_URL || (!process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY)) {
      return {
        status: 'not_configured',
        message: 'SUPABASE_URL or SUPABASE_SECRET_KEY/SUPABASE_SERVICE_ROLE_KEY not configured.',
      };
    }

    const { data: _data, error } = await supabaseAdmin.from('profiles').select('id').limit(1);

    const latencyMs = Date.now() - start;

    if (error && !error.message.includes('relation "public.profiles" does not exist')) {
      logger.warn('Database health check warning', { error: error.message, latencyMs });
      return {
        status: 'unhealthy',
        latencyMs,
        message: error.message,
      };
    }

    return {
      status: 'healthy',
      latencyMs,
      message: 'PostgreSQL / Supabase connection responsive',
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error('Database connection check failed', err, { latencyMs });

    return {
      status: 'unhealthy',
      latencyMs,
      message: errorMessage,
    };
  }
}
