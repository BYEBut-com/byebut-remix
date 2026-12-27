'use strict';
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();

  // List ALL SELECT policies on organization_members and organizations
  // so we can see exactly which names to drop
  const r = await client.query(`
    SELECT tablename, policyname, cmd, permissive
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('organization_members', 'organizations')
    ORDER BY tablename, cmd, policyname
  `);
  console.log('=== All policies on organization_members and organizations ===');
  r.rows.forEach(row =>
    console.log(`  [${row.tablename}] [${row.cmd}] [${row.permissive}] "${row.policyname}"`)
  );
  client.release();
  await pool.end();
})();
