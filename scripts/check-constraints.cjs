'use strict';
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();

  // All indexes on organization_members
  const idx = await client.query(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'organization_members'
    ORDER BY indexname
  `);
  console.log('\n=== INDEXES on organization_members ===');
  idx.rows.forEach(r => console.log(`  ${r.indexname}\n    ${r.indexdef}`));

  // All constraints on organization_members
  const con = await client.query(`
    SELECT conname, contype, pg_get_constraintdef(oid) AS def
    FROM pg_constraint
    WHERE conrelid = 'public.organization_members'::regclass
    ORDER BY conname
  `);
  console.log('\n=== CONSTRAINTS on organization_members ===');
  con.rows.forEach(r => console.log(`  [${r.contype}] ${r.conname}: ${r.def}`));

  client.release();
  await pool.end();
})();
