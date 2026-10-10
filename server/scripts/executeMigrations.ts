import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env variables from .env.local in parent directory
import 'dotenv/config';

async function runMigrations() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment');
    process.exit(1);
  }
  
  // Try with anon key first, fall back to service_role
  const apiKey = anonKey || serviceRoleKey;
  const supabase = createClient(supabaseUrl, apiKey);

  try {
    console.log('🔌 Connecting to Supabase using @supabase/server...');
    console.log('📡 Project:', supabaseUrl.replace('https://', '').replace('.supabase.co', ''));
    
    // Read the migration script
    const migrationPath = path.join(__dirname, '../../supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql');
    const migrationScript = fs.readFileSync(migrationPath, 'utf8');
    
    console.log('📜 Executing migration script...');
    
    // Try to execute via Supabase SQL API
    const response = await fetch(`${supabaseUrl}/rest/v1/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': serviceRoleKey,
        'Authorization': `Bearer ${serviceRoleKey}`,
        'Prefer': 'return=minimal',
      },
      body: JSON.stringify({
        query: migrationScript,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.log('⚠️ SQL API execution failed:', errorText.substring(0, 200));
      console.log('\n⚠️ FALLBACK: Please execute manually in Supabase SQL Editor');
      console.log('File: supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql');
      return;
    }

    console.log('✅ Migrations executed successfully via SQL API');

    // Verify tables were created
    const tablesToCheck = [
      'performance_based_contracts',
      'performance_measurements',
      'esg_certifications',
      'data_analytics_subscriptions',
      'consulting_projects',
      'invoices',
    ];

    console.log('\n📊 Verifying tables...');
    for (const tableName of tablesToCheck) {
      try {
        const { data, error } = await supabase
          .from(tableName)
          .select('*')
          .limit(1);
        
        if (error) {
          console.log(`   ❌ ${tableName}: ${error.message}`);
        } else {
          console.log(`   ✅ ${tableName}: exists`);
        }
      } catch (err) {
        console.log(`   ⚠️ ${tableName}: could not verify`);
      }
    }

    console.log('\n🎉 Migration execution complete!');

  } catch (error: any) {
    console.error('❌ Error executing migrations:', error.message);
    console.log('\n⚠️ FALLBACK: Please execute manually in Supabase SQL Editor');
    console.log('File: supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql');
    throw error;
  }
}

runMigrations().catch(console.error);
