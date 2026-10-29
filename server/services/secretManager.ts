/**
 * Secret Manager Service
 *
 * Centralized management of sensitive configuration with validation,
 * rotation support, and secure defaults.
 */

import dotenv from 'dotenv';
import crypto from 'crypto';
import logger from './logger.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const envPath = path.resolve(__dirname, '../../.env');

dotenv.config({ path: envPath });

interface SecretConfig {
  name: string;
  envVar: string;
  required: boolean;
  minLength?: number;
  description: string;
  validate?: (value: string) => boolean;
}

function isAllowedSupabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return true;

    const isProductionRuntime =
      process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT);
    return (
      !isProductionRuntime &&
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    );
  } catch {
    return false;
  }
}

const SECRET_CONFIGS: SecretConfig[] = [
  {
    name: 'JWT Secret',
    envVar: 'JWT_SECRET',
    required: true,
    minLength: 32,
    description: 'Secret key for JWT token signing',
    validate: (value) => value.length >= 32,
  },
  {
    name: 'Database URL',
    envVar: 'DATABASE_URL',
    required: true,
    description: 'PostgreSQL database connection string',
    validate: (value) => value.startsWith('postgres://') || value.startsWith('postgresql://'),
  },
  {
    name: 'Supabase URL',
    envVar: 'SUPABASE_URL',
    required: true,
    description: 'Supabase project URL',
    validate: isAllowedSupabaseUrl,
  },
  {
    name: 'Supabase Anon Key',
    envVar: 'SUPABASE_ANON_KEY',
    required: true,
    minLength: 20,
    description: 'Supabase anonymous/public key',
  },
  {
    name: 'Supabase Service Role Key',
    envVar: 'SUPABASE_SERVICE_ROLE_KEY',
    required: true,
    minLength: 20,
    description: 'Supabase service role key (admin access)',
  },
  {
    name: 'Rust Sidecar URL',
    envVar: 'RUST_SIDECAR_URL',
    required: false,
    description: 'Rust sidecar service URL (original monolith)',
    validate: (value) => value.startsWith('http://') || value.startsWith('https://'),
  },
  {
    name: 'Rust Media Sidecar URL',
    envVar: 'RUST_MEDIA_SIDECAR_URL',
    required: false,
    description: 'Rust media sidecar service URL (simplified for Neural Media Studio)',
    validate: (value) => value.startsWith('http://') || value.startsWith('https://'),
  },
  {
    name: 'AWS Access Key ID',
    envVar: 'AWS_ACCESS_KEY_ID',
    required: false,
    description: 'AWS access key for S3/R2',
  },
  {
    name: 'AWS Secret Access Key',
    envVar: 'AWS_SECRET_ACCESS_KEY',
    required: false,
    minLength: 16,
    description: 'AWS secret access key',
  },
  {
    name: 'Mercado Pago Access Token',
    envVar: 'MERCADOPAGO_ACCESS_TOKEN',
    required: false,
    minLength: 20,
    description: 'Mercado Pago API access token',
  },
  {
    name: 'Swarm Encryption Key',
    envVar: 'SWARM_ENCRYPTION_KEY',
    required: true,
    minLength: 32,
    description: 'Encryption key for swarm communication',
    validate: (value) => value.length >= 32,
  },
];

class SecretManager {
  private secrets: Map<string, string> = new Map();
  private validationErrors: string[] = [];
  private isInitialized: boolean = false;

  /**
   * Initialize secret manager and validate all secrets
   */
  initialize(): boolean {
    if (this.isInitialized) {
      logger.warn('SecretManager already initialized');
      return true;
    }

    logger.info('Initializing Secret Manager...');
    const availableEnvVars = Object.keys(process.env).filter(
      (k) =>
        k.includes('SUPABASE') ||
        k.includes('JWT') ||
        k.includes('DATABASE') ||
        k.includes('SWARM') ||
        k.includes('RUST') ||
        k.includes('SIDECAR')
    );
    logger.info(`Available environment variables: ${availableEnvVars.join(', ')}`);

    this.validationErrors = [];

    for (const config of SECRET_CONFIGS) {
      const value = process.env[config.envVar];

      if (!value) {
        if (config.required) {
          this.validationErrors.push(`Missing required secret: ${config.name} (${config.envVar})`);
          logger.error(`Missing required secret: ${config.name} (${config.envVar})`);
        } else {
          logger.info(`Optional secret not set: ${config.name} (${config.envVar})`);
        }
        continue;
      }

      // Validate secret if validation function is provided
      if (config.validate && !config.validate(value)) {
        this.validationErrors.push(`Invalid secret format: ${config.name} (${config.envVar})`);
        logger.error(`Invalid secret format: ${config.name} (${config.envVar})`);
        continue;
      }

      // Check minimum length if specified
      if (config.minLength && value.length < config.minLength) {
        this.validationErrors.push(
          `Secret too short: ${config.name} (${config.envVar}) - minimum ${config.minLength} characters`
        );
        logger.error(`Secret too short: ${config.name} (${config.envVar})`);
        continue;
      }

      // Store the secret
      this.secrets.set(config.envVar, value);
      logger.info(`✓ Secret loaded: ${config.name}`);
    }

    if (this.validationErrors.length > 0) {
      logger.error('Secret validation failed:', this.validationErrors);
      this.isInitialized = false;
      return false;
    }

    this.isInitialized = true;
    logger.info('Secret Manager initialized successfully');
    return true;
  }

  /**
   * Get a secret by environment variable name
   */
  getSecret(envVar: string): string | undefined {
    if (!this.isInitialized) {
      throw new Error('SecretManager not initialized. Call initialize() first.');
    }

    const secret = this.secrets.get(envVar);
    if (!secret) {
      logger.warn(`Secret not found: ${envVar}`);
    }
    return secret;
  }

  /**
   * Get a required secret, throw if not found
   */
  getRequiredSecret(envVar: string): string {
    const secret = this.getSecret(envVar);
    if (!secret) {
      throw new Error(`Required secret not found: ${envVar}`);
    }
    return secret;
  }

  /**
   * Check if a secret exists
   */
  hasSecret(envVar: string): boolean {
    return this.secrets.has(envVar);
  }

  /**
   * Generate a cryptographically secure random secret
   */
  static generateSecret(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * Generate a JWT-compatible secret
   */
  static generateJwtSecret(): string {
    return this.generateSecret(64);
  }

  /**
   * Generate an encryption key
   */
  static generateEncryptionKey(): string {
    return this.generateSecret(32);
  }

  /**
   * Hash a secret for comparison (SHA-256)
   */
  static hashSecret(secret: string): string {
    return crypto.createHash('sha256').update(secret).digest('hex');
  }

  /**
   * Validate secret format
   */
  static validateSecret(secret: string, minLength: number = 32): boolean {
    return secret.length >= minLength;
  }

  /**
   * Get validation errors
   */
  getValidationErrors(): string[] {
    return [...this.validationErrors];
  }

  /**
   * Check if initialization was successful
   */
  isValid(): boolean {
    return this.isInitialized;
  }

  /**
   * Get all loaded secret names (for debugging, not actual values)
   */
  getLoadedSecretNames(): string[] {
    return Array.from(this.secrets.keys());
  }
}

// Export singleton instance
export const secretManager = new SecretManager();

// Export utility functions as convenience wrappers
export function generateSecret(length: number = 32): string {
  return SecretManager.generateSecret(length);
}

export function generateJwtSecret(): string {
  return SecretManager.generateJwtSecret();
}

export function generateEncryptionKey(): string {
  return SecretManager.generateEncryptionKey();
}

export function hashSecret(secret: string): string {
  return SecretManager.hashSecret(secret);
}

export function validateSecret(secret: string, minLength: number = 32): boolean {
  return SecretManager.validateSecret(secret, minLength);
}

export default secretManager;
