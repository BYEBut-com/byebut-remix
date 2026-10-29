/**
 * ByeBut Backend – Database Connectivity & Health Service
 *
 * Usa el pg pool directamente para el health check, evitando dependencia
 * del cliente Supabase Admin (cuyas API keys legacy pueden ser rechazadas).
 * El pg pool usa DATABASE_URL que ya está verificado y conectando correctamente.
 */

import { pool } from './dbPool.js';
import logger from './logger.js';

export interface DbHealthResult {
  status: 'healthy' | 'unhealthy' | 'not_configured';
  latencyMs?: number;
  message?: string;
}

export async function checkDatabaseHealth(): Promise<DbHealthResult> {
  const start = Date.now();

  if (!process.env.DATABASE_URL) {
    return {
      status: 'not_configured',
      message: 'DATABASE_URL not configured.',
    };
  }

  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();

    const latencyMs = Date.now() - start;
    return {
      status: 'healthy',
      latencyMs,
      message: 'PostgreSQL connection responsive',
    };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.warn('Database health check warning', { error: errorMessage, latencyMs });
    return {
      status: 'unhealthy',
      latencyMs,
      message: errorMessage,
    };
  }
}
