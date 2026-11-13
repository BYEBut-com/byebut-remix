/**
 * Secrets Manager Tests
 * Tests for AES-256-GCM encryption and secret management
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { SecretsManager } from '../secretsManager.js';
import { pool } from '../dbPool.js';

describe.skip('SecretsManager', () => {
  // TODO: Fix SSL connection error - requires PostgreSQL SSL configuration
  let secretsManager: SecretsManager;
  let testAppId: string;

  beforeAll(async () => {
    // Set up test encryption key
    process.env.APP_SECRETS_ENCRYPTION_KEY = '0'.repeat(64);
    secretsManager = new SecretsManager();

    // Create test app
    const result = await pool.query(
      `INSERT INTO generated_apps (user_id, app_name, template, description, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      ['00000000-0000-0000-0000-000000000000', 'test-app', 'wellness', 'Test app', 'generated']
    );
    testAppId = result.rows[0].id;
  });

  afterAll(async () => {
    // Clean up test data
    await pool.query('DELETE FROM app_secrets WHERE app_id = $1', [testAppId]);
    await pool.query('DELETE FROM generated_apps WHERE id = $1', [testAppId]);
  });

  describe('Encryption/Decryption', () => {
    it('should encrypt and decrypt correctly', () => {
      const value = 'test-secret-value-123';
      const { encrypted, iv } = secretsManager['encrypt'](value);
      const decrypted = secretsManager['decrypt'](encrypted, iv);

      expect(decrypted).toBe(value);
      expect(encrypted).not.toBe(value);
      expect(iv).toHaveLength(24); // 12 bytes * 2 hex chars
    });

    it('should produce different ciphertext for same plaintext', () => {
      const value = 'test-secret-value';
      const { encrypted: e1 } = secretsManager['encrypt'](value);
      const { encrypted: e2 } = secretsManager['encrypt'](value);

      expect(e1).not.toBe(e2);
    });

    it('should handle empty strings', () => {
      const value = '';
      const { encrypted, iv } = secretsManager['encrypt'](value);
      const decrypted = secretsManager['decrypt'](encrypted, iv);

      expect(decrypted).toBe(value);
    });

    it('should handle special characters', () => {
      const value = 'test!@#$%^&*()_+-=[]{}|;:\'",.<>?/~`';
      const { encrypted, iv } = secretsManager['encrypt'](value);
      const decrypted = secretsManager['decrypt'](encrypted, iv);

      expect(decrypted).toBe(value);
    });
  });

  describe('Secret Lifecycle', () => {
    it('should create a secret', async () => {
      const result = await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'OPENAI_API_KEY',
        secret_value: 'sk-test-123',
      });

      expect(result.value).toBe('sk-test-123');
      expect(result.metadata.secret_key).toBe('OPENAI_API_KEY');
      expect(result.metadata.secret_version).toBe(1);
      expect(result.metadata.is_active).toBe(true);
    });

    it('should get a secret', async () => {
      await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'PAYMENT_PROVIDER_KEY',
        secret_value: 'sk-test-456',
      });

      const result = await secretsManager.getSecret(testAppId, 'PAYMENT_PROVIDER_KEY');

      expect(result).not.toBeNull();
      expect(result?.value).toBe('sk-test-456');
      expect(result?.metadata.secret_key).toBe('PAYMENT_PROVIDER_KEY');
    });

    it('should return null for non-existent secret', async () => {
      const result = await secretsManager.getSecret(testAppId, 'NON_EXISTENT');

      expect(result).toBeNull();
    });

    it('should list all secrets for an app', async () => {
      await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'SECRET_1',
        secret_value: 'value-1',
      });
      await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'SECRET_2',
        secret_value: 'value-2',
      });

      const secrets = await secretsManager.listSecrets(testAppId);

      expect(secrets.length).toBeGreaterThanOrEqual(2);
      expect(secrets.some((s) => s.secret_key === 'SECRET_1')).toBe(true);
      expect(secrets.some((s) => s.secret_key === 'SECRET_2')).toBe(true);
    });

    it('should update a secret (create new version)', async () => {
      await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'UPDATE_TEST',
        secret_value: 'original-value',
      });

      const updated = await secretsManager.updateSecret(testAppId, 'UPDATE_TEST', {
        secret_value: 'new-value',
      });

      expect(updated.value).toBe('new-value');
      expect(updated.metadata.secret_version).toBe(2);
    });

    it('should delete a secret', async () => {
      await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'DELETE_TEST',
        secret_value: 'to-delete',
      });

      const deleted = await secretsManager.deleteSecret(testAppId, 'DELETE_TEST');

      expect(deleted).toBe(true);

      const result = await secretsManager.getSecret(testAppId, 'DELETE_TEST');
      expect(result).toBeNull();
    });

    it('should rotate a secret', async () => {
      await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'ROTATE_TEST',
        secret_value: 'rotate-value',
      });

      const original = await secretsManager.getSecret(testAppId, 'ROTATE_TEST');
      const rotated = await secretsManager.rotateSecret(testAppId, 'ROTATE_TEST');

      expect(rotated.value).toBe(original?.value);
      expect(rotated.metadata.secret_version).toBe(original?.metadata.secret_version! + 1);
    });
  });

  describe('Scope and Expiration', () => {
    it('should create secret with custom scope', async () => {
      const result = await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'GLOBAL_SECRET',
        secret_value: 'global-value',
        scope: 'global',
      });

      expect(result.metadata.scope).toBe('global');
    });

    it('should create secret with expiration', async () => {
      const expiresAt = new Date(Date.now() + 3600000); // 1 hour from now
      const result = await secretsManager.createSecret({
        app_id: testAppId,
        secret_key: 'TEMP_SECRET',
        secret_value: 'temp-value',
        expires_at: expiresAt,
      });

      expect(result.metadata.expires_at).not.toBeNull();
    });
  });

  describe('Error Handling', () => {
    it('should throw error when encryption key is not set', () => {
      delete process.env.APP_SECRETS_ENCRYPTION_KEY;

      expect(() => new SecretsManager()).toThrow(
        'APP_SECRETS_ENCRYPTION_KEY environment variable is required'
      );
    });

    it('should throw error when encryption key is wrong length', () => {
      process.env.APP_SECRETS_ENCRYPTION_KEY = 'short-key';

      expect(() => new SecretsManager()).toThrow(
        'APP_SECRETS_ENCRYPTION_KEY must be 64 hex characters'
      );
    });

    it('should throw error when updating non-existent secret', async () => {
      await expect(
        secretsManager.updateSecret(testAppId, 'NON_EXISTENT', { secret_value: 'new' })
      ).rejects.toThrow('Secret not found');
    });

    it('should throw error when rotating non-existent secret', async () => {
      await expect(secretsManager.rotateSecret(testAppId, 'NON_EXISTENT')).rejects.toThrow(
        'Secret not found'
      );
    });
  });
});
