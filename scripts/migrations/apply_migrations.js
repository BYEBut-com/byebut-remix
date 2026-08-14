import pg from 'pg';
import fs from 'fs';
import path from 'path';

const projectRef = 'mkshoaosrtjhsxvwskxe';
const dbPassword = 'r_g8QxQ.7V4E2cD';
const hostStr = 'aws-0-sa-east-1.pooler.supabase.com:5432';

async function applyMigrations() {
  const connStr = `postgres://postgres.${projectRef}:${encodeURIComponent(dbPassword)}@${hostStr}/postgres`;
  console.log(`Conectando a PostgreSQL...`);

  const client = new pg.Client({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log(`✅ Conectado exitosamente.`);

    const migrationsDir = path.join(process.cwd(), 'supabase', 'migrations');
    const files = [
      '20260724000003_auth_trigger_profiles.sql',
      '20260724000004_fix_rls_performance_linter.sql'
    ];

    for (const file of files) {
      console.log(`\n==================================================`);
      console.log(`Ejecutando migración: ${file}...`);
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, 'utf8');

      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('COMMIT');
        console.log(`🎉 ${file} ejecutada exitosamente sin errores!`);
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`⚠️ Error en ${file}:`, err.message);
      }
    }

  } catch (error) {
    console.error(`Error fatal:`, error.message);
  } finally {
    await client.end();
  }
}

applyMigrations();
