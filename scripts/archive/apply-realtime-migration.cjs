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
    const migrationPath = path.join(__dirname, '..', 'supabase', '_archive', 'temp_disabled', '.temp_migration_backup', '20260821000003_enable_realtime.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');
    
    console.log('Applying Realtime migration...');
    console.log('Migration file:', migrationPath);
    
    await client.query(sql);
    
    console.log('✅ Realtime migration applied successfully!');
    
    // Verify realtime tables
    const result = await client.query(`
      SELECT schemaname, tablename 
      FROM pg_publication_tables 
      WHERE pubname = 'supabase_realtime'
      ORDER BY tablename
    `);
    
    console.log('\nTables with Realtime enabled:');
    result.rows.forEach(row => {
      console.log(`  - ${row.tablename}`);
    });
    
  } catch (error) {
    console.error('Error applying Realtime migration:', error.message);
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
