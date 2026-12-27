'use strict';
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  let allGood = true;

  // ── 1. Políticas permisivas duplicadas ───────────────────────────────────
  console.log('🔍 [1] Políticas permisivas duplicadas...');
  const dupPolicies = await client.query(`
    SELECT tablename, cmd, COUNT(*) AS policy_count, array_agg(policyname ORDER BY policyname) AS policies
    FROM pg_policies
    WHERE schemaname = 'public' AND permissive = 'PERMISSIVE'
    GROUP BY tablename, cmd
    HAVING COUNT(*) > 1
    ORDER BY tablename, cmd
  `);
  if (dupPolicies.rows.length === 0) {
    console.log('   ✅ Sin políticas permisivas duplicadas.\n');
  } else {
    allGood = false;
    console.log('   ⚠️  Múltiples políticas permisivas restantes:');
    dupPolicies.rows.forEach(r => {
      const policies = Array.isArray(r.policies) ? r.policies.join(', ') : String(r.policies);
      console.log(`      ${r.tablename} [${r.cmd}] (${r.policy_count}): ${policies}`);
    });
    console.log('');
  }

  // ── 2. Políticas con auth.uid() sin SELECT ───────────────────────────────
  console.log('🔍 [2] Políticas que aún usan auth.uid() directo (sin SELECT)...');
  const badPolicies = await client.query(`
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        (qual::text ~ 'auth\\.uid\\(\\)' AND qual::text !~ '\\(SELECT auth\\.uid\\(\\)\\)')
        OR
        (with_check::text ~ 'auth\\.uid\\(\\)' AND with_check::text !~ '\\(SELECT auth\\.uid\\(\\)\\)')
      )
  `);
  if (badPolicies.rows.length === 0) {
    console.log('   ✅ Todas las políticas usan (SELECT auth.uid()).\n');
  } else {
    allGood = false;
    console.log('   ⚠️  Políticas con auth.uid() directo:');
    badPolicies.rows.forEach(r => console.log(`      ${r.tablename} → "${r.policyname}"`));
    console.log('');
  }

  // ── 3. Índices duplicados eliminados ─────────────────────────────────────
  console.log('🔍 [3] Índices en organization_members...');
  const idxCheck = await client.query(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'organization_members'
    ORDER BY indexname
  `);
  const shouldBeGone = [
    'organization_members_org_id_idx',
    'organization_members_user_id_idx',
  ];
  const stillThere = idxCheck.rows.filter(r => shouldBeGone.includes(r.indexname));
  if (stillThere.length === 0) {
    console.log('   ✅ Índices duplicados eliminados.');
  } else {
    allGood = false;
    console.log('   ⚠️  Índices que no se eliminaron:');
    stillThere.forEach(r => console.log(`      ${r.indexname}`));
  }
  console.log('   📋 Índices actuales:');
  idxCheck.rows.forEach(r => console.log(`      • ${r.indexname}`));
  console.log('');

  // ── 4. UNIQUE constraint duplicada eliminada ──────────────────────────────
  console.log('🔍 [4] UNIQUE constraint duplicada...');
  const conCheck = await client.query(`
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.organization_members'::regclass
      AND conname = 'organization_members_organization_id_user_id_key'
  `);
  if (conCheck.rows.length === 0) {
    console.log('   ✅ UNIQUE constraint duplicada eliminada.\n');
  } else {
    allGood = false;
    console.log('   ⚠️  organization_members_organization_id_user_id_key sigue existiendo.\n');
  }

  // ── 5. RLS habilitado en tablas clave ─────────────────────────────────────
  console.log('🔍 [5] RLS habilitado en tablas clave...');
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
    console.log('   ✅ RLS habilitado en todas las tablas clave.\n');
  } else {
    allGood = false;
    console.log('   ⚠️  Tablas sin RLS:');
    noRls.forEach(r => console.log(`      ${r.tablename}`));
    console.log('');
  }
  // Show full table
  rlsCheck.rows.forEach(r =>
    console.log(`      ${r.rls_enabled ? '✅' : '❌'} ${r.tablename}`)
  );

  console.log('');
  console.log(allGood ? '🎉 Todo OK. Migración verificada correctamente.' : '⚠️  Hay advertencias — revisar arriba.');

  client.release();
  await pool.end();
})();
