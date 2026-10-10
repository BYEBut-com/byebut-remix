const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
require('dotenv').config();

async function runMigrations() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    console.log('🔌 Connecting to Supabase...');
    
    // Read the migration script
    const migrationScript = fs.readFileSync('./supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql', 'utf8');
    
    console.log('📜 Executing migration script via Supabase SQL API...');
    
    // Use the Supabase SQL API via fetch
    const response = await fetch(`${supabaseUrl}/rest/v1/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': serviceRoleKey,
        'Authorization': `Bearer ${serviceRoleKey}`,
        'Prefer': 'return=representation',
      },
      body: JSON.stringify({
        query: migrationScript,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Error response:', errorText);
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const result = await response.json();
    console.log('✅ Migrations executed successfully');
    console.log('Response:', result);

    // Verify tables
    const { data: tables, error } = await supabase
      .from('performance_based_contracts')
      .select('*')
      .limit(1);

    if (error) {
      console.log('⚠️ Could not verify tables (this is expected if table doesn\'t exist yet)');
    } else {
      console.log('✅ Verified: performance_based_contracts table exists');
    }

  } catch (error) {
    console.error('❌ Error executing migrations:', error.message);
    console.log('\n⚠️ AUTOMATIC EXECUTION FAILED');
    console.log('Please execute manually in Supabase SQL Editor:');
    console.log('1. Go to: https://app.supabase.com → SQL Editor');
    console.log('2. Open file: supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql');
    console.log('3. Copy and paste the content');
    console.log('4. Execute (Run or Ctrl+Enter)');
    throw error;
  }
}

runMigrations().catch(console.error);
