#!/usr/bin/env node
/**
 * audit-used-vars.mjs — Verifica qué variables de entorno se usan realmente en el código
 *
 * Busca process.env / NEXT_PUBLIC_* en landing-next y server para identificar
 * las variables realmente necesarias (no las declaradas en schema).
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// Recursively search for files in a directory
function* walkDir(dir, maxDepth = 10, currentDepth = 0) {
  if (currentDepth > maxDepth) return;
  try {
    const files = readdirSync(dir);
    for (const file of files) {
      const filePath = join(dir, file);
      const stat = statSync(filePath);
      if (stat.isDirectory()) {
        // Skip node_modules, .next, .git, dist, build
        if (!['node_modules', '.next', '.git', 'dist', 'build', 'target', '.vercel'].includes(file)) {
          yield* walkDir(filePath, maxDepth, currentDepth + 1);
        }
      } else if (stat.isFile()) {
        // Only process source files
        if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file)) {
          yield filePath;
        }
      }
    }
  } catch (e) {
    // Skip directories we can't read
  }
}

// Extract env var usage from file content
function extractEnvVars(content) {
  const vars = new Set();

  // Match process.env.VAR_NAME
  const processEnvMatches = content.matchAll(/process\.env\.([A-Z_][A-Z0-9_]*)/g);
  for (const match of processEnvMatches) {
    vars.add(match[1]);
  }

  // Match NEXT_PUBLIC_ in string literals (for client-side)
  const nextPublicMatches = content.matchAll(/NEXT_PUBLIC_[A-Z_][A-Z0-9_]*/g);
  for (const match of nextPublicMatches) {
    vars.add(match[0]);
  }

  // Match import.meta.env (Vite style - not used in Next.js but check anyway)
  const importMetaMatches = content.matchAll(/import\.meta\.env\.([A-Z_][A-Z0-9_]*)/g);
  for (const match of importMetaMatches) {
    vars.add(match[1]);
  }

  return vars;
}

// Scan landing-next and server
const usedVars = new Set();
const usedByFile = new Map();

console.log('Escaneando código para encontrar uso de variables de entorno...\n');

// Scan landing-next
console.log('📂 landing-next/');
let landingFiles = 0;
for (const filePath of walkDir(join(root, 'landing-next/src'))) {
  try {
    const content = readFileSync(filePath, 'utf8');
    const vars = extractEnvVars(content);
    if (vars.size > 0) {
      landingFiles++;
      for (const v of vars) {
        usedVars.add(v);
        if (!usedByFile.has(v)) usedByFile.set(v, []);
        usedByFile.get(v).push(filePath.replace(root + '/', ''));
      }
    }
  } catch (e) {
    // Skip files we can't read
  }
}
console.log(`   ${landingFiles} archivos con uso de env vars\n`);

// Scan server (for API routes that might use env)
console.log('📂 server/');
let serverFiles = 0;
for (const filePath of walkDir(join(root, 'server'))) {
  try {
    const content = readFileSync(filePath, 'utf8');
    const vars = extractEnvVars(content);
    if (vars.size > 0) {
      serverFiles++;
      for (const v of vars) {
        usedVars.add(v);
        if (!usedByFile.has(v)) usedByFile.set(v, []);
        usedByFile.get(v).push(filePath.replace(root + '/', ''));
      }
    }
  } catch (e) {
    // Skip files we can't read
  }
}
console.log(`   ${serverFiles} archivos con uso de env vars\n`);

console.log(`=== VARIABLES USADAS EN CÓDIGO: ${usedVars.size} ===\n`);

// Group by category
const publicVars = [...usedVars].filter((v) => v.startsWith('NEXT_PUBLIC_')).sort();
const serverVars = [...usedVars].filter((v) => !v.startsWith('NEXT_PUBLIC_')).sort();

if (publicVars.length > 0) {
  console.log('🔓 Públicas (NEXT_PUBLIC_* - usadas en browser):');
  for (const v of publicVars) {
    const files = usedByFile.get(v) || [];
    console.log(`   ${v} (${files.length} archivos)`);
  }
  console.log('');
}

if (serverVars.length > 0) {
  console.log('⚙️  Server-side (process.env.*):');
  for (const v of serverVars) {
    const files = usedByFile.get(v) || [];
    console.log(`   ${v} (${files.length} archivos)`);
  }
  console.log('');
}

// Compare with Vercel current vars
import { execFileSync } from 'node:child_process';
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

console.log('=== COMPARACIÓN CON VERCEL ===\n');

// Used but not in Vercel
const usedNotInVercel = [...usedVars].filter((v) => !vercelVars.has(v));
if (usedNotInVercel.length > 0) {
  console.log('❌ Variables usadas en código pero NO en Vercel (CRÍTICO):');
  for (const v of usedNotInVercel) {
    console.log(`   ${v}`);
  }
  console.log('');
} else {
  console.log('✅ Todas las variables usadas en código están en Vercel\n');
}

// In Vercel but not used in code
const vercelNotUsed = [...vercelVars].filter((v) => !usedVars.has(v));
if (vercelNotUsed.length > 0) {
  console.log('⚠️  Variables en Vercel pero NO usadas en código (podrían eliminarse):');
  const platformVars = vercelNotUsed.filter((v) =>
    v.startsWith('AWS_') || v.startsWith('CLOUDFLARE_') || v.startsWith('BUILD_') || v === 'name'
  );
  const realUnused = vercelNotUsed.filter((v) => !platformVars.includes(v));

  if (realUnused.length > 0) {
    for (const v of realUnused) {
      console.log(`   ${v}`);
    }
    console.log('');
  }

  if (platformVars.length > 0) {
    console.log('📦 Variables de plataforma (mantener):');
    for (const v of platformVars) {
      console.log(`   ${v}`);
    }
    console.log('');
  }
} else {
  console.log('✅ No hay variables no usadas en Vercel\n');
}
