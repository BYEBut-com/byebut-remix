/**
 * Supabase Server Client
 * 
 * Server-side Supabase client with service role key for database operations.
 * Uses RLS bypass with service_role for internal operations.
 * 
 * Task: 1.15 Set up Supabase client for backend
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §3 Multi-Tenant Data Model
 */

import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.js';
import { logger } from '../services/logger.js';

// ============================================
// CONFIGURATION
// ============================================

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRole) {
  throw new Error(
    'Missing Supabase configuration. ' +
    'Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment variables.'
  );
}

// ============================================
// CLIENT INITIALIZATION
// ============================================

/**
 * Supabase admin client (service_role)
 * 
 * - Bypasses Row-Level Security
 * - Use ONLY for internal operations (migrations, admin functions, webhooks)
 * - NEVER use for user-facing API endpoints without validation
 */
export const supabaseAdmin = createClient<Database>(
  supabaseUrl!,
  supabaseServiceRole!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: {
        'X-Client-Info': 'byebut-api/1.0.0',
      },
    },
  }
);

/**
 * Create user-scoped Supabase client
 * 
 * Use this for user-facing API operations.
 * Respects Row-Level Security policies.
 * 
 * @param userJWT - User's JWT token from Supabase Auth
 * 
 * @returns Supabase client scoped to user
 * 
 * @example
 * const client = createUserClient(req.jwt);
 * const { data } = await client
 *   .from('accounts')
 *   .select()
 *   .eq('owner_id', userId);  // RLS automatically filters
 */
export function createUserClient(userJWT: string) {
  return createClient<Database>(supabaseUrl!, supabaseServiceRole!, {
    global: {
      headers: {
        Authorization: `Bearer ${userJWT}`,
        'X-Client-Info': 'byebut-api/1.0.0',
      },
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// ============================================
// QUERY UTILITIES
// ============================================

/**
 * Execute query and handle errors consistently
 * 
 * @param queryBuilder - Query builder (will be converted to promise)
 * @param context - Context for logging
 * 
 * @returns Resolved data or throws error
 * 
 * @example
 * const data = await executeQuery(
 *   supabaseAdmin.from('accounts').select(),
 *   'fetch accounts'
 * );
 */
export async function executeQuery<T>(
  queryBuilder: PromiseLike<any>,
  context: string
): Promise<T> {
  try {
    const { data, error } = await queryBuilder;

    if (error) {
      logger.error(`Query failed (${context}):`, { error: String(error) });
      throw new Error(`Database error: ${error.message}`);
    }

    logger.debug(`✓ Query succeeded (${context})`);
    return data;
  } catch (err) {
    logger.error(`Query exception (${context}):`, { error: String(err) });
    throw err;
  }
}

/**
 * Check if account exists
 */
export async function accountExists(accountId: string): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('accounts')
      .select('id')
      .eq('id', accountId)
      .single();

    return !error && !!data;
  } catch {
    return false;
  }
}

/**
 * Get account with members
 */
export async function getAccountWithMembers(accountId: string) {
  return executeQuery(
    supabaseAdmin
      .from('accounts')
      .select(`
        *,
        members: account_members(
          id,
          user_id,
          member_role,
          status,
          joined_at
        )
      `)
      .eq('id', accountId)
      .single(),
    `get account ${accountId}`
  );
}

/**
 * Get user's accounts
 */
export async function getUserAccounts(userId: string) {
  return executeQuery(
    supabaseAdmin
      .from('account_members')
      .select(`
        account:accounts(
          id,
          account_type,
          account_name,
          subscription_tier,
          owner_id,
          created_at
        )
      `)
      .eq('user_id', userId)
      .eq('status', 'active'),
    `get accounts for user ${userId}`
  );
}

/**
 * Get user's role in account
 */
export async function getUserRole(
  userId: string,
  accountId: string
): Promise<string | null> {
  try {
    const { data, error } = await supabaseAdmin
      .from('account_members')
      .select('member_role')
      .eq('user_id', userId)
      .eq('account_id', accountId)
      .eq('status', 'active')
      .single();

    if (error) {
      return null;
    }

    return data?.member_role || null;
  } catch {
    return null;
  }
}

/**
 * Check if user has role(s) in account
 */
export async function hasRole(
  userId: string,
  accountId: string,
  roles: string | string[]
): Promise<boolean> {
  const userRole = await getUserRole(userId, accountId);
  if (!userRole) return false;

  const roleList = Array.isArray(roles) ? roles : [roles];
  return roleList.includes(userRole);
}

// ============================================
// CONNECTION MANAGEMENT
// ============================================

/**
 * Test Supabase connection
 * 
 * @returns true if connection successful
 */
export async function testConnection(): Promise<boolean> {
  try {
    const { data, error } = await supabaseAdmin
      .from('accounts')
      .select('id')
      .limit(1);

    if (error) {
      logger.error('Supabase connection test failed:', { error: String(error) });
      return false;
    }

    logger.info('✅ Supabase connection successful');
    return true;
  } catch (error) {
    logger.error('Supabase connection test exception:', { error: String(error) });
    return false;
  }
}

// ============================================
// HEALTH CHECK
// ============================================

/**
 * Get Supabase health status
 */
export async function getSupabaseHealth() {
  try {
    const connected = await testConnection();

    return {
      status: connected ? 'ok' : 'error',
      message: connected ? 'Supabase is healthy' : 'Supabase connection failed',
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    return {
      status: 'error',
      message: 'Failed to check Supabase health',
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

// ============================================
// EXPORT
// ============================================

export const supabaseService = {
  admin: supabaseAdmin,
  createUserClient,
  executeQuery,
  accountExists,
  getAccountWithMembers,
  getUserAccounts,
  getUserRole,
  hasRole,
  testConnection,
  getHealth: getSupabaseHealth,
};

export default supabaseService;
