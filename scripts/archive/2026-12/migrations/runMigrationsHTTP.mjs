/**
 * runMigrationsHTTP.mjs
 * Ejecuta todas las migraciones SQL en orden cronológico
 * usando la DATABASE_URL de Supabase con el paquete 'pg'.
 * Uso: node scripts/migrations/runMigrationsHTTP.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../');

// ─── Leer .env manualmente ───────────────────────────────────────────────────
function readEnv() {
  const envPath = path.join(ROOT, '.env');
  const raw = fs.readFileSync(envPath, 'utf8');
  const env = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = trimmed.slice(eqIdx + 1).trim().replace(/^"(.*)"$/, '$1');
    env[key] = value;
  }
  return env;
}

const ENV = readEnv();

// DATABASE_URL puede estar en múltiples líneas en el archivo — lo recomponemos
const rawDB = ENV.DATABASE_URL || '';
const DATABASE_URL = rawDB.replace(/\s+/g, '');

if (!DATABASE_URL) {
  console.error('❌ DATABASE_URL no encontrada en .env');
  process.exit(1);
}

console.log(`🔗 Conectando a: ${DATABASE_URL.replace(/:([^:@]+)@/, ':****@')}`);

// ─── Importar pg dinámicamente ────────────────────────────────────────────────
const { default: pg } = await import('pg');
const { Client } = pg;

// Deshabilitar validación SSL para el certificado self-signed de Supabase
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const client = new Client({
  connectionString: DATABASE_URL,
  ssl: false,
});

await client.connect();
console.log('✅ Conexión establecida\n');

// ─── Crear tabla de tracking de migraciones ───────────────────────────────────
await client.query(`
  CREATE TABLE IF NOT EXISTS _migration_tracker (
    id SERIAL PRIMARY KEY,
    filename TEXT UNIQUE NOT NULL,
    applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    success BOOLEAN DEFAULT TRUE,
    error_message TEXT
  );
`);

// ─── Listar migraciones en orden ─────────────────────────────────────────────
const migrationsDir = path.join(ROOT, 'supabase/migrations');
const allFiles = fs.readdirSync(migrationsDir)
  .filter(f => f.endsWith('.sql'))
  .sort(); // orden lexicográfico = orden cronológico por naming convention

// Migraciones ya aplicadas
const { rows: applied } = await client.query(
  'SELECT filename FROM _migration_tracker WHERE success = TRUE'
);
const appliedSet = new Set(applied.map(r => r.filename));

console.log(`📁 Total migraciones: ${allFiles.length}`);
console.log(`✅ Ya aplicadas: ${appliedSet.size}`);
console.log(`🔄 Pendientes: ${allFiles.length - appliedSet.size}\n`);

// ─── Ejecutar cada migración pendiente ───────────────────────────────────────
let successCount = 0;
let errorCount = 0;
const errors = [];

for (const filename of allFiles) {
  if (appliedSet.has(filename)) {
    console.log(`⏭️  SKIP  ${filename}`);
    continue;
  }

  const filePath = path.join(migrationsDir, filename);
  const sql = fs.readFileSync(filePath, 'utf8');

  process.stdout.write(`🚀 APPLYING ${filename} ... `);

  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query(
      'INSERT INTO _migration_tracker (filename, success) VALUES ($1, TRUE) ON CONFLICT (filename) DO UPDATE SET success = TRUE, applied_at = NOW()',
      [filename]
    );
    await client.query('COMMIT');
    console.log('✅ OK');
    successCount++;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    
    const msg = err.message || String(err);
    console.log(`❌ ERROR\n   ${msg}\n`);
    
    // Registrar el error pero continuar con las siguientes
    await client.query(
      'INSERT INTO _migration_tracker (filename, success, error_message) VALUES ($1, FALSE, $2) ON CONFLICT (filename) DO UPDATE SET success = FALSE, error_message = $2, applied_at = NOW()',
      [filename, msg]
    ).catch(() => {});
    
    errors.push({ filename, error: msg });
    errorCount++;
  }
}

await client.end();

// ─── Resumen final ────────────────────────────────────────────────────────────
console.log('\n' + '═'.repeat(60));
console.log('📊 RESUMEN DE MIGRACIONES');
console.log('═'.repeat(60));
console.log(`✅ Exitosas: ${successCount}`);
console.log(`❌ Errores:  ${errorCount}`);

if (errors.length > 0) {
  console.log('\n🔴 ERRORES DETALLADOS:');
  for (const { filename, error } of errors) {
    console.log(`\n  📄 ${filename}`);
    console.log(`     ${error}`);
  }
  process.exit(1);
} else {
  console.log('\n🎉 Todas las migraciones aplicadas exitosamente.');
  process.exit(0);
}
