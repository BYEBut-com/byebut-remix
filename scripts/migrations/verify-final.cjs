'use strict';
require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();

  // ── 1. Políticas permisivas duplicadas del MISMO cmd específico ──────────
  // Verificamos solo las acciones explícitas (SELECT, INSERT, UPDATE, DELETE)
  // ya que FOR ALL intencionalmente genera múltiples entradas — eso es correcto.
  console.log('🔍 [1] Políticas permisivas con mismo cmd (SELECT/INSERT/UPDATE/DELETE)...');
  const dupPolicies = await client.query(`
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
  if (dupPolicies.rows.length === 0) {
    console.log('   ✅ Sin políticas permisivas redundantes.\n');
  } else {
    console.log('   ⚠️  Aún hay superposiciones (cmd expandido):');
    dupPolicies.rows.forEach(r => {
      const policies = Array.isArray(r.policies) ? r.policies.join(', ') : String(r.policies);
      console.log(`      ${r.tablename} [${r.effective_cmd}] (${r.cnt}): ${policies}`);
    });
    console.log('');
  }

  // ── 2. Políticas que usan auth.uid() SIN estar envuelto en SELECT ────────
  // Excluimos explícitamente el patrón correcto: (SELECT auth.uid())
  console.log('🔍 [2] Políticas con auth.uid() directo (falso positivo excluido)...');
  const badPolicies = await client.query(`
    SELECT tablename, policyname,
           CASE WHEN qual::text ~ 'auth\\.uid\\(\\)' AND qual::text !~ '\\(\\s*SELECT\\s+auth\\.uid\\(\\)\\s*\\)' THEN 'qual' END AS in_qual,
           CASE WHEN with_check::text ~ 'auth\\.uid\\(\\)' AND with_check::text !~ '\\(\\s*SELECT\\s+auth\\.uid\\(\\)\\s*\\)' THEN 'with_check' END AS in_check
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        (qual::text ~ 'auth\\.uid\\(\\)' AND qual::text !~ '\\(\\s*SELECT\\s+auth\\.uid\\(\\)\\s*\\)')
        OR
        (with_check::text ~ 'auth\\.uid\\(\\)' AND with_check::text !~ '\\(\\s*SELECT\\s+auth\\.uid\\(\\)\\s*\\)')
      )
    ORDER BY tablename, policyname
  `);
  if (badPolicies.rows.length === 0) {
    console.log('   ✅ Todas las políticas usan (SELECT auth.uid()) correctamente.\n');
  } else {
    console.log('   ⚠️  Políticas con auth.uid() directo pendientes:');
    badPolicies.rows.forEach(r =>
      console.log(`      ${r.tablename} → "${r.policyname}" [${[r.in_qual, r.in_check].filter(Boolean).join(', ')}]`)
    );
    console.log('');
  }

  // ── 3. Índices finales en organization_members ───────────────────────────
  console.log('🔍 [3] Índices en organization_members...');
  const idxCheck = await client.query(`
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'organization_members'
    ORDER BY indexname
  `);
  const gone = ['organization_members_org_id_idx','organization_members_user_id_idx'];
  const remain = idxCheck.rows.map(r => r.indexname);
  const stillDup = remain.filter(n => gone.includes(n));
  if (stillDup.length === 0) {
    console.log('   ✅ Sin índices duplicados.');
  } else {
    console.log('   ⚠️  Duplicados sin eliminar: ' + stillDup.join(', '));
  }
  remain.forEach(n => console.log(`      • ${n}`));
  console.log('');

  // ── 4. Constraint duplicada ───────────────────────────────────────────────
  console.log('🔍 [4] UNIQUE constraint redundante...');
  const conCheck = await client.query(`
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.organization_members'::regclass
      AND conname = 'organization_members_organization_id_user_id_key'
  `);
  console.log(conCheck.rows.length === 0
    ? '   ✅ Eliminada correctamente.\n'
    : '   ⚠️  Sigue existiendo.\n'
  );

  // ── 5. RLS en tablas clave ─────────────────────────────────────────────────
  console.log('🔍 [5] RLS en tablas clave...');
  const rlsCheck = await client.query(`
    SELECT tablename, rowsecurity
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
  const noRls = rlsCheck.rows.filter(r => !r.rowsecurity);
  rlsCheck.rows.forEach(r =>
    console.log(`   ${r.rowsecurity ? '✅' : '❌'} ${r.tablename}`)
  );
  if (noRls.length === 0) console.log('\n   ✅ RLS OK en todas las tablas.\n');

  client.release();
  await pool.end();
})();
