/**
 * Apply WebAuthn and Verifiable Credentials Migrations
 * 
 * This script applies only the specific migrations for WebAuthn and VC
 * without running the full migration suite.
 */

import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from project root
const projectRoot = path.join(__dirname, '..', '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

const parseDatabaseUrl = () => {
  const databaseUrl = process.env.DATABASE_URL;
  
  if (databaseUrl) {
    const urlWithoutParams = databaseUrl.split('?')[0];
    return urlWithoutParams.replace('postgres://', 'postgresql://');
  }
  
  const host = process.env.DB_HOST || 'localhost';
  const port = process.env.DB_PORT || '5432';
  const database = process.env.DB_NAME || 'byebut_db';
  const user = process.env.DB_USER || 'postgres';
  const password = process.env.DB_PASSWORD || 'postgres';
  
  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
};

const pool = new Pool({
  connectionString: parseDatabaseUrl(),
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } : false,
});

const MIGRATIONS_TABLE = 'schema_migrations';

async function ensureMigrationsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
      version VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `);
}

async function getAppliedMigrations(): Promise<Set<string>> {
  const result = await pool.query(`SELECT version FROM ${MIGRATIONS_TABLE}`);
  return new Set(result.rows.map(row => row.version));
}

async function runMigration(fileName: string): Promise<boolean> {
  const filePath = path.join(projectRoot, 'supabase', 'migrations', fileName);
  
  if (!fs.existsSync(filePath)) {
    console.error(`❌ Migration file not found: ${filePath}`);
    return false;
  }
  
  const sql = fs.readFileSync(filePath, 'utf8');
  
  console.log(`\n📄 Executing: ${fileName}`);
  
  try {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      try {
        await client.query(sql);
        await client.query('COMMIT');
      } catch (txError) {
        await client.query('ROLLBACK');
        throw txError;
      }
    } finally {
      client.release();
    }
    
    await pool.query(
      `INSERT INTO ${MIGRATIONS_TABLE} (version) VALUES ($1)`,
      [fileName]
    );
    
    console.log(`   ✅ Success`);
    return true;
  } catch (error) {
    const errorMsg = (error as Error).message;
    const alreadyExistsPatterns = [
      'relation.*already exists',
      'duplicate key.*violates unique constraint',
      'column.*already exists',
      'type.*already exists',
      'function.*already exists',
      'policy.*already exists',
      'constraint.*already exists'
    ];
    
    const isAlreadyExists = alreadyExistsPatterns.some(pattern => 
      new RegExp(pattern, 'i').test(errorMsg)
    );
    
    if (isAlreadyExists) {
      console.log(`   ⚠️  Skipping (already exists)`);
      await pool.query(
        `INSERT INTO ${MIGRATIONS_TABLE} (version) VALUES ($1)`,
        [fileName]
      );
      return true;
    }
    
    console.error(`   ❌ Error:`, error instanceof Error ? error.message : String(error));
    return false;
  }
}

async function main() {
  console.log('🚀 WebAuthn & Verifiable Credentials Migration Runner\n');
  console.log('=====================================\n');
  
  try {
    console.log('Testing database connection...');
    await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful\n');
    
    await ensureMigrationsTable();
    
    const appliedMigrations = await getAppliedMigrations();
    console.log(`Found ${appliedMigrations.size} previously applied migrations\n`);
    
    const migrationsToApply = [
      '20260922000001_webauthn_passkeys.sql',
      '20260922000002_verifiable_credentials.sql'
    ];
    
    let successCount = 0;
    let failCount = 0;
    
    for (const fileName of migrationsToApply) {
      if (appliedMigrations.has(fileName)) {
        console.log(`⏭️  Skipping: ${fileName} (already applied)`);
        continue;
      }
      
      const success = await runMigration(fileName);
      if (success) {
        successCount++;
      } else {
        failCount++;
        console.error(`\n❌ Migration failed. Stopping execution.`);
        break;
      }
    }
    
    console.log('\n=====================================');
    console.log('📊 Migration Summary:');
    console.log(`   Applied: ${successCount}`);
    console.log(`   Failed:  ${failCount}`);
    
    if (failCount === 0) {
      console.log('\n🎉 WebAuthn & VC migrations completed successfully!');
    } else {
      console.log('\n⚠️  Some migrations failed. Please review the errors above.');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('\n❌ Migration runner failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
