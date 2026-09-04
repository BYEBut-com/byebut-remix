const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');

const supabaseUrl = 'https://bcnlkieshcjseyyqnrwx.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const supabase = createClient(supabaseUrl, supabaseKey);

async function runMigrations() {
  console.log('🚨 EJECUTANDO MIGRACIONES CRÍTICAS (T21 - P0-CRITICAL)...');
  console.log('');
  
  const sqlContent = fs.readFileSync('supabase/EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql', 'utf8');
  
  try {
    const { data, error } = await supabase.rpc('exec_sql', { sql_query: sqlContent });
    
    if (error) {
      console.error('❌ ERROR:', error.message);
      process.exit(1);
    }
    
    console.log('✅ Migraciones ejecutadas exitosamente');
    console.log(data);
  } catch (err) {
    console.error('❌ EXCEPCIÓN:', err.message);
    process.exit(1);
  }
}

runMigrations();
