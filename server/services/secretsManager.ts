/**
 * Secrets Manager - Per-app secrets management with AES-256-GCM encryption
 * 
 * Provides scoped secret storage for generated applications with:
 * - AES-256-GCM encryption
 * - Automatic rotation
 * - Scoped access (app, global, env)
 * - Optional expiration
 */

import crypto from 'crypto';
import { pool } from './dbPool.js';
import { logger } from './logger.js';

export interface SecretMetadata {
  id: string;
  app_id: string;
  secret_key: string;
  secret_version: number;
  scope: 'app' | 'global' | 'env';
  is_active: boolean;
  expires_at: string | null;
  last_rotated_at: string;
  created_at: string;
  updated_at: string;
}

export interface SecretValue {
  value: string;
  metadata: SecretMetadata;
}

export interface CreateSecretInput {
  app_id: string;
  secret_key: string;
  secret_value: string;
  scope?: 'app' | 'global' | 'env';
  expires_at?: Date;
}

export interface UpdateSecretInput {
  secret_value: string;
  expires_at?: Date;
}

/**
 * Secrets Manager Class
 */
export class SecretsManager {
  private encryptionKey: Buffer;

  constructor() {
    // Load encryption key from environment
    const keyHex = process.env.APP_SECRETS_ENCRYPTION_KEY;
    if (!keyHex) {
      throw new Error('APP_SECRETS_ENCRYPTION_KEY environment variable is required');
    }
    // Validate key length (32 bytes = 256 bits)
    if (keyHex.length !== 64) {
      throw new Error('APP_SECRETS_ENCRYPTION_KEY must be 64 hex characters (32 bytes)');
    }
    this.encryptionKey = Buffer.from(keyHex, 'hex');
  }

  /**
   * Encrypt a secret value using AES-256-GCM
   */
  private encrypt(value: string): { encrypted: string; iv: string } {
    const iv = crypto.randomBytes(12); // 12 bytes for GCM
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    
    let encrypted = cipher.update(value, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const authTag = cipher.getAuthTag();
    const encryptedWithAuthTag = encrypted + authTag.toString('hex');
    
    return {
      encrypted: encryptedWithAuthTag,
      iv: iv.toString('hex'),
    };
  }

  /**
   * Decrypt a secret value using AES-256-GCM
   */
  private decrypt(encrypted: string, iv: string): string {
    const ivBuffer = Buffer.from(iv, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.encryptionKey, ivBuffer);
    
    // Extract auth tag (last 32 hex chars = 16 bytes)
    const authTagHex = encrypted.slice(-32);
    const encryptedData = encrypted.slice(0, -32);
    
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
    
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }

  /**
   * Create a new secret for an app
   */
  async createSecret(input: CreateSecretInput): Promise<SecretValue> {
    const { app_id, secret_key, secret_value, scope = 'app', expires_at } = input;

    // Encrypt the secret
    const { encrypted, iv } = this.encrypt(secret_value);

    // Insert into database
    const result = await pool.query(
      `INSERT INTO app_secrets (app_id, secret_key, secret_value_encrypted, secret_value_iv, scope, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, app_id, secret_key, secret_version, scope, is_active, expires_at, last_rotated_at, created_at, updated_at`,
      [app_id, secret_key, encrypted, iv, scope, expires_at || null]
    );

    const row = result.rows[0];
    return {
      value: secret_value,
      metadata: {
        id: row.id,
        app_id: row.app_id,
        secret_key: row.secret_key,
        secret_version: row.secret_version,
        scope: row.scope,
        is_active: row.is_active,
        expires_at: row.expires_at,
        last_rotated_at: row.last_rotated_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
    };
  }

  /**
   * Get a secret by app_id and secret_key
   */
  async getSecret(app_id: string, secret_key: string): Promise<SecretValue | null> {
    const result = await pool.query(
      `SELECT id, app_id, secret_key, secret_value_encrypted, secret_value_iv, 
              secret_version, scope, is_active, expires_at, last_rotated_at, created_at, updated_at
       FROM app_secrets
       WHERE app_id = $1 AND secret_key = $2 AND is_active = TRUE
       ORDER BY secret_version DESC
       LIMIT 1`,
      [app_id, secret_key]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    const decrypted = this.decrypt(row.secret_value_encrypted, row.secret_value_iv);

    return {
      value: decrypted,
      metadata: {
        id: row.id,
        app_id: row.app_id,
        secret_key: row.secret_key,
        secret_version: row.secret_version,
        scope: row.scope,
        is_active: row.is_active,
        expires_at: row.expires_at,
        last_rotated_at: row.last_rotated_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
    };
  }

  /**
   * List all secrets for an app
   */
  async listSecrets(app_id: string): Promise<SecretMetadata[]> {
    const result = await pool.query(
      `SELECT id, app_id, secret_key, secret_version, scope, is_active, 
              expires_at, last_rotated_at, created_at, updated_at
       FROM app_secrets
       WHERE app_id = $1
       ORDER BY secret_key, secret_version DESC`,
      [app_id]
    );

    return result.rows.map(row => ({
      id: row.id,
      app_id: row.app_id,
      secret_key: row.secret_key,
      secret_version: row.secret_version,
      scope: row.scope,
      is_active: row.is_active,
      expires_at: row.expires_at,
      last_rotated_at: row.last_rotated_at,
      created_at: row.created_at,
      updated_at: row.updated_at,
    }));
  }

  /**
   * Update a secret (creates new version)
   */
  async updateSecret(app_id: string, secret_key: string, input: UpdateSecretInput): Promise<SecretValue> {
    const { secret_value, expires_at } = input;

    // Get current version
    const currentResult = await pool.query(
      `SELECT secret_version FROM app_secrets
       WHERE app_id = $1 AND secret_key = $2 AND is_active = TRUE
       LIMIT 1`,
      [app_id, secret_key]
    );

    if (currentResult.rows.length === 0) {
      throw new Error('Secret not found');
    }

    const currentVersion = currentResult.rows[0].secret_version;
    const newVersion = currentVersion + 1;

    // Deactivate old secret
    await pool.query(
      `UPDATE app_secrets SET is_active = FALSE
       WHERE app_id = $1 AND secret_key = $2 AND is_active = TRUE`,
      [app_id, secret_key]
    );

    // Encrypt new value
    const { encrypted, iv } = this.encrypt(secret_value);

    // Insert new version
    const result = await pool.query(
      `INSERT INTO app_secrets (app_id, secret_key, secret_value_encrypted, secret_value_iv, 
                                secret_version, scope, expires_at, last_rotated_at)
       SELECT $1, $2, $3, $4, $5, scope, $6, NOW()
       FROM app_secrets
       WHERE app_id = $1 AND secret_key = $2 AND is_active = FALSE
       LIMIT 1
       RETURNING id, app_id, secret_key, secret_version, scope, is_active, expires_at, last_rotated_at, created_at, updated_at`,
      [app_id, secret_key, encrypted, iv, newVersion, expires_at || null]
    );

    const row = result.rows[0];
    return {
      value: secret_value,
      metadata: {
        id: row.id,
        app_id: row.app_id,
        secret_key: row.secret_key,
        secret_version: row.secret_version,
        scope: row.scope,
        is_active: row.is_active,
        expires_at: row.expires_at,
        last_rotated_at: row.last_rotated_at,
        created_at: row.created_at,
        updated_at: row.updated_at,
      },
    };
  }

  /**
   * Delete a secret
   */
  async deleteSecret(app_id: string, secret_key: string): Promise<boolean> {
    const result = await pool.query(
      `DELETE FROM app_secrets WHERE app_id = $1 AND secret_key = $2 RETURNING id`,
      [app_id, secret_key]
    );

    return result.rows.length > 0;
  }

  /**
   * Rotate a secret (increment version, re-encrypt)
   */
  async rotateSecret(app_id: string, secret_key: string): Promise<SecretValue> {
    // Get current secret
    const current = await this.getSecret(app_id, secret_key);
    if (!current) {
      throw new Error('Secret not found');
    }

    // Update with same value (creates new version)
    return this.updateSecret(app_id, secret_key, { secret_value: current.value });
  }

  /**
   * Cleanup expired secrets
   */
  async cleanupExpiredSecrets(): Promise<number> {
    const result = await pool.query('SELECT cleanup_expired_secrets() AS count');
    return parseInt(result.rows[0].count, 10);
  }
}

// Singleton instance
let secretsManagerInstance: SecretsManager | null = null;

export function getSecretsManager(): SecretsManager {
  if (!secretsManagerInstance) {
    secretsManagerInstance = new SecretsManager();
  }
  return secretsManagerInstance;
}
