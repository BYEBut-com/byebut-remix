#!/usr/bin/env node
/**
 * db:migrate — migraciones Supabase con auditoría previa.
 *
 * Flujo:
 *   1. `supabase migration list` → detecta drift local vs remoto
 *   2. Si no hay pendientes → exit 0 (no-op)
 *   3. Si hay pendientes → `supabase db push` (aplica en orden de timestamp)
 *   4. Si el remoto tiene migraciones que el local no conoce
 *      (MissingRemoteError) → falla con instrucción explícita, nunca
 *      aplica --include-all automáticamente (riesgo de insertar historia
 *      fuera de orden).
 *
 * Uso:
 *   npm run db:migrate          # audita + aplica pendientes
 *   npm run db:migrate -- --dry # solo audita, no aplica
 *   npm run db:migrate -- --repair <version>  # marca versión como aplicada
 */
import { execSync } from 'node:child_process';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry');
const repairIdx = args.indexOf('--repair');
const repairVersion = repairIdx >= 0 ? args[repairIdx + 1] : null;

function run(cmd) {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    return (e.stdout || '') + (e.stderr || '');
  }
}

if (repairVersion) {
  console.log(`→ repair ${repairVersion} (marca como aplicada en remoto)`);
  console.log(run(`npx supabase migration repair --status applied ${repairVersion}`));
  process.exit(0);
}

console.log('→ auditando migraciones (local vs remoto)...');
const listOut = run('npx supabase migration list');

const jsonMatch = listOut.match(/\{"migrations".*\}/s);
if (!jsonMatch) {
  console.error('No se pudo parsear `supabase migration list`. Salida:');
  console.error(listOut.slice(-2000));
  process.exit(1);
}

const { migrations } = JSON.parse(jsonMatch[0]);
const pending = migrations.filter((m) => m.local && !m.remote);

if (pending.length === 0) {
  console.log('✓ Base de datos remota sincronizada — nada que aplicar.');
  process.exit(0);
}

console.log(`⚠ ${pending.length} migración(es) pendiente(s):`);
pending.forEach((m) => console.log(`   - ${m.local} (${m.time})`));

if (dryRun) {
  console.log('\n(dry-run) No se aplicó nada. Corré `npm run db:migrate` para aplicar.');
  process.exit(0);
}

console.log('\n→ aplicando con `supabase db push`...');
const pushOut = run('npx supabase db push');
console.log(pushOut);

if (/MissingRemoteError|include-all/i.test(pushOut)) {
  console.error('\n✗ El remoto tiene migraciones que el local no conoce.');
  console.error('  Revisión manual requerida — NO uses --include-all a ciegas.');
  console.error('  Si verificaste que el contenido ya está en remoto:');
  console.error('  npm run db:migrate -- --repair <version>');
  process.exit(1);
}

if (/error/i.test(pushOut) && !/up to date|applied/i.test(pushOut)) {
  console.error('\n✗ db push reportó errores — revisar salida arriba.');
  process.exit(1);
}

console.log('✓ Migraciones aplicadas.');
