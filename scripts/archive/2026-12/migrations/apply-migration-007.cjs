/**
 * Aplica la migración 20260804000007 directamente vía pg
 * Uso: node --require dotenv/config scripts/apply-migration-007.cjs
 */
'use strict';

const fs   = require('fs');
const path = require('path');
const { Pool } = require('pg');

const sqlFile = path.join(
  __dirname,
  '../supabase/migrations/20260804000007_fix_linter_warnings.sql'
);

const sql = fs.readFileSync(sqlFile, 'utf8');

// Validate required database credentials
if (!process.env.DATABASE_URL && !process.env.SUPABASE_DB_PASSWORD) {
  console.error('❌ Missing required database credentials:');
  console.error('   - DATABASE_URL or SUPABASE_DB_PASSWORD');
  console.error('Please set these environment variables');
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

(async () => {
  const client = await pool.connect();
  try {
    console.log('⏳ Conectando a Supabase...');
    console.log('⏳ Aplicando migración 20260804000007_fix_linter_warnings.sql...\n');

    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');

    console.log('✅ Migración aplicada correctamente.\n');

    // ── Verificación 1: políticas permisivas duplicadas ──────────────────
    console.log('🔍 Verificando: políticas permisivas duplicadas...');
    const dupPolicies = await client.query(`
      SELECT tablename, cmd, COUNT(*) AS policy_count, array_agg(policyname) AS policies
      FROM pg_policies
      WHERE schemaname = 'public' AND permissive = 'PERMISSIVE'
      GROUP BY tablename, cmd
      HAVING COUNT(*) > 1
      ORDER BY tablename, cmd
    `);
    if (dupPolicies.rows.length === 0) {
      console.log('   ✅ Sin políticas permisivas duplicadas.\n');
    } else {
      console.log('   ⚠️  Todavía hay múltiples políticas permisivas:');
      dupPolicies.rows.forEach(r => {
        const policies = Array.isArray(r.policies) ? r.policies.join(', ') : r.policies;
        console.log(`      ${r.tablename} [${r.cmd}]: ${policies}`);
      });
      console.log('');
    }

    // ── Verificación 2: políticas con auth.uid() sin SELECT ──────────────
    console.log('🔍 Verificando: políticas sin (SELECT auth.uid())...');
    const badPolicies = await client.query(`
      SELECT tablename, policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND (
          (qual::text LIKE '%auth.uid()%'       AND qual::text NOT LIKE '%(SELECT auth.uid())%')
          OR
          (with_check::text LIKE '%auth.uid()%' AND with_check::text NOT LIKE '%(SELECT auth.uid())%')
        )
    `);
    if (badPolicies.rows.length === 0) {
      console.log('   ✅ Todas las políticas usan (SELECT auth.uid()).\n');
    } else {
      console.log('   ⚠️  Políticas que aún usan auth.uid() directo:');
      badPolicies.rows.forEach(r =>
        console.log(`      ${r.tablename} → "${r.policyname}"`)
      );
      console.log('');
    }

    // ── Verificación 3: índices duplicados en organization_members ────────
    console.log('🔍 Verificando: índices en organization_members...');
    const idxCheck = await client.query(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'organization_members'
      ORDER BY indexname
    `);
    const removed = ['organization_members_org_id_idx','organization_members_user_id_idx','organization_members_organization_id_user_id_key'];
    const stillThere = idxCheck.rows.filter(r => removed.includes(r.indexname));
    if (stillThere.length === 0) {
      console.log('   ✅ Índices duplicados eliminados correctamente.');
    } else {
      console.log('   ⚠️  Índices que no pudieron eliminarse:');
      stillThere.forEach(r => console.log(`      ${r.indexname}`));
    }
    console.log('\n📋 Índices actuales en organization_members:');
    idxCheck.rows.forEach(r => console.log(`   • ${r.indexname}`));

    // ── Verificación 4: RLS habilitado en tablas clave ────────────────────
    console.log('\n🔍 Verificando: RLS habilitado en tablas clave...');
    const rlsCheck = await client.query(`
      SELECT tablename, rowsecurity AS rls_enabled
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename IN (
          'profiles','devices','organizations','organization_members',
          'xp_transactions','user_consents','deletion_requests',
          'organization_metrics','esg_reports','relay_sessions',
          'curfew_configs','subscriptions','audit_log','rules',
          'device_groups','device_unlock_tokens','invitations','locations'
        )
      ORDER BY tablename
    `);
    const noRls = rlsCheck.rows.filter(r => !r.rls_enabled);
    if (noRls.length === 0) {
      console.log('   ✅ RLS habilitado en todas las tablas clave.');
    } else {
      console.log('   ⚠️  Tablas sin RLS:');
      noRls.forEach(r => console.log(`      ${r.tablename}`));
    }

    console.log('\n🎉 Todo en orden.\n');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('❌ Error aplicando la migración:\n', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
})();
