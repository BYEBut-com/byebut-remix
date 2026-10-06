// Performance optimization applied: Optimize maintainability in C:\Users\byebu\Desktop\ByeBut Remix\server\services\encryptionService.ts
// Applied by ByeBut Prediction Engine - 2026-09-22 05:47:44 UTC

/**
 * E2E Encryption Service (OPCIONAL - feature flag)
 *
 * Implementa cifrado end-to-end opcional para telemetría sensible.
 * Solo se activa si E2E_ENABLED=true en .env
 *
 * NOTA: Este es E2E básico con clave simétrica derivada del user.
 * Para E2E "verdadero" (zero-knowledge), cada usuario debe gestionar su propia clave.
 *
 * Created: 2026-08-31
 * Optimized: 2026-09-22 - Type safety, error handling, validation improvements
 */

import crypto from 'crypto';
import logger from './logger.js';

// Constants for encryption configuration
const ENCRYPTION_CONSTANTS = {
  ALGORITHM: 'aes-256-gcm' as const,
  PBKDF2_ITERATIONS: 100000,
  KEY_LENGTH: 32, // 256 bits
  SALT_LENGTH: 16,
  IV_LENGTH: 12, // GCM recommended IV length
} as const;

export interface EncryptionConfig {
  enabled: boolean;
  algorithm: string;
  keyDerivation: 'pbkdf2' | 'argon2';
}

export interface EncryptedData {
  salt: string;
  iv: string;
  authTag: string;
  ciphertext: string;
}

export class EncryptionService {
  private config: EncryptionConfig;
  private algorithm: string = ENCRYPTION_CONSTANTS.ALGORITHM;
  private iterations: number = ENCRYPTION_CONSTANTS.PBKDF2_ITERATIONS;
  private keyLength: number = ENCRYPTION_CONSTANTS.KEY_LENGTH;

  constructor(config?: Partial<EncryptionConfig>) {
    this.config = {
      enabled: process.env.E2E_ENABLED === 'true',
      algorithm: 'aes-256-gcm',
      keyDerivation: 'pbkdf2',
      ...config,
    };

    if (this.config.enabled) {
      logger.info('EncryptionService initialized (E2E enabled)');
    } else {
      logger.info('EncryptionService initialized (E2E disabled)');
    }
  }

  /**
   * Deriva clave de cifrado desde user secret
   *
   * IMPORTANTE: En producción, el "userSecret" debe ser único por usuario
   * y estar guardado en su keychain local (no en DB).
   *
   * Para MVP: derivamos desde user_id + DEVICE_JWT_SECRET
   */
  private deriveKey(userSecret: string, salt: Buffer): Buffer {
    if (!userSecret || userSecret.length < 8) {
      throw new Error('User secret must be at least 8 characters');
    }
    if (!salt || salt.length !== ENCRYPTION_CONSTANTS.SALT_LENGTH) {
      throw new Error('Salt must be 16 bytes');
    }

    return crypto.pbkdf2Sync(
      userSecret,
      salt,
      this.iterations,
      this.keyLength,
      'sha256'
    );
  }

  /**
   * Cifra plaintext con E2E (si enabled)
   *
   * @param plaintext - Texto a cifrar
   * @param userSecret - Secreto del usuario (ej: user_id + master_key)
   * @returns Base64 string: salt:iv:authTag:ciphertext
   */
  encrypt(plaintext: string, userSecret: string): string {
    if (!this.config.enabled) {
      return plaintext;
    }

    if (!plaintext) {
      throw new Error('Plaintext cannot be empty');
    }
    if (!userSecret) {
      throw new Error('User secret cannot be empty');
    }

    try {
      const salt = crypto.randomBytes(ENCRYPTION_CONSTANTS.SALT_LENGTH);
      const iv = crypto.randomBytes(ENCRYPTION_CONSTANTS.IV_LENGTH);
      const key = this.deriveKey(userSecret, salt);
      const cipher = crypto.createCipheriv(this.algorithm, key, iv);

      let ciphertext = cipher.update(plaintext, 'utf8', 'base64');
      ciphertext += cipher.final('base64');

      const authTag = (cipher as any).getAuthTag() as Buffer;

      const encrypted = [
        salt.toString('base64'),
        iv.toString('base64'),
        authTag.toString('base64'),
        ciphertext,
      ].join(':');

      return encrypted;
    } catch (error) {
      logger.error('Encryption error', { error });
      throw new Error('Encryption failed');
    }
  }

  /**
   * Descifra ciphertext con E2E (si enabled)
   *
   * @param encrypted - String cifrado (formato: salt:iv:authTag:ciphertext)
   * @param userSecret - Secreto del usuario
   * @returns Plaintext original
   */
  decrypt(encrypted: string, userSecret: string): string {
    if (!this.config.enabled) {
      return encrypted;
    }

    if (!encrypted) {
      throw new Error('Encrypted data cannot be empty');
    }
    if (!userSecret) {
      throw new Error('User secret cannot be empty');
    }

    try {
      const parts = encrypted.split(':');
      if (parts.length !== 4) {
        throw new Error('Invalid encrypted format: expected 4 parts');
      }

      const [saltPart, ivPart, authTagPart, ciphertext] = parts;
      if (!saltPart || !ivPart || !authTagPart || !ciphertext) {
        throw new Error('Invalid encrypted format: missing parts');
      }

      const salt = Buffer.from(saltPart, 'base64');
      const iv = Buffer.from(ivPart, 'base64');
      const authTag = Buffer.from(authTagPart, 'base64');

      if (salt.length !== ENCRYPTION_CONSTANTS.SALT_LENGTH) {
        throw new Error('Invalid salt length');
      }
      if (iv.length !== ENCRYPTION_CONSTANTS.IV_LENGTH) {
        throw new Error('Invalid IV length');
      }

      const key = this.deriveKey(userSecret, salt);
      const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
      (decipher as any).setAuthTag(authTag);

      return decipher.update(ciphertext, 'base64', 'utf8') + decipher.final('utf8');
    } catch (error) {
      logger.error('Decryption error', { error });
      throw new Error('Decryption failed');
    }
  }

  /**
   * Cifra objeto JSON
   */
  encryptJSON(data: unknown, userSecret: string): string {
    if (data === null || data === undefined) {
      throw new Error('Data cannot be null or undefined');
    }
    const plaintext = JSON.stringify(data);
    return this.encrypt(plaintext, userSecret);
  }

  /**
   * Descifra y parsea JSON
   */
  decryptJSON<T = unknown>(encrypted: string, userSecret: string): T {
    const plaintext = this.decrypt(encrypted, userSecret);
    try {
      return JSON.parse(plaintext) as T;
    } catch (error) {
      logger.error('JSON parse error during decryption', { error });
      throw new Error('Failed to parse decrypted JSON');
    }
  }

  /**
   * Estructura datos cifrados para mejor validación
   */
  encryptStructured(data: unknown, userSecret: string): EncryptedData {
    const encrypted = this.encryptJSON(data, userSecret);
    const [salt, iv, authTag, ciphertext] = encrypted.split(':');

    if (!salt || !iv || !authTag || !ciphertext) {
      throw new Error('Invalid encrypted payload structure');
    }

    return {
      salt,
      iv,
      authTag,
      ciphertext,
    };
  }

  /**
   * Descifra datos estructurados
   */
  decryptStructured<T = unknown>(encrypted: EncryptedData, userSecret: string): T {
    const encryptedString = [
      encrypted.salt,
      encrypted.iv,
      encrypted.authTag,
      encrypted.ciphertext,
    ].join(':');
    return this.decryptJSON<T>(encryptedString, userSecret);
  }

  /**
   * Verifica si E2E está habilitado
   */
  isEnabled(): boolean {
    return this.config.enabled;
  }
}

// Export singleton
export const encryptionService = new EncryptionService();
