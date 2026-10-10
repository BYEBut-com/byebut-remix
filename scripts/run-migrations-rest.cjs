const fs = require('fs');
require('dotenv').config();

async function runMigrationsViaRest() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  const migrationScript = fs.readFileSync('./supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql', 'utf8');

  try {
    console.log('🔌 Executing migrations via Supabase REST API...');
    
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': serviceRoleKey,
        'Authorization': `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({
        sql: migrationScript,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`HTTP ${response.status}: ${error}`);
    }

    const result = await response.json();
    console.log('✅ Migrations executed successfully');
    console.log('Response:', result);

  } catch (error) {
    console.error('❌ Error executing migrations:', error.message);
    console.log('\n⚠️ FALLBACK: Please execute manually in Supabase SQL Editor');
    console.log('File: supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql');
    throw error;
  }
}

runMigrationsViaRest().catch(console.error);
