#!/usr/bin/env node
/**
 * audit-railway-vars.mjs — Auditoría de variables de entorno Railway
 *
 * Requiere: railway login (executado previamente)
 */

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const IS_WIN = process.platform === 'win32';

function runRailway(args) {
  if (IS_WIN) {
    return execFileSync(
      process.env.ComSpec || 'cmd.exe',
      ['/d', '/s', '/c', 'railway', ...args],
      { cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
    );
  }
  return execFileSync('railway', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

console.log('=== AUDITORÍA DE VARIABLES RAILWAY ===\n');

// Verificar login
try {
  runRailway(['status']);
} catch (e) {
  console.error('❌ No estás logueado en Railway. Ejecuta: railway login');
  process.exit(1);
}

// Leer schema
const schema = JSON.parse(readFileSync(join(root, 'envs/envs.json'), 'utf8'));
const railwayBackendTarget = schema.targets.find((t) => t.name === 'railway-backend');

// Variables declaradas para railway-backend
const declaredVars = new Map(
  schema.vars
    .filter((v) => (v.targets || []).includes('railway-backend'))
    .map((v) => [v.key, v])
);

// Leer canonical file si existe
const canonicalPath = join(root, railwayBackendTarget.canonical_file);
let canonicalValues = new Map();
if (require('node:fs').existsSync(canonicalPath)) {
  const canonicalText = readFileSync(canonicalPath, 'utf8');
  for (const line of canonicalText.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    canonicalValues.set(m[1], v);
  }
}

// Obtener servicios Railway
try {
  const servicesOut = runRailway(['services']);
  console.log('📂 Servicios Railway:');
  console.log(servicesOut);
  console.log('');
} catch (e) {
  console.error('❌ No se pudo listar servicios Railway');
}

// Obtener variables del servicio backend (asumiendo que es el primero o por nombre)
// Nota: Railway CLI no tiene un comando directo para listar env vars como Vercel
// Necesitamos usar railway variables o railway env

try {
  const envOut = runRailway(['variables']);
  console.log('📝 Variables actuales en Railway:');
  console.log(envOut);
  console.log('');
} catch (e) {
  console.error('❌ No se pudo listar variables Railway (necesitas estar en el contexto del proyecto)');
  console.log('   Ejecuta: railway link para conectar al proyecto correcto');
  process.exit(1);
}

console.log(`Variables declaradas en schema (railway-backend): ${declaredVars.size}`);
console.log(`Variables en canonical file (.env.railway.production): ${canonicalValues.size}\n`);

// Análisis similar a Vercel
console.log('=== ANÁLISIS ===\n');
console.log('⚠️  Nota: Railway CLI no tiene un comando simple como Vercel para listar/eliminar vars.');
console.log('   Se recomienda usar el dashboard de Railway para gestionar variables:');
console.log('   https://railway.com/project/<project-id>/settings/variables\n');

// Variables críticas para Railway backend (Express server)
const CRITICAL_RAILWAY_VARS = [
  'DATABASE_URL',
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'REDIS_URL',
  'MERCADOPAGO_ACCESS_TOKEN',
  'MERCADOPAGO_PUBLIC_KEY',
  'MERCADOPAGO_WEBHOOK_SECRET',
  'MERCADOPAGO_WEBHOOK_URL',
  'ADMIN_EMAILS',
  'ALLOWED_ORIGINS',
  'JWT_SECRET',
  'MFA_CHALLENGE_SECRET',
  'ENCRYPTION_KEY',
  'SWARM_ENCRYPTION_KEY',
  'SIDECAR_API_KEY',
  'PORT',
  'NODE_ENV',
];

console.log('🔑 VARIABLES CRÍTICAS PARA RAILWAY BACKEND:');
for (const v of CRITICAL_RAILWAY_VARS) {
  const inCanonical = canonicalValues.has(v) ? '✓ en .env.railway.production' : '✗ NO en .env.railway.production';
  const inSchema = declaredVars.has(v) ? '✓ en schema' : '✗ NO en schema';
  console.log(`  ${v} (${inCanonical}, ${inSchema})`);
}
console.log('');

console.log('=== ACCIONES RECOMENDADAS ===\n');
console.log('1. Verificar variables críticas en el dashboard Railway');
console.log('2. Usar scripts/envmesh/sync-railway.mjs (si existe) para sincronizar');
console.log('3. Redis y Postgres en Railway consumen cuota - monitorear uso');
