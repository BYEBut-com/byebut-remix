const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const connectionString = `postgresql://postgres:${process.env.SUPABASE_DB_PASSWORD}@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres?sslmode=require`;

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false }
});

async function applyMigration() {
  const client = await pool.connect();
  
  try {
    const migrationPath = path.join(__dirname, '..', 'supabase', '_archive', 'temp_disabled', '.temp_migration_backup', '20260821000004_database_functions_triggers.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');
    
    console.log('Applying Database Functions/Triggers migration...');
    console.log('Migration file:', migrationPath);
    
    await client.query(sql);
    
    console.log('✅ Database Functions/Triggers migration applied successfully!');
    
    // Verify functions were created
    const result = await client.query(`
      SELECT routine_name, routine_type 
      FROM information_schema.routines 
      WHERE routine_schema = 'public'
      AND routine_name IN (
        'generate_uuid',
        'current_timestamp_tz',
        'handle_new_user',
        'update_profile_timestamp',
        'calculate_child_total_xp',
        'update_child_level',
        'update_device_last_seen',
        'check_device_online_status',
        'create_notification',
        'mark_notification_read',
        'mark_all_notifications_read',
        'is_curfew_active',
        'create_curfew_violation',
        'calculate_carbon_savings',
        'generate_carbon_credit',
        'aggregate_carbon_metrics_daily',
        'calculate_esg_score',
        'log_audit'
      )
      ORDER BY routine_name
    `);
    
    console.log('\nFunctions created/updated:');
    result.rows.forEach(row => {
      console.log(`  - ${row.routine_name} (${row.routine_type})`);
    });
    
  } catch (error) {
    console.error('Error applying Database Functions/Triggers migration:', error.message);
    console.error('Full error:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

applyMigration()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
