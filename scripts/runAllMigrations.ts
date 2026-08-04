/**
 * ByeBut Migration Runner
 *
 * This script executes all SQL migration files in the migrations directory
 * in numerical order. It tracks which migrations have been applied to avoid
 * re-running them.
 *
 * Usage:
 *   npm run migrate:db
 *   or
 *   node --import tsx scripts/runAllMigrations.ts
 *
 * Options:
 *   --force    Force re-run all migrations (use with caution)
 *   --dry-run  Show what would be executed without running
 */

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
    return databaseUrl.replace('postgres://', 'postgresql://');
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
  ssl: process.env.DB_SSL === 'false' ? false : {
    rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false',
  },
});

// Migration tracking table
const MIGRATIONS_TABLE = 'schema_migrations';

/**
 * Create migrations tracking table if it doesn't exist
 */
async function ensureMigrationsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (
      version VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );
  `);
}

/**
 * Get list of applied migrations
 */
async function getAppliedMigrations(): Promise<Set<string>> {
  const result = await pool.query(`SELECT version FROM ${MIGRATIONS_TABLE}`);
  return new Set(result.rows.map(row => row.version));
}

/**
 * Get all migration files sorted by filename
 */
function getMigrationFiles(): string[] {
  const migrationsDir = path.join(__dirname, '..', 'migrations');
  const files = fs.readdirSync(migrationsDir)
    .filter(file => file.endsWith('.sql') && file !== 'run-migrations.js')
    .sort();
  return files;
}

/**
 * Execute a single migration file
 */
async function runMigration(fileName: string, dryRun: boolean): Promise<boolean> {
  const filePath = path.join(__dirname, '..', 'migrations', fileName);
  const sql = fs.readFileSync(filePath, 'utf8');
  
  console.log(`\n📄 Executing: ${fileName}`);
  
  if (dryRun) {
    console.log(`   [DRY RUN] Would execute ${sql.split('\n').length} lines`);
    return true;
  }
  
  try {
    await pool.query(sql);
    
    // Record migration as applied
    await pool.query(
      `INSERT INTO ${MIGRATIONS_TABLE} (version) VALUES ($1)`,
      [fileName]
    );
    
    console.log(`   ✅ Success`);
    return true;
  } catch (error) {
    console.error(`   ❌ Error:`, error instanceof Error ? error.message : String(error));
    return false;
  }
}

/**
 * Main migration function
 */
async function main() {
  console.log('🚀 ByeBut Migration Runner\n');
  console.log('=====================================\n');
  
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const dryRun = args.includes('--dry-run');
  
  if (dryRun) {
    console.log('🔍 DRY RUN MODE - No changes will be made\n');
  }
  
  if (force) {
    console.log('⚠️  FORCE MODE - All migrations will be re-run\n');
  }
  
  try {
    // Test database connection
    console.log('Testing database connection...');
    await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful\n');
    
    // Ensure migrations table exists
    await ensureMigrationsTable();
    
    // Get applied migrations
    const appliedMigrations = await getAppliedMigrations();
    console.log(`Found ${appliedMigrations.size} previously applied migrations\n`);
    
    // Get migration files
    const migrationFiles = getMigrationFiles();
    console.log(`Found ${migrationFiles.length} migration files\n`);
    
    if (force) {
      console.log('Clearing migration history...');
      await pool.query(`DELETE FROM ${MIGRATIONS_TABLE}`);
      console.log('✅ Migration history cleared\n');
    }
    
    // Run migrations
    let successCount = 0;
    let skipCount = 0;
    let failCount = 0;
    
    for (const fileName of migrationFiles) {
      if (!force && appliedMigrations.has(fileName)) {
        console.log(`⏭️  Skipping: ${fileName} (already applied)`);
        skipCount++;
        continue;
      }
      
      const success = await runMigration(fileName, dryRun);
      if (success) {
        successCount++;
      } else {
        failCount++;
        if (!dryRun) {
          console.error(`\n❌ Migration failed. Stopping execution.`);
          break;
        }
      }
    }
    
    console.log('\n=====================================');
    console.log('📊 Migration Summary:');
    console.log(`   Applied: ${successCount}`);
    console.log(`   Skipped: ${skipCount}`);
    console.log(`   Failed:  ${failCount}`);
    
    if (dryRun) {
      console.log('\n🔍 DRY RUN COMPLETE - No changes were made');
    } else if (failCount === 0) {
      console.log('\n🎉 All migrations completed successfully!');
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
