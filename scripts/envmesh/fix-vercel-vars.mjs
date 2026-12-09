#!/usr/bin/env node
/**
 * fix-vercel-vars.mjs — Script para limpiar y sincronizar variables de Vercel
 *
 * Basado en el análisis de código real, elimina variables no usadas y reporta
 * las faltantes críticas.
 */

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const IS_WIN = process.platform === 'win32';

function runVercel(args, input) {
  if (IS_WIN) {
    return execFileSync(
      process.env.ComSpec || 'cmd.exe',
      ['/d', '/s', '/c', 'vercel', ...args],
      { cwd: root, encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] },
    );
  }
  return execFileSync('vercel', args, {
    cwd: root,
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

console.log('=== ACCIONES PARA VARIABLES VERCEL ===\n');

// Variables a eliminar (no usadas en código, no plataforma)
const TO_REMOVE = [
  'NEXT_PUBLIC_SOLANA_TREASURY_ADDRESS', // Obsoleta (usar SOLANA_TREASURY_ADDRESS)
  'SENDGRID_FROM_NAME',                  // No se usa en código
  'SUPABASE_JWKS_URL',                   // No se usa en código
  'SWARM_ENCRYPTION_KEY',                // No se usa en código
  'STRIPE_WEBHOOK_SECRET',              // Stripe no usado
  'STRIPE_SECRET_KEY',                  // Stripe no usado
  'STRIPE_PUBLISHABLE_KEY',             // Stripe no usado
  'MERCADOPAGO_CLIENT_ID',              // Nombre incorrecto (debería ser APP_ID)
  'MERCADOPAGO_CLIENT_SECRET',          // Nombre incorrecto (debería ser APP_SECRET)
  'PORT',                               // Runtime local, no Vercel
  'NODE_ENV',                           // Runtime local, no Vercel
  'SUPABASE_DB_PASSWORD',               // No debería estar en Vercel
];

// Variables Datadog - preguntar al usuario si se usan
const DD_VARS = ['DD_API_KEY', 'DD_APP_KEY', 'DD_SITE', 'DD_ENV', 'DD_SERVICE', 'DD_VERSION'];

console.log('🧹 VARIABLES A ELIMINAR DE VERCEL:');
console.log('Estas variables no se usan en el código actual.\n');
for (const v of TO_REMOVE) {
  console.log(`  vercel env rm ${v} production`);
  console.log(`  vercel env rm ${v} preview`);
}
console.log('');

console.log('📊 VARIABLES DATADOG (DD_*):');
console.log('Estas variables están en Vercel. ¿Se usan para observability en producción?');
console.log('Si NO se usan, eliminarlas también:');
for (const v of DD_VARS) {
  console.log(`  vercel env rm ${v} production`);
  console.log(`  vercel env rm ${v} preview`);
}
console.log('');

// Variables críticas que deben estar en Vercel (según el usuario)
const CRITICAL_CURRENT = [
  'ID_CLIENTE_MERCADOPAGO',
  'MERCADOPAGO_ACCESS_TOKEN',
  'REDIS_URL',
  'ADMIN_EMAILS',
  'DD_API_KEY',
  'DD_APP_KEY',
  'DD_SITE',
  'DD_ENV',
  'DD_SERVICE',
  'DD_VERSION',
];

console.log('✅ VARIABLES ACTUALES EN VERCEL (del usuario):');
for (const v of CRITICAL_CURRENT) {
  console.log(`  ${v}`);
}
console.log('');

// Variables en .env.vercel actual
const canonicalPath = join(root, 'landing-next/.env.vercel');
const canonicalText = readFileSync(canonicalPath, 'utf8');
const canonicalValues = new Map();
for (const line of canonicalText.split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (!m) continue;
  let v = m[2];
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  canonicalValues.set(m[1], v);
}

console.log('📝 VARIABLES EN .ENV.VERCEL (canonical):');
for (const [k, v] of canonicalValues) {
  const masked = k.includes('SECRET') || k.includes('KEY') || k.includes('TOKEN') ? '***' : v;
  console.log(`  ${k}=${masked}`);
}
console.log('');

// Obtener variables actuales en Vercel
let vercelVars = new Set();
try {
  const out = runVercel(['env', 'ls', 'production']);
  for (const line of out.split('\n')) {
    const parts = line.trim().split(/\s+/);
    if (parts.length > 0 && parts[0]) {
      vercelVars.add(parts[0]);
    }
  }
} catch (e) {
  console.error('❌ No se pudo listar variables de Vercel');
}

// Variables en canonical pero no en Vercel
const outOfSync = [...canonicalValues.keys()].filter((k) => !vercelVars.has(k));
if (outOfSync.length > 0) {
  console.log('⚠️  VARIABLES EN .ENV.VERCEL PERO NO EN VERCEL (out of sync):');
  console.log('Ejecutar: node scripts/envmesh/sync-vercel.mjs\n');
  for (const k of outOfSync) {
    console.log(`  ${k}`);
  }
  console.log('');
}

console.log('=== RESUMEN DE ACCIONES ===\n');
console.log('1. Eliminar variables no usadas:');
console.log('   Copiar y ejecutar los comandos `vercel env rm` listados arriba\n');
console.log('2. Sincronizar .env.vercel con Vercel:');
console.log('   node scripts/envmesh/sync-vercel.mjs\n');
console.log('3. Para Railway, usar la skill use-railway después de hacer login');
