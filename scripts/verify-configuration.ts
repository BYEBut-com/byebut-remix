// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Script de Verificación de Configuración
 *
 * Este script verifica que todas las configuraciones necesarias
 * estén correctas para que el flujo frontend-backend funcione.
 *
 * Uso: node --import tsx scripts/verify-configuration.ts
 */

import dotenv from 'dotenv';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Cargar variables de entorno
dotenv.config();

interface ConfigCheck {
  name: string;
  required: boolean;
  value: string | undefined;
  valid: boolean;
  error?: string;
}

const checks: ConfigCheck[] = [];

// ─── Funciones de Verificación ────────────────────────────────────────────────

function checkEnvVar(name: string, required = true): ConfigCheck {
  const value = process.env[name];
  const valid = required ? !!value : true;

  return {
    name,
    required,
    value: value || 'NOT_SET',
    valid,
    error: required && !value ? `Variable ${name} no está definida` : undefined,
  };
}

function checkUrl(name: string, required = true): ConfigCheck {
  const value = process.env[name];
  if (!value) {
    return {
      name,
      required,
      value: 'NOT_SET',
      valid: !required,
      error: required ? `Variable ${name} no está definida` : undefined,
    };
  }

  try {
    new URL(value);
    return { name, required, value, valid: true };
  } catch {
    return {
      name,
      required,
      value,
      valid: false,
      error: `Variable ${name} no es una URL válida: ${value}`,
    };
  }
}

function checkPort(name: string, required = true): ConfigCheck {
  const value = process.env[name];
  if (!value) {
    return {
      name,
      required,
      value: 'NOT_SET',
      valid: !required,
      error: required ? `Variable ${name} no está definida` : undefined,
    };
  }

  const port = parseInt(value, 10);
  const valid = !isNaN(port) && port > 0 && port < 65536;

  return {
    name,
    required,
    value,
    valid,
    error: !valid ? `Variable ${name} no es un puerto válido: ${value}` : undefined,
  };
}

function checkSecret(name: string, minLength = 32): ConfigCheck {
  const value = process.env[name];
  if (!value) {
    return {
      name,
      required: true,
      value: 'NOT_SET',
      valid: false,
      error: `Variable ${name} no está definida`,
    };
  }

  const valid = value.length >= minLength;

  return {
    name,
    required: true,
    value: value.substring(0, 8) + '...',
    valid,
    error: !valid ? `Variable ${name} debe tener al menos ${minLength} caracteres` : undefined,
  };
}

// ─── Verificaciones de Configuración ───────────────────────────────────────────

console.log('🔍 Verificando configuración de ByeBut Remix...\n');

// 1. Variables de Frontend
console.log('📱 Frontend (Next.js)');
checks.push(checkUrl('NEXT_PUBLIC_SUPABASE_URL'));
checks.push(checkEnvVar('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'));
checks.push(checkUrl('NEXT_PUBLIC_API_URL', false)); // Opcional, tiene fallback

// 2. Variables de Backend
console.log('\n🖥️  Backend (Express)');
checks.push(checkPort('PORT'));
checks.push(checkEnvVar('NODE_ENV'));
checks.push(checkUrl('BACKEND_URL'));
checks.push(checkUrl('FRONTEND_URL'));
checks.push(checkEnvVar('ALLOWED_ORIGINS'));

// 3. Variables de Supabase
console.log('\n🗄️  Supabase');
checks.push(checkUrl('SUPABASE_URL'));
checks.push(checkEnvVar('SUPABASE_SECRET_KEY'));
checks.push(checkEnvVar('SUPABASE_SERVICE_ROLE_KEY'));
checks.push(checkEnvVar('SUPABASE_ANON_KEY'));

// 4. Variables de Database
console.log('\n💾 Database');
checks.push(checkEnvVar('DATABASE_URL'));

// 5. Variables de Redis
console.log('\n⚡ Redis');
checks.push(checkEnvVar('REDIS_URL', false)); // Opcional, sistema puede funcionar sin Redis

// 6. Variables de Seguridad
console.log('\n🔒 Seguridad');
checks.push(checkSecret('JWT_SECRET', 64));
checks.push(checkSecret('SESSION_SECRET', 32));
checks.push(checkSecret('ENCRYPTION_KEY', 64));

// 7. Variables de Rust Sidecar
console.log('\n🦀 Rust Sidecar');
checks.push(checkUrl('RUST_SIDECAR_URL'));

// 8. Variables de Mercado Pago
console.log('\n💳 Mercado Pago');
checks.push(checkEnvVar('MERCADOPAGO_PUBLIC_KEY', false));
checks.push(checkEnvVar('MERCADOPAGO_ACCESS_TOKEN', false));
checks.push(checkEnvVar('FORCE_SIMULATION_MODE', false));

// ─── Verificaciones de Consistencia ───────────────────────────────────────────

console.log('\n🔗 Verificaciones de Consistencia');

// Verificar que FRONTEND_URL está en ALLOWED_ORIGINS
const frontendUrl = process.env.FRONTEND_URL;
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',').map((o) => o.trim()) || [];

if (frontendUrl && allowedOrigins.length > 0) {
  const frontendInAllowed = allowedOrigins.includes(frontendUrl);
  checks.push({
    name: 'CORS: FRONTEND_URL in ALLOWED_ORIGINS',
    required: true,
    value: `${frontendUrl} in [${allowedOrigins.join(', ')}]`,
    valid: frontendInAllowed,
    error: !frontendInAllowed
      ? `FRONTEND_URL (${frontendUrl}) no está en ALLOWED_ORIGINS`
      : undefined,
  });
}

// Verificar que BACKEND_URL y NEXT_PUBLIC_API_URL coinciden en desarrollo
if (process.env.NODE_ENV === 'development') {
  const backendUrl = process.env.BACKEND_URL;
  const frontendApiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

  if (backendUrl && frontendApiUrl) {
    const urlsMatch = backendUrl === frontendApiUrl;
    checks.push({
      name: 'Dev: BACKEND_URL == NEXT_PUBLIC_API_URL',
      required: true,
      value: `${backendUrl} vs ${frontendApiUrl}`,
      valid: urlsMatch,
      error: !urlsMatch
        ? `BACKEND_URL y NEXT_PUBLIC_API_URL no coinciden en desarrollo`
        : undefined,
    });
  }
}

// Verificar puertos no colisionan
const backendPort = process.env.PORT ? parseInt(process.env.PORT, 10) : 3102;
const frontendPort = 3100; // Next.js default
const rustPort = 8080; // Rust sidecar default
const wsPort = 8082; // WebSocket default

const ports = [backendPort, frontendPort, rustPort, wsPort];
const uniquePorts = new Set(ports);
const portsOk = ports.length === uniquePorts.size;

checks.push({
  name: 'Ports: No collision',
  required: true,
  value: `Backend:${backendPort}, Frontend:${frontendPort}, Rust:${rustPort}, WS:${wsPort}`,
  valid: portsOk,
  error: !portsOk ? 'Hay colisión de puertos' : undefined,
});

// ─── Resultados ───────────────────────────────────────────────────────────────

console.log('\n' + '='.repeat(80));
console.log('📊 RESULTADOS');
console.log('='.repeat(80) + '\n');

const passed = checks.filter((c) => c.valid).length;
const failed = checks.filter((c) => !c.valid).length;
const total = checks.length;

console.log(`Total: ${total} | ✅ Pasaron: ${passed} | ❌ Fallaron: ${failed}\n`);

if (failed > 0) {
  console.log('❌ ERRORES ENCONTRADOS:\n');
  checks
    .filter((c) => !c.valid)
    .forEach((check) => {
      console.log(`  ❌ ${check.name}`);
      console.log(`     Valor: ${check.value}`);
      console.log(`     Error: ${check.error}\n`);
    });
} else {
  console.log('✅ Todas las verificaciones pasaron exitosamente!\n');
}

// ─── Recomendaciones ───────────────────────────────────────────────────────────

console.log('📋 RECOMENDACIONES:\n');

if (!process.env.NEXT_PUBLIC_API_URL) {
  console.log(
    '  ⚠️  NEXT_PUBLIC_API_URL no está definida. El frontend usará http://localhost:3102 por defecto.'
  );
  console.log(
    '      Recomendación: Agrega NEXT_PUBLIC_API_URL=http://localhost:3102 a .env.local\n'
  );
}

if (!process.env.ALLOWED_ORIGINS) {
  console.log('  ⚠️  ALLOWED_ORIGINS no está definida. El backend usará FRONTEND_URL por defecto.');
  console.log('      Recomendación: Agrega ALLOWED_ORIGINS=http://localhost:3100 a .env\n');
}

if (
  process.env.NODE_ENV === 'production' &&
  !process.env.ALLOWED_ORIGINS?.includes('https://byebut.com')
) {
  console.log('  ⚠️  En producción, ALLOWED_ORIGINS debería incluir https://byebut.com');
  console.log(
    '      Recomendación: Agrega https://byebut.com,https://www.byebut.com a ALLOWED_ORIGINS\n'
  );
}

// ─── Exit Code ───────────────────────────────────────────────────────────────

process.exit(failed > 0 ? 1 : 0);
