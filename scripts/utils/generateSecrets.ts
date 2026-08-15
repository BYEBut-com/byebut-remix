/**
 * Generate Secure Secrets Script
 * 
 * This script generates cryptographically secure secrets for development
 * and production environments. Never commit these secrets to version control.
 */

import crypto from 'crypto';

// Generate cryptographically secure random string
function generateSecret(length: number): string {
  return crypto.randomBytes(Math.ceil(length / 2)).toString('hex').slice(0, length);
}

// Generate JWT secret (base64url encoded)
function generateJwtSecret(): string {
  return crypto.randomBytes(32).toString('base64url');
}

// Generate encryption key (hex encoded)
function generateEncryptionKey(): string {
  return crypto.randomBytes(32).toString('hex');
}

console.log('🔐 Generating Secure Secrets for ByeBut Platform\n');

const secrets = {
  JWT_SECRET: generateJwtSecret(),
  DATABASE_PASSWORD: generateSecret(32),
  SUPABASE_JWT_SECRET: generateJwtSecret(),
  SWARM_ENCRYPTION_KEY: generateEncryptionKey(),
  RUST_SIDECAR_API_KEY: generateSecret(32),
  SESSION_SECRET: generateSecret(32),
  ENCRYPTION_KEY: generateEncryptionKey(),
};

console.log('Generated Secrets:');
console.log('===================\n');

Object.entries(secrets).forEach(([key, value]) => {
  console.log(`${key}=${value}`);
});

console.log('\n⚠️  IMPORTANT SECURITY NOTES:');
console.log('1. Copy these secrets to your .env file');
console.log('2. Never commit .env file to version control');
console.log('3. Use different secrets for development and production');
console.log('4. Rotate secrets regularly in production');
console.log('5. Store production secrets in a secure secret manager (AWS Secrets Manager, HashiCorp Vault, etc.)\n');

console.log('✅ Secrets generated successfully!');