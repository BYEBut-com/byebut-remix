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

// Load environment variables from project root (2 levels up from scripts/migrations/)
const projectRoot = path.join(__dirname, '..', '..');
dotenv.config({ path: path.join(projectRoot, '.env') });

console.log('Loading .env from:', path.join(projectRoot, '.env'));

// Parse DATABASE_URL or construct from individual components
const parseDatabaseUrl = () => {
  const databaseUrl = process.env.DATABASE_URL;
  
  if (databaseUrl) {
    // Remove any query parameters (e.g., sslmode) to let pg config handle SSL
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
  const migrationsDir = path.join(projectRoot, 'supabase', 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    console.error(`❌ Migrations directory not found: ${migrationsDir}`);
    return [];
  }
  const files = fs.readdirSync(migrationsDir)
    .filter(file => file.endsWith('.sql') && file !== 'README.md')
    .sort();
  return files;
}

/**
 * Check if a table exists
 */
async function tableExists(tableName: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_schema = 'public' AND table_name = $1
    )`,
    [tableName]
  );
  return result.rows[0].exists;
}

/**
 * Check if a column exists in a table
 */
async function columnExists(tableName: string, columnName: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2
    )`,
    [tableName, columnName]
  );
  return result.rows[0].exists;
}

/**
 * Execute a single migration file with error handling
 */
async function runMigration(fileName: string, dryRun: boolean): Promise<boolean> {
  const filePath = path.join(projectRoot, 'supabase', 'migrations', fileName);
  const sql = fs.readFileSync(filePath, 'utf8');
  
  console.log(`\n📄 Executing: ${fileName}`);
  
  if (dryRun) {
    console.log(`   [DRY RUN] Would execute ${sql.split('\n').length} lines`);
    return true;
  }
  
  try {
    // Execute the entire SQL file in a single transaction
    // This ensures table dependencies are handled correctly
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
    
    // Record migration as applied
    await pool.query(
      `INSERT INTO ${MIGRATIONS_TABLE} (version) VALUES ($1)`,
      [fileName]
    );
    
    console.log(`   ✅ Success`);
    return true;
  } catch (error) {
    // Check if error is "relation already exists" or similar
    const errorMsg = (error as Error).message;
    const alreadyExistsPatterns = [
      'relation.*already exists',
      'duplicate key.*violates unique constraint',
      'column.*already exists',
      'type.*already exists',
      'function.*already exists',
      'cannot add.*foreign key.*because it already exists',
      'policy.*already exists',
      'constraint.*already exists'
    ];
    
    const isAlreadyExists = alreadyExistsPatterns.some(pattern => 
      new RegExp(pattern, 'i').test(errorMsg)
    );
    
    if (isAlreadyExists) {
      console.log(`   ⚠️  Skipping (already exists)`);
      // Still record as applied to avoid re-running
      await pool.query(
        `INSERT INTO ${MIGRATIONS_TABLE} (version) VALUES ($1)`,
        [fileName]
      );
      return true;
    }
    
    console.error(`   ❌ Error:`, error instanceof Error ? error.message : String(error));
    console.error(`\n   Full SQL that failed:`);
    console.error(`   ${sql.substring(0, 200)}...`);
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
