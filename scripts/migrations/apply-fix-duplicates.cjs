'use strict';
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

// SQL to drop the extra SELECT policies and leave exactly one per table
const sql = `
-- ── organization_members SELECT: 3 → 1 ──────────────────────────────────
-- Conservamos "Org users can view members" (ya usa SELECT auth.uid() y cubre ambos casos)
-- Dropeamos las dos más restrictivas que eran de migraciones anteriores
DROP POLICY IF EXISTS "Owners and admins can view all members" ON public.organization_members;
DROP POLICY IF EXISTS "Users can view their own memberships"   ON public.organization_members;

-- ── organizations SELECT: 2 → 1 ──────────────────────────────────────────
-- Conservamos "Members can view their organizations" (cubre owner_user_id + membership)
-- Dropeamos la variante más antigua
DROP POLICY IF EXISTS "Users can view organizations they are members of" ON public.organizations;
`;

(async () => {
  const client = await pool.connect();
  try {
    console.log('⏳ Eliminando políticas SELECT duplicadas restantes...\n');
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');
    console.log('✅ Políticas duplicadas eliminadas.\n');

    // Verify
    const r = await client.query(`
      SELECT tablename, cmd, COUNT(*) AS cnt,
             array_agg(policyname ORDER BY policyname) AS policies
      FROM pg_policies
      WHERE schemaname = 'public'
        AND permissive = 'PERMISSIVE'
        AND cmd IN ('SELECT','INSERT','UPDATE','DELETE')
      GROUP BY tablename, cmd
      HAVING COUNT(*) > 1
      ORDER BY tablename, cmd
    `);
    if (r.rows.length === 0) {
      console.log('✅ Sin políticas SELECT/INSERT/UPDATE/DELETE duplicadas — todo limpio.');
    } else {
      console.log('⚠️  Todavía hay duplicados:');
      r.rows.forEach(row => {
        const p = Array.isArray(row.policies) ? row.policies.join(', ') : row.policies;
        console.log(`   ${row.tablename} [${row.cmd}] (${row.cnt}): ${p}`);
      });
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('❌ Error:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
})();
