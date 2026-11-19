/**
 * ByeBut Backend – PostgreSQL Connection Pool
 *
 * This service manages a connection pool to PostgreSQL for direct database operations.
 * It complements the Supabase client (used for admin operations) with a pooled connection
 * for high-performance queries and custom operations.
 *
 * Connection pooling benefits:
 * - Reuses connections instead of creating new ones for each query
 * - Limits maximum connections to prevent database overload
 * - Improves performance under load
 */

import { Pool, PoolConfig } from 'pg';
import dotenv from 'dotenv';
import logger from './logger.js';

dotenv.config();

// Parse DATABASE_URL or construct from individual components
const parseDatabaseUrl = (): PoolConfig => {
  const databaseUrl = process.env.DATABASE_URL;

  // Only use DATABASE_URL if explicitly set (not from system env if we want to override)
  // Also ignore if it appears to be a Supabase cloud URL (contains .supabase.co or tenant pattern)
  if (databaseUrl && !databaseUrl.startsWith('#')) {
    logger.info('Using DATABASE_URL for direct PostgreSQL pool');
    const connectionUrl = new URL(databaseUrl);
    const sslmode = connectionUrl.searchParams.get('sslmode');
    connectionUrl.searchParams.delete('sslmode');

    const config: PoolConfig = {
      connectionString: connectionUrl.toString(),
    };

    // Handle SSL mode - explicit sslmode param wins
    if (sslmode === 'disable') {
      config.ssl = false;
    } else if (sslmode === 'no-verify') {
      config.ssl = { rejectUnauthorized: false };
    } else if (sslmode === 'require' || sslmode === 'verify-ca' || sslmode === 'verify-full') {
      config.ssl = { rejectUnauthorized: sslmode === 'verify-full' };
    }

    return config;
  }

  // Otherwise, construct from individual environment variables
  logger.info('Using individual DB parameters for PostgreSQL pool');
  return {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'byebut_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  };
};

// Pool configuration
const poolConfig: PoolConfig = {
  ...parseDatabaseUrl(),
  // Connection pool settings
  max: parseInt(process.env.DB_MAX_CONNECTIONS || '10', 10), // Maximum pool size
  min: parseInt(process.env.DB_MIN_CONNECTIONS || '2', 10), // Minimum pool size
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT_MS || '30000', 10), // 30 seconds
  connectionTimeoutMillis: parseInt(process.env.DB_CONNECTION_TIMEOUT_MS || '10000', 10), // 10 seconds

  // SSL configuration: DB_SSL env is explicit and wins. Otherwise SSL is on for
  // remote hosts (Supabase pooler requires it) and off for localhost in development.
  ssl:
    process.env.DB_SSL === 'true' ||
    (process.env.DB_SSL !== 'false' &&
      !(
        process.env.NODE_ENV === 'development' &&
        /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(process.env.DATABASE_URL || '')
      ))
      ? {
          rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true',
        }
      : false,
};

// Create the connection pool
export const pool = new Pool(poolConfig);

// Handle pool errors
pool.on('error', (err) => {
  logger.error('Unexpected PostgreSQL pool error', err);
});

/**
 * Initialize the database connection pool
 * Tests connectivity and logs pool status
 */
export async function initializePool(): Promise<void> {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW() as current_time');
    client.release();

    logger.info('PostgreSQL connection pool initialized', {
      currentTime: result.rows[0].current_time,
      poolConfig: {
        max: poolConfig.max,
        min: poolConfig.min,
        host: poolConfig.host || 'from DATABASE_URL',
        database: poolConfig.database || 'from DATABASE_URL',
      },
    });
  } catch (error) {
    logger.error(
      'Failed to initialize PostgreSQL connection pool - continuing without direct pool',
      error
    );
    // Don't throw error - allow server to start without direct PostgreSQL connection
    // It can use Supabase client instead
  }
}

/**
 * Get pool statistics for monitoring
 */
export function getPoolStats() {
  return {
    totalCount: pool.totalCount,
    idleCount: pool.idleCount,
    waitingCount: pool.waitingCount,
  };
}

/**
 * Gracefully close all connections in the pool
 * Call this when shutting down the application
 */
export async function closePool(): Promise<void> {
  try {
    await pool.end();
    logger.info('PostgreSQL connection pool closed');
  } catch (error) {
    logger.error('Error closing PostgreSQL connection pool', error);
    throw error;
  }
}

/**
 * Execute a query with automatic connection management
 * This is a convenience wrapper for simple queries
 */
export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;

    logger.debug('SQL query executed', {
      duration,
      rows: result.rowCount,
      query: text.substring(0, 100),
    });

    return result.rows;
  } catch (error) {
    logger.error('SQL query failed', error, { query: text.substring(0, 100) });
    throw error;
  }
}

/**
 * Execute a transaction with automatic rollback on error
 */
export async function transaction<T>(callback: (client: any) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export default pool;
