'use strict';
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();

  // Show raw qual text for a few known-good policies to see exact format stored
  const r = await client.query(`
    SELECT tablename, policyname,
           LEFT(qual::text, 200) AS qual_snippet,
           LEFT(with_check::text, 200) AS check_snippet
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('profiles','xp_transactions','subscriptions')
      AND policyname IN (
        'Profiles are viewable by owner',
        'xp_transactions_select_own',
        'subscriptions_select_own'
      )
    ORDER BY tablename
  `);
  console.log('=== Raw policy text from pg_policies ===');
  r.rows.forEach(row => {
    console.log(`\n[${row.tablename}] "${row.policyname}"`);
    console.log(`  qual:  ${row.qual_snippet}`);
    console.log(`  check: ${row.check_snippet}`);
  });

  // Check 1: remaining SELECT duplicates on organization_members & organizations
  const dup = await client.query(`
    SELECT tablename, cmd, COUNT(*) AS cnt,
           array_agg(policyname ORDER BY policyname) AS policies
    FROM pg_policies
    WHERE schemaname = 'public'
      AND permissive = 'PERMISSIVE'
      AND tablename IN ('organization_members','organizations')
    GROUP BY tablename, cmd
    HAVING COUNT(*) > 1
    ORDER BY tablename, cmd
  `);
  console.log('\n=== Remaining permissive policy overlaps ===');
  dup.rows.forEach(r => {
    const policies = Array.isArray(r.policies) ? r.policies.join(', ') : r.policies;
    console.log(`${r.tablename} [${r.cmd}] (${r.cnt}): ${policies}`);
  });

  client.release();
  await pool.end();
})();
