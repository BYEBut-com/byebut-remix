const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const connectionString = `postgresql://postgres:${process.env.SUPABASE_DB_PASSWORD}@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres?sslmode=no-verify`;

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false }
});

async function checkTables() {
  const client = await pool.connect();
  
  try {
    console.log('Checking existing tables...\n');
    
    const result = await client.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      ORDER BY table_name
    `);
    
    console.log('Existing tables:');
    result.rows.forEach(row => {
      console.log(`  - ${row.table_name}`);
    });
    
    // Check if organizations table exists
    const orgCheck = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'organizations'
      )
    `);
    
    console.log(`\nOrganizations table exists: ${orgCheck.rows[0].exists}`);
    
    if (orgCheck.rows[0].exists) {
      const columns = await client.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = 'organizations'
        ORDER BY ordinal_position
      `);
      
      console.log('\nOrganizations table columns:');
      columns.rows.forEach(col => {
        console.log(`  - ${col.column_name}: ${col.data_type}`);
      });
    }
    
  } catch (error) {
    console.error('Error:', error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

checkTables()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
