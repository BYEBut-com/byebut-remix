#!/usr/bin/env node
/**
 * pushSupabaseMigration — aplica migraciones puntuales a Supabase REMOTO.
 *
 * `supabase db push` aplica TODAS las migraciones pendientes en
 * supabase/migrations/. Este wrapper permite asignar migraciones
 * específicas: retiene temporalmente el resto de las pendientes en
 * `_pending_hold/`, ejecuta el push (solo las asignadas) y restaura todo
 * en un `finally` — el CLI registra la versión en
 * supabase_migrations.schema_migrations, así que no se re-aplican.
 *
 * Uso:
 *   node scripts/migrations/pushSupabaseMigration.mjs 20261123000005_avatar_memories.sql
 *   node scripts/migrations/pushSupabaseMigration.mjs 20261123000005          (prefijo de versión)
 *   node scripts/migrations/pushSupabaseMigration.mjs --all                   (todas las pendientes)
 *   node scripts/migrations/pushSupabaseMigration.mjs --dry-run <file>        (simula)
 *
 * Requiere: Supabase CLI linkeado al proyecto (supabase link) y
 * `supabase db push` funcional. No usa passwords: el CLI maneja creds.
 */

import { execSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmdirSync,
} from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations');
const HOLD_DIR = join(MIGRATIONS_DIR, '_pending_hold');
const MIGRATION_RE = /^\d{14}_.+\.sql$/;

// En Windows el CLI es un shim .cmd — execFileSync no lo resuelve sin shell.
const SUPABASE_CMD = process.platform === 'win32' ? 'supabase.cmd' : 'supabase';

function runSupabase(args) {
  // shell:true porque en Windows supabase es un shim .cmd.
  return execSync(`${SUPABASE_CMD} ${args.join(' ')}`, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 600_000,
    shell: true,
  });
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const all = args.includes('--all');
const targets = args.filter((a) => !a.startsWith('--'));

function fail(msg) {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

function pendingMigrations() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => MIGRATION_RE.test(f))
    .sort();
}

function remoteApplied() {
  try {
    const out = runSupabase(['migration', 'list']);
    const json = JSON.parse(out.slice(out.indexOf('{')));
    return new Set(
      (json.migrations ?? [])
        .filter((m) => m.remote)
        .map((m) => m.local ?? m.remote)
    );
  } catch (e) {
    console.warn('⚠️  No se pudo listar migraciones remotas:', e.message);
    return new Set();
  }
}

// Estado remoto una sola vez: las migraciones YA aplicadas en remoto NO se
// pueden retener — `db push` valida el historial completo y falla con
// LegacyDbPushMissingLocalError si falta un archivo ya registrado.
const applied = remoteApplied();

// Resolver targets a nombres de archivo.
let files;
if (all) {
  files = pendingMigrations();
} else if (targets.length === 0) {
  fail('Falta el nombre del archivo de migración (o --all).');
} else {
  files = [];
  for (const t of targets) {
    const match = pendingMigrations().filter(
      (f) => f === t || f.startsWith(t.replace(/\.sql$/, ''))
    );
    if (match.length === 0) fail(`No existe migración que matchee: ${t}`);
    if (match.length > 1) fail(`Match ambiguo para ${t}: ${match.join(', ')}`);
    const f = match[0];
    const version = f.split('_')[0];
    if (applied.has(version)) {
      console.log(`⏭️  ${f} ya está aplicada en remoto — se omite.`);
      continue;
    }
    files.push(f);
  }
}

if (files.length === 0) {
  console.log('Nada por aplicar.');
  process.exit(0);
}

console.log(`📋 Migraciones asignadas: ${files.join(', ')}`);
if (dryRun) {
  console.log('🔍 dry-run: no se ejecuta push.');
  process.exit(0);
}

// Retener solo las PENDIENTES que NO son target. Las ya aplicadas en
// remoto quedan en su lugar para que el historial valide.
const hold = pendingMigrations().filter(
  (f) => !files.includes(f) && !applied.has(f.split('_')[0])
);
const held = [];
try {
  if (hold.length > 0) {
    mkdirSync(HOLD_DIR, { recursive: true });
    for (const f of hold) {
      renameSync(join(MIGRATIONS_DIR, f), join(HOLD_DIR, f));
      held.push(f);
    }
    console.log(`📦 ${held.length} migraciones ajenas retenidas temporalmente.`);
  }

  console.log('🚀 supabase db push…');
  execSync(`${SUPABASE_CMD} db push`, {
    cwd: ROOT,
    stdio: 'inherit',
    timeout: 600_000,
    shell: true,
  });
  console.log('✅ Push completado.');
} finally {
  // Restaurar siempre, pase lo que pase.
  for (const f of held) {
    try {
      renameSync(join(HOLD_DIR, f), join(MIGRATIONS_DIR, f));
    } catch (e) {
      console.error(`⚠️  No se pudo restaurar ${f}:`, e.message);
    }
  }
  try {
    rmdirSync(HOLD_DIR);
  } catch {
    /* dir no vacío o inexistente */
  }
  if (existsSync(HOLD_DIR)) {
    console.error('⚠️  Quedaron archivos en _pending_hold — revisar manualmente.');
  } else {
    console.log('♻️  Migraciones ajenas restauradas.');
  }
}
