#!/usr/bin/env node
/**
 * audit-vercel-vars.mjs — Auditoría de variables de entorno Vercel
 *
 * Compara las variables actuales en Vercel con el schema envs.json para:
 * 1. Identificar variables huérfanas (existen en Vercel pero no en schema)
 * 2. Identificar variables faltantes (en schema pero no en Vercel)
 * 3. Verificar duplicados
 * 4. Reportar estado de sync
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

// Leer schema envs.json
const schema = JSON.parse(readFileSync(join(root, 'envs/envs.json'), 'utf8'));
const vercelTarget = schema.targets.find((t) => t.name === 'vercel-landing');

// Variables declaradas para vercel-landing en el schema
const declaredVars = new Map(
  schema.vars
    .filter((v) => (v.targets || []).includes('vercel-landing'))
    .map((v) => [v.key, v])
);

// Leer canonical file (.env.vercel)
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

// Obtener variables actuales en Vercel (production)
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

// Análisis
console.log('=== AUDITORÍA DE VARIABLES VERCEL ===\n');
console.log(`Variables declaradas en schema (vercel-landing): ${declaredVars.size}`);
console.log(`Variables en canonical file (.env.vercel): ${canonicalValues.size}`);
console.log(`Variables actuales en Vercel (production): ${vercelVars.size}\n`);

// 1. Variables en Vercel pero NO en schema (huérfanas)
const orphanVercel = [...vercelVars].filter((k) => !declaredVars.has(k));
if (orphanVercel.length > 0) {
  console.log('⚠️  VARIABLES HUÉRFANAS (en Vercel pero NO en schema):');
  console.log('   Estas variables podrían ser obsoletas o inyectadas por la plataforma.\n');
  for (const k of orphanVercel) {
    const isPlatform = k.startsWith('AWS_') || k.startsWith('CLOUDFLARE_') || k.startsWith('BUILD_');
    console.log(`   ${isPlatform ? '📦' : '❌'} ${k}`);
  }
  console.log('');
} else {
  console.log('✅ No hay variables huérfanas en Vercel\n');
}

// 2. Variables en schema pero NO en Vercel (faltantes)
const missingVercel = [...declaredVars.keys()].filter((k) => !vercelVars.has(k));
if (missingVercel.length > 0) {
  console.log('❌ VARIABLES FALTANTES (en schema pero NO en Vercel):');
  console.log('   Estas variables deberían agregarse.\n');
  for (const k of missingVercel) {
    const v = declaredVars.get(k);
    const inCanonical = canonicalValues.has(k) ? '✓ en .env.vercel' : '✗ NO en .env.vercel';
    const required = v.required?.includes('vercel-landing') ? ' [REQUIRED]' : '';
    console.log(`   ${k} ${required} (${inCanonical})`);
  }
  console.log('');
} else {
  console.log('✅ Todas las variables del schema están en Vercel\n');
}

// 3. Variables en canonical pero NO en Vercel (out of sync)
const outOfSync = [...canonicalValues.keys()].filter((k) => !vercelVars.has(k));
if (outOfSync.length > 0) {
  console.log('⚠️  VARIABLES OUT OF SYNC (en .env.vercel pero NO en Vercel):');
  console.log('   Ejecutar `node scripts/envmesh/sync-vercel.mjs` para sincronizar.\n');
  for (const k of outOfSync) {
    console.log(`   ${k}`);
  }
  console.log('');
} else {
  console.log('✅ .env.vercel está sincronizado con Vercel\n');
}

// 4. Duplicados (buscando por nombre - Vercel no permite duplicados reales)
console.log('🔍 VERIFICACIÓN DE DUPLICADOS:');
console.log('   Vercel no permite duplicados por key. Si hay variaciones de casing, son variables distintas.\n');

// 5. Resumen de estado
console.log('=== RESUMEN ===');
console.log(`Huérfanas (eliminar): ${orphanVercel.length}`);
console.log(`Faltantes (agregar): ${missingVercel.length}`);
console.log(`Out of sync: ${outOfSync.length}`);

// Generar recomendaciones
if (orphanVercel.length > 0 || missingVercel.length > 0) {
  console.log('\n=== ACCIONES RECOMENDADAS ===\n');

  if (orphanVercel.length > 0) {
    const nonPlatformOrphans = orphanVercel.filter((k) =>
      !k.startsWith('AWS_') && !k.startsWith('CLOUDFLARE_') && !k.startsWith('BUILD_')
    );
    if (nonPlatformOrphans.length > 0) {
      console.log('Eliminar variables huérfanas (no plataforma):');
      for (const k of nonPlatformOrphans) {
        console.log(`  vercel env rm ${k} production`);
        console.log(`  vercel env rm ${k} preview`);
      }
      console.log('');
    }
  }

  if (missingVercel.length > 0) {
    console.log('Agregar variables faltantes:');
    console.log('  node scripts/envmesh/sync-vercel.mjs --only-missing');
    console.log('');
  }

  if (outOfSync.length > 0) {
    console.log('Sincronizar .env.vercel con Vercel:');
    console.log('  node scripts/envmesh/sync-vercel.mjs');
    console.log('');
  }
} else {
  console.log('\n✅ Todo está en orden. No se requieren acciones.\n');
}
