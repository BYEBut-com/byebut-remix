// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Ejecutar Migraciones de Seguridad Directamente
 */

import pg from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const { Client } = pg;

const DB_HOST = process.env.DB_HOST || 'aws-0-sa-east-1.pooler.supabase.com';
const DB_PORT = parseInt(process.env.DB_PORT || '5432');
const DB_NAME = process.env.DB_NAME || 'postgres';
const DB_USER = process.env.DB_USER || 'postgres.bcnlkieshcjseyyqnrwx';
const DB_PASSWORD = process.env.DB_PASSWORD || process.env.SUPABASE_DB_PASSWORD;

if (!DB_PASSWORD) {
  console.error('❌ Error: DB_PASSWORD o SUPABASE_DB_PASSWORD no está configurado en .env');
  process.exit(1);
}

const DATABASE_URL = `postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}?sslmode=no-verify`;

async function executeMigration(sqlFile: string, migrationName: string) {
  console.log(`\n🔄 Ejecutando migración: ${migrationName}`);
  console.log('='.repeat(60));

  const client = new Client({ connectionString: DATABASE_URL });

  try {
    await client.connect();
    console.log('✅ Conectado a PostgreSQL');

    const sqlPath = path.join(process.cwd(), sqlFile);
    const sql = fs.readFileSync(sqlPath, 'utf-8');

    console.log(`📄 Leyendo archivo: ${sqlFile}`);

    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('COMMIT');
      console.log('✅ Migración ejecutada exitosamente');
    } catch (error: any) {
      await client.query('ROLLBACK');

      if (error.message.includes('already exists') || error.message.includes('duplicate')) {
        console.log('⚠️  Algunas tablas ya existen (aceptable)');
      } else {
        throw error;
      }
    }

    console.log('='.repeat(60));
  } catch (error: any) {
    console.error(`❌ Error ejecutando migración ${migrationName}:`, error.message);
    throw error;
  } finally {
    await client.end();
    console.log('🔌 Conexión cerrada');
  }
}

async function main() {
  console.log('🚀 Iniciando ejecución de migraciones de seguridad');
  console.log('='.repeat(60));

  try {
    await executeMigration(
      'supabase/_archive/legacy_root_migrations/create_dpa_providers.sql',
      'DPA Providers (GDPR Art. 28)'
    );
    await executeMigration(
      'supabase/_archive/legacy_root_migrations/create_malware_scan_logs.sql',
      'Malware Scan Logs'
    );

    console.log('\n' + '='.repeat(60));
    console.log('🎉 MIGRACIONES DE SEGURIDAD EJECUTADAS EXITOSAMENTE');
    console.log('='.repeat(60));

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error en ejecución de migraciones:', error);
    process.exit(1);
  }
}

main();
