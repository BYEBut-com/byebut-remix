#!/usr/bin/env node
/**
 * Run SQL migration against Supabase ByeBut-v2 using node-postgres
 * Usage: node scripts/run-migration-pg.mjs
 */

import pg from 'pg';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const { Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Connection string from Supabase
const DATABASE_URL = 'postgresql://postgres:cvBJLSICHB0Oowtj@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres';

console.log('🔗 Connecting to Supabase database...\n');

const client = new Client({
  connectionString: DATABASE_URL,
  ssl: {
    rejectUnauthorized: false, // Supabase uses self-signed certs
  },
});

// Read migration SQL
const migrationPath = join(__dirname, '..', 'supabase', 'migrations', '20260827000001_devices_unified_master.sql');
const migrationSQL = readFileSync(migrationPath, 'utf-8');

console.log('📄 Executing migration: 20260827000001_devices_unified_master.sql');
console.log(`   (${migrationSQL.length} characters)\n`);

async function runMigration() {
  try {
    await client.connect();
    console.log('✅ Connected to database\n');

    // Execute the entire migration as one transaction
    await client.query('BEGIN');
    
    try {
      await client.query(migrationSQL);
      await client.query('COMMIT');
      
      console.log('✅ Migration executed successfully!\n');

      // Verify table exists
      console.log('🔍 Verifying table creation...');
      const result = await client.query(`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'devices_unified'
        ORDER BY ordinal_position;
      `);

      if (result.rows.length > 0) {
        console.log(`✅ Table 'devices_unified' created with ${result.rows.length} columns:`);
        result.rows.forEach(col => {
          console.log(`   - ${col.column_name} (${col.data_type})`);
        });
      } else {
        console.log('⚠️  Table verification failed - table may not exist');
      }

      // Verify RLS is enabled
      const rlsResult = await client.query(`
        SELECT tablename, rowsecurity
        FROM pg_tables
        WHERE tablename = 'devices_unified';
      `);

      if (rlsResult.rows[0]?.rowsecurity) {
        console.log('✅ RLS (Row Level Security) enabled');
      } else {
        console.log('⚠️  RLS not enabled');
      }

      // Count policies
      const policiesResult = await client.query(`
        SELECT count(*) as count
        FROM pg_policies
        WHERE tablename = 'devices_unified';
      `);

      console.log(`✅ ${policiesResult.rows[0].count} RLS policies created\n`);

      console.log('🎉 Migration completed successfully!');
      console.log('📋 Next steps:');
      console.log('   1. Update Express to use devices_unified');
      console.log('   2. Test device registration endpoint');
      console.log('   3. Test heartbeat endpoint');
      console.log('   4. Verify RLS with multiple users\n');

    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    }

  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    
    if (error.message.includes('already exists')) {
      console.log('\n⚠️  Table or objects already exist. Migration may have been run before.');
      console.log('   If you want to re-run, drop the table first in Supabase SQL Editor:');
      console.log('   DROP TABLE IF EXISTS devices_unified CASCADE;');
    }
    
    process.exit(1);
  } finally {
    await client.end();
  }
}

runMigration();
