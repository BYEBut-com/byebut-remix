// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * ByeBut - Database Migration Runner
 *
 * Applies all pending migrations to Supabase database
 * Run with: npx tsx server/scripts/runMigrations.ts
 */

import { createClient } from '@supabase/supabase-js';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../.env') });

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Error: Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const MIGRATIONS_DIR = path.join(__dirname, '../../supabase/_archive/server_supabase/migrations');

interface Migration {
  filename: string;
  sql: string;
}

async function getMigrationFiles(): Promise<Migration[]> {
  try {
    const files = fs.readdirSync(MIGRATIONS_DIR);
    const sqlFiles = files.filter((file) => file.endsWith('.sql')).sort(); // Sort alphabetically (timestamp-based filenames)

    return sqlFiles.map((filename) => ({
      filename,
      sql: fs.readFileSync(path.join(MIGRATIONS_DIR, filename), 'utf-8'),
    }));
  } catch (error) {
    console.error('❌ Error reading migrations directory:', error);
    throw error;
  }
}

async function createMigrationsTable(): Promise<void> {
  console.log('📋 Creating migrations tracking table...');

  const { error } = await supabase.rpc('exec_sql', {
    sql: `
      CREATE TABLE IF NOT EXISTS _migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `,
  });

  if (error) {
    // Try alternative method using raw SQL
    const createTableSQL = `
      CREATE TABLE IF NOT EXISTS _migrations (
        id SERIAL PRIMARY KEY,
        filename TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `;

    console.log('⚠️  Using direct SQL execution...');
    console.log('Please run this SQL manually in Supabase SQL Editor:');
    console.log(createTableSQL);
  } else {
    console.log('✅ Migrations table ready');
  }
}

async function getAppliedMigrations(): Promise<string[]> {
  const { data, error } = await supabase.from('_migrations').select('filename');

  if (error) {
    console.warn('⚠️  Could not fetch applied migrations, assuming none applied');
    return [];
  }

  return data?.map((row) => row.filename) || [];
}

async function applyMigration(migration: Migration): Promise<boolean> {
  console.log(`\n🔄 Applying migration: ${migration.filename}`);

  try {
    // Split migration into statements (simple split by semicolon)
    const statements = migration.sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    // Execute each statement
    for (const statement of statements) {
      if (statement.toLowerCase().includes('begin') || statement.toLowerCase().includes('commit')) {
        continue; // Skip transaction control statements
      }

      const { error } = await supabase.rpc('exec_sql', { sql: statement });

      if (error) {
        throw error;
      }
    }

    // Record migration as applied
    const { error: recordError } = await supabase
      .from('_migrations')
      .insert({ filename: migration.filename });

    if (recordError) {
      throw recordError;
    }

    console.log(`✅ Successfully applied: ${migration.filename}`);
    return true;
  } catch (error: any) {
    console.error(`❌ Failed to apply ${migration.filename}:`, error.message);
    console.error('\n📝 Migration SQL:');
    console.error(migration.sql);
    console.error('\n💡 You may need to run this migration manually in Supabase SQL Editor');
    return false;
  }
}

async function runMigrations(): Promise<void> {
  console.log('🚀 ByeBut Database Migration Runner\n');
  console.log(`📁 Migrations directory: ${MIGRATIONS_DIR}`);
  console.log(`🔗 Supabase URL: ${SUPABASE_URL}\n`);

  // Get all migration files
  const migrations = await getMigrationFiles();
  console.log(`📦 Found ${migrations.length} migration file(s)`);

  if (migrations.length === 0) {
    console.log('✨ No migrations to apply');
    return;
  }

  // Create migrations table
  await createMigrationsTable();

  // Get applied migrations
  const appliedMigrations = await getAppliedMigrations();
  console.log(`✅ ${appliedMigrations.length} migration(s) already applied\n`);

  // Filter pending migrations
  const pendingMigrations = migrations.filter((m) => !appliedMigrations.includes(m.filename));

  if (pendingMigrations.length === 0) {
    console.log('✨ All migrations are up to date!');
    return;
  }

  console.log(`⏳ ${pendingMigrations.length} pending migration(s) to apply:\n`);
  pendingMigrations.forEach((m) => console.log(`   - ${m.filename}`));

  // Apply pending migrations
  let successCount = 0;
  let failCount = 0;

  for (const migration of pendingMigrations) {
    const success = await applyMigration(migration);
    if (success) {
      successCount++;
    } else {
      failCount++;
    }
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('📊 Migration Summary:');
  console.log(`   ✅ Successfully applied: ${successCount}`);
  console.log(`   ❌ Failed: ${failCount}`);
  console.log(`   📦 Total processed: ${pendingMigrations.length}`);
  console.log('='.repeat(60));

  if (failCount > 0) {
    console.log('\n⚠️  Some migrations failed. Please check the errors above.');
    console.log('💡 Tip: You can run failed migrations manually in Supabase SQL Editor');
    process.exit(1);
  } else {
    console.log('\n🎉 All migrations applied successfully!');
  }
}

// Run migrations
runMigrations()
  .then(() => {
    console.log('\n✅ Migration process completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Migration process failed:', error);
    process.exit(1);
  });
