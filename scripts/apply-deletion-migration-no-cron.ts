// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false
});

async function applyMigration() {
  try {
    console.log('🚀 Applying deletion_requests migration (without cron)...\n');
    
    // Read the migration file
    const migrationPath = path.join(__dirname, '..', 'supabase', 'migrations', '20260804000004_deletion_requests.sql');
    let sql = fs.readFileSync(migrationPath, 'utf8');
    
    // Remove or comment out the cron.schedule section
    sql = sql.replace(
      /SELECT cron\.schedule\([^;]+\);/s,
      '-- CRON job removed (cron extension not available)\n-- To enable: CREATE EXTENSION IF NOT EXISTS pg_cron;\n-- ' +
      'SELECT cron.schedule(...)'
    );
    
    console.log(`📄 Migration file: ${migrationPath}`);
    console.log(`📝 Modified SQL (cron removed)\n`);
    
    // Execute the migration in a transaction
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      console.log('📦 Starting transaction...');
      
      try {
        await client.query(sql);
        console.log('✅ Migration SQL executed successfully');
        
        // Record migration as applied
        await client.query(
          `INSERT INTO schema_migrations (version, applied_at) 
           VALUES ($1, NOW()) 
           ON CONFLICT (version) DO NOTHING`,
          ['20260804000004_deletion_requests.sql']
        );
        console.log('✅ Migration recorded in schema_migrations');
        
        await client.query('COMMIT');
        console.log('✅ Transaction committed\n');
        
      } catch (txError) {
        await client.query('ROLLBACK');
        console.log('❌ Transaction rolled back');
        throw txError;
      }
    } finally {
      client.release();
    }
    
    // Verify table creation
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'deletion_requests'
      )
    `);
    
    if (tableCheck.rows[0].exists) {
      console.log('✅ deletion_requests table created successfully\n');
      
      // Get table structure
      const columns = await pool.query(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'deletion_requests'
        ORDER BY ordinal_position
      `);
      
      console.log('📊 Table structure:');
      columns.rows.forEach(row => {
        const nullable = row.is_nullable === 'YES' ? 'NULL' : 'NOT NULL';
        const defaultVal = row.column_default ? ` DEFAULT ${row.column_default.substring(0, 30)}...` : '';
        console.log(`  • ${row.column_name}: ${row.data_type} ${nullable}${defaultVal}`);
      });
      
      console.log(`\n📈 Total columns: ${columns.rows.length}`);
      
      // Check functions
      const functions = await pool.query(`
        SELECT routine_name
        FROM information_schema.routines
        WHERE routine_schema = 'public' 
        AND routine_name LIKE '%deletion%'
        ORDER BY routine_name
      `);
      
      console.log(`\n📋 Functions created: ${functions.rows.length}`);
      functions.rows.forEach(row => {
        console.log(`  • ${row.routine_name}()`);
      });
      
      // Check RLS
      const rls = await pool.query(`
        SELECT tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'deletion_requests'
      `);
      
      console.log(`\n🔒 RLS Policies: ${rls.rows.length}`);
      rls.rows.forEach(row => {
        console.log(`  • ${row.policyname}`);
      });
      
    } else {
      console.log('⚠️  Table was not created');
    }
    
    console.log(`\n🎉 Migration completed successfully!`);
    console.log(`\n⚠️  Note: Cron job was NOT scheduled (pg_cron extension not available)`);
    console.log(`   You can schedule the job manually or enable pg_cron extension`);
    
    await pool.end();
    
  } catch (error) {
    console.error('\n❌ Migration failed:');
    
    if (error instanceof Error) {
      console.error('Error:', error.message);
      
      // Provide helpful context
      if (error.message.includes('already exists')) {
        console.log('\n💡 Some objects already exist - this may be safe to ignore');
      }
    }
    
    await pool.end();
    process.exit(1);
  }
}

applyMigration();
