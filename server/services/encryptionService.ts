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
 */

import crypto from 'crypto';
import logger from './logger.js';

export interface EncryptionConfig {
  enabled: boolean;
  algorithm: string;
  keyDerivation: 'pbkdf2' | 'argon2';
}

export class EncryptionService {
  private config: EncryptionConfig;
  private algorithm: string = 'aes-256-gcm';
  private iterations: number = 100000; // PBKDF2 iterations
  private keyLength: number = 32; // 256 bits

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
      // E2E deshabilitado → retornar plaintext
      return plaintext;
    }

    try {
      // Generate random salt and IV
      const salt = crypto.randomBytes(16);
      const iv = crypto.randomBytes(12); // GCM recommended IV: 12 bytes

      // Derive key
      const key = this.deriveKey(userSecret, salt);

      // Create cipher
      const cipher = crypto.createCipheriv(this.algorithm, key, iv);

      // Encrypt
      let ciphertext = cipher.update(plaintext, 'utf8', 'base64');
      ciphertext += cipher.final('base64');

      // Get auth tag (GCM) - cast to any para evitar error de tipo
      const authTag = (cipher as any).getAuthTag() as Buffer;

      // Format: salt:iv:authTag:ciphertext (all base64)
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
      // E2E deshabilitado → retornar texto como está
      return encrypted;
    }

    try {
      // Parse format: salt:iv:authTag:ciphertext
      const parts = encrypted.split(':');
      if (parts.length !== 4) {
        throw new Error('Invalid encrypted format');
      }

      const [saltPart, ivPart, authTagPart, ciphertext] = parts;
      if (!saltPart || !ivPart || !authTagPart || !ciphertext) {
        throw new Error('Invalid encrypted format');
      }
      const salt = Buffer.from(saltPart, 'base64');
      const iv = Buffer.from(ivPart, 'base64');
      const authTag = Buffer.from(authTagPart, 'base64');

      // Derive key
      const key = this.deriveKey(userSecret, salt);

      // Create decipher
      const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
      (decipher as any).setAuthTag(authTag);

      // Decrypt
      return decipher.update(ciphertext, 'base64', 'utf8') + decipher.final('utf8');
    } catch (error) {
      logger.error('Decryption error', { error });
      throw new Error('Decryption failed');
    }
  }

  /**
   * Cifra objeto JSON
   */
  encryptJSON(data: any, userSecret: string): string {
    const plaintext = JSON.stringify(data);
    return this.encrypt(plaintext, userSecret);
  }

  /**
   * Descifra y parsea JSON
   */
  decryptJSON<T = any>(encrypted: string, userSecret: string): T {
    const plaintext = this.decrypt(encrypted, userSecret);
    return JSON.parse(plaintext);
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
