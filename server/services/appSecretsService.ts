/**
 * App Secrets Service - Per-app secret management with AES-256-GCM encryption
 *
 * Manages API keys, tokens, and other secrets for generated applications.
 * Secrets are encrypted using AES-256-GCM before storage.
 */

import crypto from 'crypto';
import { pool } from './dbPool.js';
import { logger } from './logger.js';

// ============================================================================
// TYPES
// ============================================================================

export interface SecretMetadata {
  provider?: string;
  description?: string;
  rotation_interval_days?: number;
  [key: string]: unknown;
}

export interface CreateSecretRequest {
  app_id: string;
  secret_key: string;
  secret_value: string;
  secret_type: 'api_key' | 'token' | 'password' | 'certificate' | 'other';
  provider?: string;
  description?: string;
  rotation_interval_days?: number;
  metadata?: SecretMetadata;
}

export interface SecretResponse {
  id: string;
  app_id: string;
  secret_key: string;
  secret_type: string;
  provider: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
  last_rotated_at: string | null;
  rotation_interval_days: number;
  metadata: SecretMetadata;
}

// ============================================================================
// ENCRYPTION UTILITIES (AES-256-GCM)
// ============================================================================

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32; // 256 bits
const IV_LENGTH = 16; // 96 bits for GCM
const SALT_LENGTH = 64;
const TAG_LENGTH = 16; // GCM auth tag length

/**
 * Derive encryption key from secret using PBKDF2
 */
function deriveKey(secret: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(secret, salt, 100000, KEY_LENGTH, 'sha256');
}

/**
 * Encrypt value using AES-256-GCM
 * Returns { encrypted: string, nonce: string }
 */
export function encryptSecret(value: string, masterKey: string): {
  encrypted: string;
  nonce: string;
} {
  try {
    // Generate random salt and nonce
    const salt = crypto.randomBytes(SALT_LENGTH);
    const nonce = crypto.randomBytes(IV_LENGTH);

    // Derive key
    const key = deriveKey(masterKey, salt);

    // Encrypt
    const cipher = crypto.createCipheriv(ALGORITHM, key, nonce);
    let encrypted = cipher.update(value, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    // Get auth tag
    const authTag = cipher.getAuthTag();

    // Combine: salt + nonce + authTag + encrypted
    const combined = Buffer.concat([salt, nonce, authTag, Buffer.from(encrypted, 'hex')]);

    return {
      encrypted: combined.toString('base64'),
      nonce: nonce.toString('base64'),
    };
  } catch (error) {
    logger.error('[AppSecrets] Encryption failed:', error);
    throw new Error('Failed to encrypt secret');
  }
}

/**
 * Decrypt value using AES-256-GCM
 */
export function decryptSecret(
  encryptedValue: string,
  nonce: string,
  masterKey: string
): string {
  try {
    const combined = Buffer.from(encryptedValue, 'base64');
    const nonceBuffer = Buffer.from(nonce, 'base64');

    // Extract components
    const salt = combined.subarray(0, SALT_LENGTH);
    const extractedNonce = combined.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
    const authTag = combined.subarray(
      SALT_LENGTH + IV_LENGTH,
      SALT_LENGTH + IV_LENGTH + TAG_LENGTH
    );
    const encrypted = combined.subarray(SALT_LENGTH + IV_LENGTH + TAG_LENGTH);

    // Derive key
    const key = deriveKey(masterKey, salt);

    // Decrypt
    const decipher = crypto.createDecipheriv(ALGORITHM, key, extractedNonce);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(encrypted);
    decrypted = Buffer.concat([decrypted, decipher.final()]);

    return decrypted.toString('utf8');
  } catch (error) {
    logger.error('[AppSecrets] Decryption failed:', error);
    throw new Error('Failed to decrypt secret');
  }
}

// ============================================================================
// SERVICE METHODS
// ============================================================================

/**
 * Create a new secret for an app
 */
export async function createSecret(
  request: CreateSecretRequest,
  user_id: string
): Promise<SecretResponse> {
  const masterKey = process.env.APP_SECRETS_MASTER_KEY;
  if (!masterKey) {
    throw new Error('APP_SECRETS_MASTER_KEY not configured');
  }

  // Verify user owns the app
  const appCheck = await pool.query(
    'SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2',
    [request.app_id, user_id]
  );

  if (appCheck.rows.length === 0) {
    throw new Error('App not found or access denied');
  }

  // Encrypt the secret value
  const { encrypted, nonce } = encryptSecret(request.secret_value, masterKey);

  // Insert into database
  const result = await pool.query(
    `INSERT INTO app_secrets 
     (app_id, secret_key, secret_value_encrypted, secret_value_nonce, secret_type, provider, description, rotation_interval_days, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      request.app_id,
      request.secret_key,
      encrypted,
      nonce,
      request.secret_type,
      request.provider || null,
      request.description || null,
      request.rotation_interval_days || 90,
      JSON.stringify(request.metadata || {}),
    ]
  );

  logger.info(`[AppSecrets] Created secret ${request.secret_key} for app ${request.app_id}`);

  return mapRowToResponse(result.rows[0]);
}

/**
 * Get all secrets for an app (without decrypting values)
 */
export async function getAppSecrets(app_id: string, user_id: string): Promise<SecretResponse[]> {
  // Verify user owns the app
  const appCheck = await pool.query(
    'SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2',
    [app_id, user_id]
  );

  if (appCheck.rows.length === 0) {
    throw new Error('App not found or access denied');
  }

  const result = await pool.query(
    'SELECT id, app_id, secret_key, secret_type, provider, description, created_at, updated_at, last_rotated_at, rotation_interval_days, metadata FROM app_secrets WHERE app_id = $1 ORDER BY secret_key',
    [app_id]
  );

  return result.rows.map(mapRowToResponse);
}

/**
 * Get a specific secret (with decrypted value)
 */
export async function getSecret(
  app_id: string,
  secret_key: string,
  user_id: string
): Promise<SecretResponse & { secret_value: string }> {
  const masterKey = process.env.APP_SECRETS_MASTER_KEY;
  if (!masterKey) {
    throw new Error('APP_SECRETS_MASTER_KEY not configured');
  }

  // Verify user owns the app
  const appCheck = await pool.query(
    'SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2',
    [app_id, user_id]
  );

  if (appCheck.rows.length === 0) {
    throw new Error('App not found or access denied');
  }

  const result = await pool.query(
    'SELECT * FROM app_secrets WHERE app_id = $1 AND secret_key = $2',
    [app_id, secret_key]
  );

  if (result.rows.length === 0) {
    throw new Error('Secret not found');
  }

  const row = result.rows[0];

  // Decrypt the value
  const secret_value = decryptSecret(
    row.secret_value_encrypted,
    row.secret_value_nonce,
    masterKey
  );

  return {
    ...mapRowToResponse(row),
    secret_value,
  };
}

/**
 * Update a secret
 */
export async function updateSecret(
  app_id: string,
  secret_key: string,
  new_value: string,
  user_id: string
): Promise<SecretResponse> {
  const masterKey = process.env.APP_SECRETS_MASTER_KEY;
  if (!masterKey) {
    throw new Error('APP_SECRETS_MASTER_KEY not configured');
  }

  // Verify user owns the app
  const appCheck = await pool.query(
    'SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2',
    [app_id, user_id]
  );

  if (appCheck.rows.length === 0) {
    throw new Error('App not found or access denied');
  }

  // Encrypt the new value
  const { encrypted, nonce } = encryptSecret(new_value, masterKey);

  // Update in database
  const result = await pool.query(
    `UPDATE app_secrets 
     SET secret_value_encrypted = $3, 
         secret_value_nonce = $4, 
         updated_at = NOW(),
         last_rotated_at = NOW()
     WHERE app_id = $1 AND secret_key = $2
     RETURNING *`,
    [app_id, secret_key, encrypted, nonce]
  );

  if (result.rows.length === 0) {
    throw new Error('Secret not found');
  }

  logger.info(`[AppSecrets] Updated secret ${secret_key} for app ${app_id}`);

  return mapRowToResponse(result.rows[0]);
}

/**
 * Delete a secret
 */
export async function deleteSecret(app_id: string, secret_key: string, user_id: string): Promise<void> {
  // Verify user owns the app
  const appCheck = await pool.query(
    'SELECT id FROM generated_apps WHERE id = $1 AND user_id = $2',
    [app_id, user_id]
  );

  if (appCheck.rows.length === 0) {
    throw new Error('App not found or access denied');
  }

  const result = await pool.query(
    'DELETE FROM app_secrets WHERE app_id = $1 AND secret_key = $2 RETURNING id',
    [app_id, secret_key]
  );

  if (result.rows.length === 0) {
    throw new Error('Secret not found');
  }

  logger.info(`[AppSecrets] Deleted secret ${secret_key} for app ${app_id}`);
}

/**
 * Check for secrets that need rotation
 */
export async function checkSecretsNeedingRotation(): Promise<Array<{ app_id: string; secret_key: string }>> {
  const result = await pool.query(
    `SELECT app_id, secret_key 
     FROM check_and_rotate_secrets()`
  );

  return result.rows;
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function mapRowToResponse(row: any): SecretResponse {
  return {
    id: row.id,
    app_id: row.app_id,
    secret_key: row.secret_key,
    secret_type: row.secret_type,
    provider: row.provider,
    description: row.description,
    created_at: row.created_at,
    updated_at: row.updated_at,
    last_rotated_at: row.last_rotated_at,
    rotation_interval_days: row.rotation_interval_days,
    metadata: typeof row.metadata === 'string' ? JSON.parse(row.metadata) : row.metadata,
  };
}
