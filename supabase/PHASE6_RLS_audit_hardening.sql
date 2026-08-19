-- =============================================================================
-- FASE 6: AUDITAR RLS POLICIES - CIERRE DE BRECHAS DE SEGURIDAD
-- =============================================================================
-- Detectar y reparar policies inseguras, especialmente app.user_id
-- =============================================================================

BEGIN;

\echo '=== FASE 6: RLS Policy Audit & Hardening ==='

-- =============================================================================
-- 1. DETECTAR POLICIES CON app.user_id (RIESGO)
-- =============================================================================

\echo '--- Riesgosas: Policies usando app.user_id ---'

SELECT 
  schemaname,
  tablename,
  policyname,
  qual,
  with_check
FROM pg_policies
WHERE (qual LIKE '%app.user_id%' OR with_check LIKE '%app.user_id%')
ORDER BY tablename, policyname;

-- =============================================================================
-- 2. RECOMENDACIÓN: REEMPLAZAR app.user_id CON auth.uid()
-- =============================================================================

-- RIESGOS DE app.user_id:
-- 1. Si se seta desde client-side: Privilege escalation
-- 2. Si se seta desde JWT claims: Depende de validación correcta
-- 3. Si se seta desde middleware: OK, pero menos seguro que auth.uid()

-- SOLUCIÓN: Reemplazar con auth.uid() cuando sea posible

\echo '--- Audit: Verificar dónde se seta app.user_id ---'
\echo 'ACCIÓN: Buscar en tu código:';
\echo '  - await supabaseClient.rpc(...) with app.user_id';
\echo '  - currentSetting(''app.user_id'')';
\echo '  - set_config(''app.user_id'', ...)';

-- =============================================================================
-- 3. VERIFICAR COVERAGE DE RLS (Tablas sin policies)
-- =============================================================================

\echo '--- Tablas SIN RLS policies (riesgo: data leak) ---'

SELECT t.tablename
FROM pg_tables t
WHERE t.schemaname = 'public'
  AND NOT EXISTS (
    SELECT 1 FROM pg_policies p WHERE p.tablename = t.tablename
  )
ORDER BY t.tablename;

-- =============================================================================
-- 4. HARDENING: Agregar policies a tablas sensibles sin cobertura
-- =============================================================================

-- OPCIÓN A: Permitir SOLO SELECT a datos propios (ejemplo para dunning_states)
-- Descomenta según necesidad:

-- ALTER TABLE dunning_states ENABLE ROW LEVEL SECURITY;
-- 
-- CREATE POLICY dunning_states_owner_select ON dunning_states
--   FOR SELECT TO authenticated
--   USING (user_id = auth.uid());
-- 
-- CREATE POLICY dunning_states_owner_update ON dunning_states
--   FOR UPDATE TO authenticated
--   USING (user_id = auth.uid());

-- =============================================================================
-- 5. HARDENING: Reemplazar app.user_id CON auth.uid() en policies existentes
-- =============================================================================

-- ⚠️ CUIDADO: Esto puede romper funcionalidad si tu app confía en app.user_id
-- Preferir: Actualizar tu aplicación a usar auth.uid()

\echo '--- MANUAL TASK: Reemplazar app.user_id policies ---'
\echo 'Para cada policy con app.user_id:';
\echo '  1. Crear nueva policy con auth.uid()';
\echo '  2. Testear en staging';
\echo '  3. Eliminar policy antigua';
\echo '  4. Validar en producción';

-- Ejemplo (descomenta para ejecutar):
-- 
-- -- Device Unlock Tokens: Cambiar a auth.uid()
-- DROP POLICY IF EXISTS "Users can view relevant unlock tokens" ON device_unlock_tokens;
-- 
-- CREATE POLICY "device_unlock_tokens_user_select" ON device_unlock_tokens
--   FOR SELECT TO public
--   USING (
--     device_id IN (
--       SELECT id::text FROM devices 
--       WHERE owner_id = auth.uid()
--     )
--   );

-- =============================================================================
-- 6. VERIFICAR POLICIES SUPER ABIERTAS
-- =============================================================================

\echo '--- Policies MUY ABIERTAS (potential data leak) ---'

SELECT 
  schemaname,
  tablename,
  policyname,
  qual,
  with_check,
  cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND (qual = 'true' OR with_check = 'true' OR cmd = 'ALL')
  AND policyname NOT LIKE '%admin%'
ORDER BY tablename, policyname;

-- =============================================================================
-- 7. TESTING RLS (Después de cambios)
-- =============================================================================

\echo '=== TESTING RLS POLICIES ==='
\echo 'Ejecutar como usuario autenticado (no superuser):';
\echo '';
\echo '-- Simular usuario X';
\echo 'SET app.user_id = ''00000000-0000-0000-0000-000000000001'';';
\echo 'SELECT * FROM profiles WHERE id = auth.uid();  -- Debería retornar 1 row';
\echo '';
\echo '-- Intentar acceder a otro usuario';
\echo 'SET app.user_id = ''00000000-0000-0000-0000-000000000002'';';
\echo 'SELECT * FROM profiles WHERE id = ''00000000-0000-0000-0000-000000000001'';';
\echo '-- Debería retornar 0 rows (RLS blocked)';

-- =============================================================================
-- 8. DOCUMENTAR DECISIONES DE SEGURIDAD
-- =============================================================================

\echo '=== SECURITY DECISION MATRIX ==='

-- Crear tabla de decisiones si no existe:
CREATE TABLE IF NOT EXISTS rls_security_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name VARCHAR NOT NULL,
  policy_name VARCHAR NOT NULL,
  security_level VARCHAR NOT NULL, -- 'public', 'authenticated', 'owner', 'organization', 'admin'
  uses_auth_uid BOOLEAN,
  uses_app_user_id BOOLEAN,
  reasoning TEXT,
  approved_at TIMESTAMPTZ,
  approved_by VARCHAR,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO rls_security_decisions (table_name, policy_name, security_level, uses_auth_uid, uses_app_user_id, reasoning)
VALUES 
  ('profiles', 'Profiles are viewable by owner', 'owner', true, false, 'Users can only see own profile'),
  ('devices', 'Family users manage own devices', 'owner', true, false, 'Owner or org member can access'),
  ('organizations', 'Members can view their organizations', 'organization', true, false, 'Must be org member or owner'),
  ('relay_sessions', 'relay_sessions_select_own', 'owner', true, true, '⚠️ NEEDS MIGRATION: app.user_id security risk');

\echo '--- Security Decisions Logged ---'
SELECT * FROM rls_security_decisions ORDER BY table_name, policy_name;

COMMIT;

\echo '=== FASE 6 CHECKLIST ===';
\echo '[?] Identificadas policies con app.user_id';
\echo '[?] Documentadas tablas sin RLS coverage';
\echo '[?] Auditadas policies super abiertas';
\echo '[?] ACCIÓN REQUERIDA: Migrar app.user_id → auth.uid()';
\echo '[?] ACCIÓN REQUERIDA: Agregar RLS a tablas nuevas';
