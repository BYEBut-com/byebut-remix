import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root
dotenv.config({ path: path.join(__dirname, '..', '.env') });

// Parse DATABASE_URL or construct from individual components
const parseDatabaseUrl = () => {
  const databaseUrl = process.env.DATABASE_URL;

  if (databaseUrl) {
    // Reemplazar postgres:// por postgresql:// y forzar IPv4 si es posible
    const url = databaseUrl.replace('postgres://', 'postgresql://');
    // Agregar parámetro para forzar IPv4 si el hostname es db.bcnlkieshcjseyyqnrwx.supabase.co
    if (url.includes('db.bcnlkieshcjseyyqnrwx.supabase.co')) {
      return url + '?family=4';
    }
    return url;
  }

  // Construct from individual environment variables
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || '5432';
  const database = process.env.DB_NAME || 'byebut_db';
  const user = process.env.DB_USER || 'postgres';
  const password = process.env.DB_PASSWORD || 'postgres';

  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
};

const pool = new Pool({
  connectionString: parseDatabaseUrl(),
  ssl:
    process.env.DB_SSL === 'false'
      ? false
      : {
          rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
        },
  // Forzar IPv4 para evitar timeout en IPv6
  connectionTimeoutMillis: 10000,
});

async function runMigration(fileName) {
  const filePath = path.join(__dirname, fileName);
  const sql = fs.readFileSync(filePath, 'utf8');
  console.log(`Ejecutando ${fileName}...`);
  try {
    await pool.query(sql);
    console.log(`✅ OK: ${fileName}`);
    return true;
  } catch (error) {
    console.error(`❌ ERROR en ${fileName}:`, error.message);
    console.error('Detalle:', error);
    return false;
  }
}

async function main() {
  console.log('🚀 Migraciones de Organizaciones - Multi-tenant Enterprise\n');

  const migrations = [
    '029_organizations.sql',
    '030_organization_members.sql',
    '031_organization_metrics.sql',
    '032_esg_reports.sql',
    '033_organizations_rls.sql',
    '034_create_organization_function.sql',
  ];

  let successCount = 0;
  let failCount = 0;

  for (const migration of migrations) {
    const success = await runMigration(migration);
    if (success) {
      successCount++;
    } else {
      failCount++;
    }
  }

  await pool.end();

  console.log('\n=== RESUMEN ===');
  console.log(`✅ Exitosas: ${successCount}`);
  console.log(`❌ Fallidas: ${failCount}`);
  console.log('=== PROCESO COMPLETADO ===');
}

main().catch((err) => {
  console.error('FATAL:', err.message);
  pool.end().then(() => process.exit(1));
});
