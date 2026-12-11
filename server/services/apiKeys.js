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
 * @param {number|null} [monthlyCreditLimit] - tope de credits/mes MediaForge
 *   (imagen=1, video=1/s; null = ilimitado). Sin esto las keys nacían con
 *   quota de credits ilimitada — el billing por request no mordía.
 */
export async function createApiKey(
  organizationId,
  name,
  permissions = ['read', 'write'],
  monthlyRequestLimit = null,
  monthlyCreditLimit = null
) {
  const limit = normalizeMonthlyLimit(monthlyRequestLimit);
  const creditLimit = normalizeMonthlyLimit(monthlyCreditLimit);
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
      monthly_credit_limit: creditLimit,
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
    monthlyCreditLimit: data.monthly_credit_limit ?? null,
    usageResetAt: data.usage_reset_at,
    createdAt: data.created_at,
  };
}

/**
 * Mapea la respuesta de la RPC consume_api_key_request (migración
 * 20261127000001) al shape histórico de validateApiKey.
 */
function mapConsumeApiKeyResponse(consumed) {
  const status = consumed?.status;
  const key = consumed?.key || {};

  if (status === 'ok') {
    return {
      valid: true,
      organizationId: key.organization_id ?? null,
      organization: consumed.organization ?? null,
      permissions: key.permissions ?? [],
      apiKeyId: key.id,
      requestsThisMonth: Number(key.requests_this_month ?? 0),
      monthlyRequestLimit: key.monthly_request_limit ?? null,
    };
  }

  if (status === 'quota_exceeded') {
    return {
      valid: false,
      quotaExceeded: true,
      organizationId: key.organization_id ?? null,
      apiKeyId: key.id,
      requestsThisMonth: Number(consumed.requests_this_month ?? key.requests_this_month ?? 0),
      monthlyRequestLimit: consumed.monthly_request_limit ?? key.monthly_request_limit ?? null,
      usageResetsAt: consumed.usage_resets_at ?? null,
    };
  }

  // 'invalid' | 'expired' | status desconocido -> key no válida.
  return { valid: false };
}

/**
 * Validate an API key
 */
export async function validateApiKey(apiKey) {
  const keyHash = hashApiKey(apiKey);
  const monthStart = currentMonthStartISO();

  // Fast path atómico (migración 20261127000001): check-and-increment de la
  // quota mensual en una sola RPC con lock de fila — elimina la race
  // read-then-act del path legacy (dos requests concurrentes podían pasar
  // ambos el check de quota y dejar el contador en limit+1).
  // Si la función todavía no está deployada (PGRST202/42883) se cae al path
  // JS de abajo, que conserva el comportamiento anterior.
  const { data: consumed, error: consumeError } = await supabaseAdmin.rpc(
    'consume_api_key_request',
    { p_key_hash: keyHash, p_month_start: monthStart }
  );

  if (!consumeError && consumed && typeof consumed === 'object') {
    return mapConsumeApiKeyResponse(consumed);
  }

  if (consumeError) {
    const missingFn =
      consumeError.code === 'PGRST202' ||
      consumeError.code === '42883' ||
      /could not find|does not exist|not find the function/i.test(consumeError.message || '');
    if (!missingFn) {
      console.warn(
        '[apiKeys] consume_api_key_request failed, falling back to legacy path:',
        consumeError.message
      );
    }
  }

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
  // (monthStart ya está calculado arriba para el fast path RPC.)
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
  // Incremento atómico vía RPC increment_api_key_usage (migración
  // 20261126000001): el UPDATE hace request_count + 1 sobre la fila, sin
  // read-modify-write, así requests concurrentes no se pisan el contador.
  // Fallback al update directo si la función aún no está deployada.
  const nowIso = new Date().toISOString();
  const meter = supabaseAdmin
    .rpc('increment_api_key_usage', {
      p_key_id: data.id,
      p_month_start: monthStart,
      p_reset_due: resetDue,
    })
    .then(({ error: rpcError }) => {
      if (!rpcError) return;
      console.warn(
        '[apiKeys] atomic metering RPC failed, falling back to direct update:',
        rpcError.message
      );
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
      return supabaseAdmin.from('api_keys').update(usageUpdate).eq('id', data.id);
    })
    .then(({ error: usageError } = {}) => {
      if (usageError) {
        console.error('[apiKeys] usage metering update failed:', usageError.message);
      }
    })
    .catch((usageErr) => {
      console.error('[apiKeys] usage metering update error:', usageErr?.message || usageErr);
    });
  void meter;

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
 * Consume créditos MediaForge de una API key (imagen=1, video=1/s).
 * Atómico vía RPC consume_api_key_credits (migración 20261208000001).
 * Devuelve { ok, creditsUsed, creditLimit, usageResetsAt } o { ok:false, reason }.
 * Fallback sin RPC: si la función no está deployada, permite el request
 * (fail-open) y loguea — el metering de requests sigue cubriendo la quota.
 *
 * @param {string} apiKey - API key en crudo (se hashea internamente)
 * @param {number} credits - créditos a consumir (>0)
 */
export async function consumeMediaforgeCredits(apiKey, credits) {
  const n = Number(credits);
  if (!Number.isInteger(n) || n <= 0) {
    return { ok: false, reason: 'invalid_credits' };
  }

  const keyHash = hashApiKey(apiKey);
  const monthStart = currentMonthStartISO();

  const { data, error } = await supabaseAdmin.rpc('consume_api_key_credits', {
    p_key_hash: keyHash,
    p_month_start: monthStart,
    p_credits: n,
  });

  if (error) {
    const missingFn =
      error.code === 'PGRST202' ||
      error.code === '42883' ||
      /could not find|does not exist|not find the function/i.test(error.message || '');
    if (missingFn) {
      console.warn(
        '[apiKeys] consume_api_key_credits no deployada — fail-open (metering por requests sigue activo)'
      );
      return { ok: true, creditsUsed: null, creditLimit: null, usageResetsAt: null };
    }
    console.warn('[apiKeys] consume_api_key_credits failed:', error.message);
    return { ok: true, creditsUsed: null, creditLimit: null, usageResetsAt: null };
  }

  const status = data?.status;
  if (status === 'ok') {
    const key = data?.key || {};
    return {
      ok: true,
      creditsUsed: Number(key.credits_used_this_month ?? 0),
      creditLimit: key.monthly_credit_limit ?? null,
      usageResetsAt: nextMonthStartISO(),
    };
  }
  if (status === 'credits_exceeded') {
    return {
      ok: false,
      reason: 'credits_exceeded',
      creditsUsed: Number(data?.credits_used_this_month ?? 0),
      creditLimit: data?.monthly_credit_limit ?? null,
      usageResetsAt: data?.usage_resets_at ?? nextMonthStartISO(),
    };
  }
  // invalid / expired / invalid_credits → la key ya pasó validateApiKey;
  // si llegó acá es un estado raro: fail-open para no romper el request.
  return { ok: true, creditsUsed: null, creditLimit: null, usageResetsAt: null };
}

/**
 * Consume créditos genéricos de una API key (cualquier producto).
 * Usa la misma RPC atómica consume_api_key_credits que MediaForge —
 * el nombre del wrapper es histórico; el mecanismo es por-organización.
 * Devuelve { ok, creditsUsed, creditLimit, usageResetsAt } o { ok:false, reason }.
 *
 * @param {string} apiKey - API key en crudo (se hashea internamente)
 * @param {number} credits - créditos a consumir (>0)
 */
export async function consumeApiKeyCredits(apiKey, credits) {
  return consumeMediaforgeCredits(apiKey, credits);
}

/**
 * Balance de créditos de una API key SIN consumir nada.
 * Devuelve { creditsUsedThisMonth, monthlyCreditLimit } o null si la key no existe.
 * Sirve para pre-gates baratos antes de operaciones costosas (ej. market reports).
 */
export async function getApiKeyCreditBalance(apiKey) {
  const keyHash = hashApiKey(apiKey);
  const { data, error } = await supabaseAdmin
    .from('api_keys')
    .select('credits_used_this_month, monthly_credit_limit')
    .eq('key_hash', keyHash)
    .eq('is_active', true)
    .maybeSingle();
  if (error || !data) return null;
  return {
    creditsUsedThisMonth: Number(data.credits_used_this_month || 0),
    monthlyCreditLimit:
      data.monthly_credit_limit === null || data.monthly_credit_limit === undefined
        ? null
        : Number(data.monthly_credit_limit),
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
  const { data: oldKey } = await supabaseAdmin
    .from('api_keys')
    .select('monthly_request_limit, monthly_credit_limit')
    .eq('key_hash', keyHash)
    .maybeSingle();
  await supabaseAdmin.from('api_keys').update({ is_active: false }).eq('key_hash', keyHash);

  // Create new key — preserva las quotas de la vieja (sin esto la rotación
  // regeneraba la key con límites en null = ilimitado).
  const rotated = await createApiKey(
    validation.organizationId,
    'Rotated API Key',
    validation.permissions || [],
    oldKey?.monthly_request_limit ?? null,
    oldKey?.monthly_credit_limit ?? null
  );
  // La cuota de requests ya venía consumida este ciclo; la nueva arranca en 0
  // por diseño del ciclo mensual (usage_reset_at = inicio de mes).
  return rotated;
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
    monthlyCreditLimit: key.monthly_credit_limit ?? null,
    creditsUsedThisMonth: key.credits_used_this_month ?? 0,
    usageResetAt: key.usage_reset_at,
    createdAt: key.created_at,
  }));
}
