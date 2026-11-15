#!/usr/bin/env node
// DEPRECATED (2026-11-15): script de la era pre-Supabase-CLI. Referencia SQL
// que vivían en supabase/_archive/ (borrado). Usar `supabase migration up`.
/**
 * Run SQL migration against Supabase ByeBut-v2
 * Usage: node scripts/run-migration.mjs
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Read .env manually (simple parser)
const envPath = join(__dirname, '..', '.env');
const envContent = readFileSync(envPath, 'utf-8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) {
    const key = match[1].trim();
    let value = match[2].trim();
    // Remove quotes if present
    if ((value.startsWith('"') && value.endsWith('"')) || 
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    env[key] = value;
  }
});

const SUPABASE_URL = env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

console.log('🔗 Connecting to Supabase:', SUPABASE_URL);

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// Read migration SQL
const migrationPath = join(__dirname, '..', 'supabase', '_archive', 'temp_disabled', '.temp_migration_backup', '20260827000001_devices_unified_master.sql');
const migrationSQL = readFileSync(migrationPath, 'utf-8');

console.log('📄 Executing migration: 20260827000001_devices_unified_master.sql');
console.log(`   (${migrationSQL.length} characters)\n`);

// Execute SQL using Supabase REST API (rpc with raw SQL)
try {
  // Split by semicolon and execute statements (Supabase doesn't support multi-statement)
  const statements = migrationSQL
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--') && !s.match(/^\/\*/));

  console.log(`   Found ${statements.length} SQL statements\n`);

  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i];
    if (stmt.length < 10) continue; // Skip empty or comment-only statements

    console.log(`   [${i + 1}/${statements.length}] Executing...`);
    
    const { data, error } = await supabase.rpc('exec_sql', { sql_query: stmt + ';' });
    
    if (error) {
      // Try direct query if rpc fails
      const { error: queryError } = await supabase.from('_').select('*').limit(0);
      
      if (error.message.includes('function "exec_sql" does not exist')) {
        console.log('   ⚠️  RPC method not available, using alternative approach...\n');
        
        // Write SQL to a temp file and provide instructions
        console.log('❌ Cannot execute SQL directly via Supabase JS client.');
        console.log('\n📋 MANUAL EXECUTION REQUIRED:');
        console.log('   1. Go to: https://supabase.com/dashboard/project/bcnlkieshcjseyyqnrwx/sql');
        console.log('   2. Copy the content of: supabase/migrations/20260827000001_devices_unified_master.sql');
        console.log('   3. Paste it in the SQL Editor');
        console.log('   4. Click "Run" (or press Ctrl+Enter)\n');
        
        process.exit(1);
      }
      
      console.error(`   ❌ Error: ${error.message}`);
      process.exit(1);
    }
    
    console.log(`   ✅ Success`);
  }

  console.log('\n✅ Migration completed successfully!');
  console.log('\n🔍 Verifying table creation...');

  // Verify table exists
  const { data: tables, error: tablesError } = await supabase
    .from('devices_unified')
    .select('*')
    .limit(0);

  if (tablesError) {
    console.error('❌ Verification failed:', tablesError.message);
    console.log('\n⚠️  Table may not have been created. Check Supabase dashboard.');
  } else {
    console.log('✅ Table `devices_unified` verified!');
  }

} catch (err) {
  console.error('❌ Unexpected error:', err.message);
  process.exit(1);
}
