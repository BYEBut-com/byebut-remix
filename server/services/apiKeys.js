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
 * Create a new API key for an organization
 */
export async function createApiKey(
  organizationId,
  name,
  permissions = ['read', 'write']
) {
  const apiKey = generateApiKey();
  const keyHash = hashApiKey(apiKey);
  const now = new Date().toISOString();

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
    .select(`
      *,
      organizations (
        id,
        name,
        slug,
        plan_tier,
        is_active
      )
    `)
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

  // Update last used timestamp
  await supabaseAdmin
    .from('api_keys')
    .update({ last_used_at: new Date().toISOString() })
    .eq('id', data.id);

  return {
    valid: true,
    organizationId: data.organization_id,
    organization: data.organizations,
    permissions: data.permissions,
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
  await supabaseAdmin
    .from('api_keys')
    .update({ is_active: false })
    .eq('key_hash', keyHash);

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
    keyHash: key.key_hash,
    organizationId: key.organization_id,
    name: key.name,
    permissions: key.permissions,
    isActive: key.is_active,
    expiresAt: key.expires_at,
    lastUsedAt: key.last_used_at,
    createdAt: key.created_at,
  }));
}
