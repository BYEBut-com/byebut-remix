#!/usr/bin/env node
/**
 * audit-vercel-critical.mjs — Auditoría de variables CRÍTICAS para Vercel
 *
 * Filtra las variables declaradas en schema para vercel-landing según:
 * 1. Solo consumers relevantes al frontend Next.js
 * 2. Variables públicas (NEXT_PUBLIC_*) usadas en browser
 * 3. Variables de backend que usa el API routes server-side
 */

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const IS_WIN = process.platform === 'win32';

function runVercel(args) {
  if (IS_WIN) {
    return execFileSync(
      process.env.ComSpec || 'cmd.exe',
      ['/d', '/s', '/c', 'vercel', ...args],
      { cwd: root, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
    );
  }
  return execFileSync('vercel', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

// Leer schema
const schema = JSON.parse(readFileSync(join(root, 'envs/envs.json'), 'utf8'));
const vercelTarget = schema.targets.find((t) => t.name === 'vercel-landing');

// Consumers relevantes para frontend Next.js
const RELEVANT_CONSUMERS = new Set([
  'landing-next',
  'landing-next-api-routes',
  'server', // API routes usan server-side
]);

// Variables declaradas para vercel-landing con consumers relevantes
const criticalVars = new Map();
for (const v of schema.vars) {
  if (!(v.targets || []).includes('vercel-landing')) continue;

  // Skip si no tiene consumers relevantes
  const consumers = v.consumers || [];
  const hasRelevantConsumer = consumers.some((c) => RELEVANT_CONSUMERS.has(c));

  // Si es NEXT_PUBLIC_* (publica al browser), siempre es relevante
  const isPublic = v.key.startsWith('NEXT_PUBLIC_') || v.key.startsWith('VITE_');

  // Variables críticas específicas aunque no estén en consumers
  const criticalKeys = new Set([
    'BACKEND_URL',
    'DATABASE_URL',
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'ADMIN_EMAILS',
    'ALLOWED_ORIGINS',
    'REDIS_URL',
  ]);
  const isCriticalKey = criticalKeys.has(v.key);

  if (hasRelevantConsumer || isPublic || isCriticalKey) {
    criticalVars.set(v.key, v);
  }
}

// Leer canonical file
const canonicalPath = join(root, vercelTarget.canonical_file);
const canonicalText = readFileSync(canonicalPath, 'utf8');
const canonicalValues = new Map();
for (const line of canonicalText.split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (!m) continue;
  let v = m[2];
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  canonicalValues.set(m[1], v);
}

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
  console.error('❌ No se pudo listar variables de Vercel:', e.message);
  process.exit(1);
}

console.log('=== AUDITORÍA DE VARIABLES CRÍTICAS VERCEL ===\n');
console.log(`Variables críticas en schema (consumers relevantes): ${criticalVars.size}`);
console.log(`Variables en canonical file (.env.vercel): ${canonicalValues.size}`);
console.log(`Variables actuales en Vercel (production): ${vercelVars.size}\n`);

// 1. Variables críticas en Vercel pero NO en schema (huérfanas críticas)
const orphanCritical = [...vercelVars].filter((k) => !criticalVars.has(k));
const platformInjected = orphanCritical.filter((k) =>
  k.startsWith('AWS_') || k.startsWith('CLOUDFLARE_') || k.startsWith('BUILD_') || k === 'name'
);
const realOrphans = orphanCritical.filter((k) => !platformInjected.includes(k));

if (realOrphans.length > 0) {
  console.log('⚠️  VARIABLES HUÉRFANAS CRÍTICAS (en Vercel pero NO deberían estar):');
  for (const k of realOrphans) {
    console.log(`   ❌ ${k}`);
  }
  console.log('');
} else {
  console.log('✅ No hay variables huérfanas críticas\n');
}

if (platformInjected.length > 0) {
  console.log('📦 Variables inyectadas por plataforma (mantener):');
  for (const k of platformInjected) {
    console.log(`   ${k}`);
  }
  console.log('');
}

// 2. Variables críticas faltantes en Vercel
const missingCritical = [...criticalVars.keys()].filter((k) => !vercelVars.has(k));
if (missingCritical.length > 0) {
  console.log('❌ VARIABLES CRÍTICAS FALTANTES (deberían estar en Vercel):');
  console.log('');

  // Agrupar por categoría
  const publicMissing = missingCritical.filter((k) => k.startsWith('NEXT_PUBLIC_'));
  const secretMissing = missingCritical.filter((k) =>
    k.includes('SECRET') || k.includes('KEY') || k.includes('TOKEN') || k.includes('PASSWORD')
  );
  const configMissing = missingCritical.filter((k) =>
    !publicMissing.includes(k) && !secretMissing.includes(k)
  );

  if (publicMissing.length > 0) {
    console.log('   🔓 Públicas (NEXT_PUBLIC_*):');
    for (const k of publicMissing) {
      const inCanonical = canonicalValues.has(k) ? '✓ en .env.vercel' : '✗ NO en .env.vercel';
      console.log(`      ${k} (${inCanonical})`);
    }
    console.log('');
  }

  if (secretMissing.length > 0) {
    console.log('   🔒 Secretos (requieren valor):');
    for (const k of secretMissing) {
      const inCanonical = canonicalValues.has(k) ? '✓ en .env.vercel' : '✗ NO en .env.vercel';
      const required = criticalVars.get(k)?.required?.includes('vercel-landing') ? ' [REQUIRED]' : '';
      console.log(`      ${k}${required} (${inCanonical})`);
    }
    console.log('');
  }

  if (configMissing.length > 0) {
    console.log('   ⚙️  Configuración:');
    for (const k of configMissing) {
      const inCanonical = canonicalValues.has(k) ? '✓ en .env.vercel' : '✗ NO en .env.vercel';
      const v = criticalVars.get(k);
      const hint = v?.values_hint?.default ? ` (default: ${v.values_hint.default})` : '';
      console.log(`      ${k}${hint} (${inCanonical})`);
    }
    console.log('');
  }
} else {
  console.log('✅ Todas las variables críticas están en Vercel\n');
}

// 3. Variables en canonical pero faltan en Vercel
const outOfSync = [...canonicalValues.keys()].filter((k) => !vercelVars.has(k));
if (outOfSync.length > 0) {
  console.log('⚠️  VARIABLES EN .ENV.VERCEL PERO NO EN VERCEL (out of sync):');
  for (const k of outOfSync) {
    console.log(`   ${k}`);
  }
  console.log('');
}

// 4. Variables actuales en Vercel vs críticas necesarias
const unnecessaryVercel = [...vercelVars].filter((k) =>
  !criticalVars.has(k) && !platformInjected.includes(k)
);

if (unnecessaryVercel.length > 0) {
  console.log('🧹 VARIABLES NO NECESARIAS EN VERCEL (podrían eliminarse):');
  for (const k of unnecessaryVercel) {
    console.log(`   ${k}`);
  }
  console.log('');
}

// Resumen
console.log('=== RESUMEN ===');
console.log(`Variables críticas en schema: ${criticalVars.size}`);
console.log(`Variables críticas faltantes: ${missingCritical.length}`);
console.log(`Variables huérfanas (reales): ${realOrphans.length}`);
console.log(`Variables no necesarias: ${unnecessaryVercel.length}`);
console.log(`Variables plataforma (AWS/Cloudflare): ${platformInjected.length}`);

// Acciones recomendadas
console.log('\n=== ACCIONES RECOMENDADAS ===\n');

if (missingCritical.length > 0) {
  console.log('1. Agregar variables críticas faltantes:');
  console.log('   Primero, agregar valores faltantes a landing-next/.env.vercel');
  console.log('   Luego ejecutar: node scripts/envmesh/sync-vercel.mjs --only-missing');
  console.log('');
}

if (realOrphans.length > 0) {
  console.log('2. Eliminar variables huérfanas:');
  for (const k of realOrphans) {
    console.log(`   vercel env rm ${k} production`);
    console.log(`   vercel env rm ${k} preview`);
  }
  console.log('');
}

if (unnecessaryVercel.length > 0) {
  console.log('3. Revisar variables no necesarias (pueden ser sidecars/backend):');
  console.log('   Estas variables probablemente corresponden a Railway o local, no a Vercel.');
  console.log('   Verificar antes de eliminar.');
  console.log('');
}

if (outOfSync.length > 0) {
  console.log('4. Sincronizar .env.vercel con Vercel:');
  console.log('   node scripts/envmesh/sync-vercel.mjs');
  console.log('');
}

if (missingCritical.length === 0 && realOrphans.length === 0) {
  console.log('✅ No se requieren acciones urgentes.\n');
}
