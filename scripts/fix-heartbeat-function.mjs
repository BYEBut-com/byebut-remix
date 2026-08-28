#!/usr/bin/env node
import pg from 'pg';

const { Client } = pg;
const DATABASE_URL = 'postgresql://postgres:cvBJLSICHB0Oowtj@db.bcnlkieshcjseyyqnrwx.supabase.co:5432/postgres';

const client = new Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const fixSQL = `
CREATE OR REPLACE FUNCTION update_device_heartbeat(
  p_device_id TEXT,
  p_ip_address INET DEFAULT NULL
)
RETURNS BOOLEAN AS $$
DECLARE
  v_row_count INTEGER;
BEGIN
  UPDATE devices_unified
  SET
    last_heartbeat = NOW(),
    last_ip_address = COALESCE(p_ip_address, last_ip_address),
    status = 'online',
    updated_at = NOW()
  WHERE device_id = p_device_id;
  
  GET DIAGNOSTICS v_row_count = ROW_COUNT;
  RETURN v_row_count > 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
`;

async function fix() {
  try {
    await client.connect();
    console.log('✅ Connected to database');
    
    await client.query(fixSQL);
    console.log('✅ Function update_device_heartbeat() fixed');
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

fix();
