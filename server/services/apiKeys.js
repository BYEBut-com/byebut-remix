/**
 * ByeBut Backend - API Key Management Service
 *
 * Manages API keys for B2B partners to access the public API.
 * API keys are cryptographically secure and associated with organizations.
 */

import { supabaseAdmin } from './supabaseClient.js';
import crypto from 'crypto';

/**
 * Generate a cryptographically secure API key
 */
function generateApiKey() {
  const prefix = 'bb_';
  const randomBytes = crypto.randomBytes(32).toString('hex');
  return `${prefix}${randomBytes}`;
}

/**
 * Hash an API key for secure storage
 */
function hashApiKey(apiKey) {
  return crypto.createHash('sha256').update(apiKey).digest('hex');
}

/**
 * Primer día del mes UTC actual en ISO — inicio del ciclo de billing mensual.
 */
function currentMonthStartISO(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).toISOString();
}

/**
 * Primer día del mes UTC siguiente — momento en que se resetea el quota.
 */
function nextMonthStartISO(date = new Date()) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)).toISOString();
}

/**
 * Valida monthlyRequestLimit: entero positivo o null/undefined (ilimitado).
 * Devuelve el valor normalizado o lanza Error descriptivo.
 */
function normalizeMonthlyLimit(monthlyRequestLimit) {
  if (monthlyRequestLimit === null || monthlyRequestLimit === undefined) return null;
  const n = Number(monthlyRequestLimit);
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error('monthly_request_limit must be a positive integer or null');
  }
  return n;
}

/**
 * Create a new API key for an organization
 *
 * @param {string} organizationId
 * @param {string} name
 * @param {string[]} permissions
 * @param {number|null} [monthlyRequestLimit] - tope de requests/mes (null = ilimitado)
 */
export async function createApiKey(
  organizationId,
  name,
  permissions = ['read', 'write'],
  monthlyRequestLimit = null
) {
  const limit = normalizeMonthlyLimit(monthlyRequestLimit);
  const apiKey = generateApiKey();
  const keyHash = hashApiKey(apiKey);
  const now = new Date().toISOString();
  const monthStart = currentMonthStartISO();

  // Expires in 1 year by default
  const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await supabaseAdmin
    .from('api_keys')
    .insert({
      key_hash: keyHash,
      organization_id: organizationId,
      name,
      permissions,
      is_active: true,
      expires_at: expiresAt,
      monthly_request_limit: limit,
      requests_this_month: 0,
      request_count: 0,
      usage_reset_at: monthStart,
      created_at: now,
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create API key: ${error.message}`);
  }

  // Return the actual key (only shown once)
  return {
    id: data.id,
    key: apiKey,
    keyHash: data.key_hash,
    organizationId: data.organization_id,
    name: data.name,
    permissions: data.permissions,
    isActive: data.is_active,
    expiresAt: data.expires_at,
    lastUsedAt: data.last_used_at,
    requestCount: data.request_count ?? 0,
    requestsThisMonth: data.requests_this_month ?? 0,
    monthlyRequestLimit: data.monthly_request_limit ?? null,
    usageResetAt: data.usage_reset_at,
    createdAt: data.created_at,
  };
}

/**
 * Validate an API key
 */
export async function validateApiKey(apiKey) {
  const keyHash = hashApiKey(apiKey);

  const { data, error } = await supabaseAdmin
    .from('api_keys')
    .select(
      `
      *,
      organizations (
        id,
        name,
        slug,
        plan_tier,
        is_active
      )
    `
    )
    .eq('key_hash', keyHash)
    .eq('is_active', true)
    .single();

  if (error || !data) {
    return { valid: false };
  }

  // Check if expired
  if (data.expires_at && new Date(data.expires_at) < new Date()) {
    return { valid: false };
  }

  // ─── Quota mensual (billing layer) ────────────────────────────────────────
  // Reset lazy: si el ciclo vigente arrancó antes del mes UTC actual, el
  // contador se considera 0 y se re-ancla usage_reset_at al día 1 de este mes.
  const monthStart = currentMonthStartISO();
  const resetDue = !data.usage_reset_at || new Date(data.usage_reset_at) < new Date(monthStart);
  const requestsThisMonth = resetDue ? 0 : Number(data.requests_this_month || 0);
  const limit = data.monthly_request_limit;

  if (limit !== null && limit !== undefined && requestsThisMonth >= Number(limit)) {
    return {
      valid: false,
      quotaExceeded: true,
      organizationId: data.organization_id,
      apiKeyId: data.id,
      requestsThisMonth,
      monthlyRequestLimit: Number(limit),
      usageResetsAt: nextMonthStartISO(),
    };
  }

  // Metering fire-and-forget: no bloquea el request; si falla solo se loguea.
  // request_count es acumulado histórico (read-modify-write, puede perder
  // algún incremento en concurrencia alta — aceptable para billing v1).
  const nowIso = new Date().toISOString();
  const usageUpdate = {
    last_used_at: nowIso,
    request_count: Number(data.request_count || 0) + 1,
  };
  if (resetDue) {
    usageUpdate.requests_this_month = 1;
    usageUpdate.usage_reset_at = monthStart;
  } else {
    usageUpdate.requests_this_month = requestsThisMonth + 1;
  }
  supabaseAdmin
    .from('api_keys')
    .update(usageUpdate)
    .eq('id', data.id)
    .then(({ error: usageError }) => {
      if (usageError) {
        console.error('[apiKeys] usage metering update failed:', usageError.message);
      }
    })
    .catch((usageErr) => {
      console.error('[apiKeys] usage metering update error:', usageErr?.message || usageErr);
    });

  return {
    valid: true,
    organizationId: data.organization_id,
    organization: data.organizations,
    permissions: data.permissions,
    apiKeyId: data.id,
    requestsThisMonth: requestsThisMonth + 1,
    monthlyRequestLimit: limit ?? null,
  };
}

/**
 * Rotate an API key (invalidate old, create new)
 */
export async function rotateApiKey(oldApiKey) {
  const validation = await validateApiKey(oldApiKey);

  if (!validation.valid || !validation.organizationId) {
    throw new Error('Invalid API key');
  }

  // Deactivate old key
  const keyHash = hashApiKey(oldApiKey);
  await supabaseAdmin.from('api_keys').update({ is_active: false }).eq('key_hash', keyHash);

  // Create new key
  return createApiKey(validation.organizationId, 'Rotated API Key', validation.permissions || []);
}

/**
 * Revoke an API key
 */
export async function revokeApiKey(apiKey) {
  const keyHash = hashApiKey(apiKey);

  const { error } = await supabaseAdmin
    .from('api_keys')
    .update({ is_active: false })
    .eq('key_hash', keyHash);

  if (error) {
    throw new Error(`Failed to revoke API key: ${error.message}`);
  }
}

/**
 * List API keys for an organization
 */
export async function listApiKeys(organizationId) {
  const { data, error } = await supabaseAdmin
    .from('api_keys')
    .select('*')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Failed to list API keys: ${error.message}`);
  }

  return (data || []).map((key) => ({
    id: key.id,
    key: '***REDACTED***', // Never return actual keys in list
    organizationId: key.organization_id,
    name: key.name,
    permissions: key.permissions,
    isActive: key.is_active,
    expiresAt: key.expires_at,
    lastUsedAt: key.last_used_at,
    requestCount: key.request_count ?? 0,
    requestsThisMonth: key.requests_this_month ?? 0,
    monthlyRequestLimit: key.monthly_request_limit ?? null,
    usageResetAt: key.usage_reset_at,
    createdAt: key.created_at,
  }));
}
