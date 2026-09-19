-- ============================================================================
-- -- MIGRACIÓN: Asegurar políticas RLS para xp_transactions
-- Fecha: 2026-07-27
-- Propósito:
-- --   Asegurar que la tabla xp_transactions tenga políticas RLS apropiadas
--   El reporte de salud indica que RLS está activado pero sin políticas
-- ============================================================================

-- Asegurar que RLS esté habilitado
-- ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;

-- Eliminar políticas existentes si las hay (para evitar duplicados)
-- DROP POLICY IF EXISTS "xp_transactions_select_own" ON public.xp_transactions;
-- DROP POLICY IF EXISTS "xp_transactions_insert_own" ON public.xp_transactions;
-- DROP POLICY IF EXISTS "xp_transactions_update_own" ON public.xp_transactions;

-- Política para SELECT: usuarios pueden ver sus propias transacciones
-- CREATE POLICY "xp_transactions_select_own" ON public.xp_transactions
--   FOR SELECT TO authenticated
--   USING (user_id = (SELECT auth.uid()) OR user_id = (current_setting('app.user_id'::text, true))::uuid);

-- Política para INSERT: usuarios pueden insertar sus propias transacciones
-- CREATE POLICY "xp_transactions_insert_own" ON public.xp_transactions
--   FOR INSERT TO authenticated
--   WITH CHECK (user_id = (SELECT auth.uid()) OR user_id = (current_setting('app.user_id'::text, true))::uuid);

-- Política para UPDATE: usuarios pueden actualizar sus propias transacciones
-- CREATE POLICY "xp_transactions_update_own" ON public.xp_transactions
--   FOR UPDATE TO authenticated
--   USING (user_id = (SELECT auth.uid()) OR user_id = (current_setting('app.user_id'::text, true))::uuid)
--   WITH CHECK (user_id = (SELECT auth.uid()) OR user_id = (current_setting('app.user_id'::text, true))::uuid);

-- ============================================================================
-- Verificación
-- ============================================================================
DO $$
BEGIN
--     RAISE NOTICE 'Migración completada: Políticas RLS para xp_transactions aseguradas';
END $$;
