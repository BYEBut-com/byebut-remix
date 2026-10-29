const { Client } = require('pg');
const fs = require('fs');
require('dotenv').config({ path: '.env.local' });

async function runMigrations() {
  // Use standard Supabase connection format
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  
  // Extract project ref from URL
  const projectRef = supabaseUrl.replace('https://', '').replace('.supabase.co', '');
  
  // Standard connection string for Supabase
  const connectionString = `postgresql://postgres:${serviceRoleKey}@db.${projectRef}.supabase.co:5432/postgres?sslmode=no-verify`;
  
  const client = new Client({
    connectionString: connectionString,
  });

  try {
    console.log('🔌 Connecting to Supabase...');
    console.log('📡 Project:', projectRef);
    await client.connect();
    console.log('✅ Connected successfully');

    // Read the migration script
    const migrationScript = fs.readFileSync('./supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql', 'utf8');
    
    console.log('📜 Executing migration script...');
    await client.query(migrationScript);
    console.log('✅ Migrations executed successfully');

    // Verify tables were created
    const verifyQuery = `
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name IN (
        'performance_based_contracts',
        'performance_measurements',
        'esg_certifications',
        'data_analytics_subscriptions',
        'consulting_projects',
        'invoices'
      )
      ORDER BY table_name;
    `;
    
    const result = await client.query(verifyQuery);
    console.log('\n📊 Created tables:');
    result.rows.forEach(row => {
      console.log(`   ✅ ${row.table_name}`);
    });

    if (result.rows.length === 6) {
      console.log('\n🎉 SUCCESS: All 6 tables created!');
    } else {
      console.log(`\n⚠️ WARNING: Only ${result.rows.length} tables created (expected 6)`);
    }

  } catch (error) {
    console.error('❌ Error executing migrations:', error.message);
    throw error;
  } finally {
    await client.end();
    console.log('🔌 Disconnected from Supabase');
  }
}

runMigrations().catch(console.error);
