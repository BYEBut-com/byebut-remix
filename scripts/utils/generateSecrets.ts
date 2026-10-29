/**
 * Generate Secure Secrets Script - Enhanced for ByeBut
 *
 * This script generates cryptographically secure secrets for development
 * and production environments. Never commit these secrets to version control.
 */

import crypto from 'crypto';
import { writeFileSync, existsSync } from 'fs';

// Generate cryptographically secure random string
function generateSecret(length: number): string {
  return crypto
    .randomBytes(Math.ceil(length / 2))
    .toString('hex')
    .slice(0, length);
}

// Generate JWT secret (base64url encoded, minimum 64 characters)
function generateJwtSecret(): string {
  // Generate 48 bytes to ensure 64+ character base64url output
  return crypto.randomBytes(48).toString('base64url');
}

// Generate encryption key (hex encoded, 32 bytes = 64 characters)
function generateEncryptionKey(): string {
  return crypto.randomBytes(32).toString('hex');
}

// Generate UUID-like secret
function generateUuid(): string {
  return crypto.randomUUID();
}

function main() {
  console.log('🔐 GENERANDO SECRETOS SEGUROS PARA BYEBUT');
  console.log('==========================================\n');

  const secrets = {
    // Core security (minimum 64 chars for JWT)
    JWT_SECRET: generateJwtSecret(),
    SESSION_SECRET: generateSecret(32),
    ENCRYPTION_KEY: generateEncryptionKey(),
    SWARM_ENCRYPTION_KEY: generateEncryptionKey(),

    // Database
    DATABASE_PASSWORD: generateSecret(24),
    SUPABASE_JWT_SECRET: generateJwtSecret(),

    // API Keys
    RUST_SIDECAR_API_KEY: generateUuid(),
    WEBHOOK_SECRET: generateSecret(32),

    // Additional security
    CSRF_SECRET: generateSecret(32),
    COOKIE_SECRET: generateSecret(32),
  };

  console.log('🎯 Secretos Generados:');
  console.log('======================\n');

  // Display secrets with length information
  Object.entries(secrets).forEach(([key, value]) => {
    console.log(`${key}=${value}`);
    console.log(`   └── Longitud: ${value.length} caracteres\n`);
  });

  // Validate JWT_SECRET length
  if (secrets.JWT_SECRET.length < 64) {
    console.log('❌ ADVERTENCIA: JWT_SECRET tiene menos de 64 caracteres');
    // Regenerate with more bytes if needed
    secrets.JWT_SECRET = crypto.randomBytes(64).toString('base64url').substring(0, 64);
    console.log(`   └── Regenerado: ${secrets.JWT_SECRET} (${secrets.JWT_SECRET.length} chars)\n`);
  }

  // Create a secure .env.local file if it doesn't exist
  if (!existsSync('.env.local')) {
    const envContent = `# ByeBut - Generated Secure Secrets
# Generated on: ${new Date().toISOString()}
# NEVER commit this file to version control

${Object.entries(secrets)
  .map(([key, value]) => `${key}=${value}`)
  .join('\n')}

# Copy these to your .env file and add your other configuration
# Then delete this .env.local file for security
`;

    writeFileSync('.env.local', envContent);
    console.log('📄 Archivo .env.local creado con secretos seguros');
    console.log('   └── Copia los valores a tu .env y luego ELIMINA .env.local\n');
  }

  console.log('🛡️  NOTAS CRÍTICAS DE SEGURIDAD:');
  console.log('================================');
  console.log(
    '✅ JWT_SECRET: ' +
      (secrets.JWT_SECRET.length >= 64 ? 'SEGURO (64+ chars)' : 'DÉBIL (<64 chars)')
  );
  console.log(
    '✅ ENCRYPTION_KEY: ' +
      (secrets.ENCRYPTION_KEY.length === 64 ? 'SEGURO (64 chars hex)' : 'VERIFICAR LONGITUD')
  );
  console.log('✅ Todos los secretos son criptográficamente seguros');
  console.log('');
  console.log('📋 PRÓXIMOS PASOS:');
  console.log('1. Copiar estos secretos a tu archivo .env');
  console.log('2. NUNCA commitear .env a git');
  console.log('3. Usar secretos diferentes para desarrollo y producción');
  console.log('4. Rotar secretos cada 90 días en producción');
  console.log('5. Almacenar secretos de producción en Railway secrets');
  console.log('');
  console.log('🚀 COMANDO PARA RAILWAY:');
  console.log(`railway variables set JWT_SECRET="${secrets.JWT_SECRET}"`);
  console.log(`railway variables set SESSION_SECRET="${secrets.SESSION_SECRET}"`);
  console.log(`railway variables set ENCRYPTION_KEY="${secrets.ENCRYPTION_KEY}"`);
  console.log('');
  console.log('✅ ¡Secretos generados exitosamente!');
}

if (import.meta.main || process.argv[1].includes('generateSecrets')) {
  main();
}
