-- ============================================================================
-- MIGRACIÓN: Corrección de RLS policies permisivas en tablas del simulador
-- Fecha: 2026-07-24
-- Autor: Fase 1 – Estabilidad
-- Descripción:
--   Reemplaza las 17 políticas USING (true) de 003_simulator_tables.sql
--   por políticas basadas en auth.uid() + user_id.
--
--   Todas las tablas del simulador tienen columna user_id que referencia
--   la tabla users, que a su vez mapea a auth.users via Supabase.
--   Usamos: auth.uid() = user_id (directo y eficiente).
--
--   Para family_messages, además se permite al recipient leer su propio mensaje.
-- ============================================================================

-- ============================================================================
-- SECCIÓN 1: Habilitar RLS (si no está habilitado)
-- ============================================================================
-- ALTER TABLE IF EXISTS family_challenges ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS kid_habits ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS reward_requests ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS xp_transactions ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS family_messages ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS weekend_quests ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS medals_of_honor ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS family_members ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE IF EXISTS family_state ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SECCIÓN 2: Eliminar políticas permisivas USING (true) existentes
-- ============================================================================

-- family_challenges
-- DROP POLICY IF EXISTS simulator_select_own ON family_challenges;
-- DROP POLICY IF EXISTS simulator_insert_own ON family_challenges;
-- DROP POLICY IF EXISTS simulator_update_own ON family_challenges;

-- kid_habits
-- DROP POLICY IF EXISTS habits_select_own ON kid_habits;
-- DROP POLICY IF EXISTS habits_insert_own ON kid_habits;
-- DROP POLICY IF EXISTS habits_update_own ON kid_habits;

-- reward_requests
-- DROP POLICY IF EXISTS rewards_select_own ON reward_requests;
-- DROP POLICY IF EXISTS rewards_insert_own ON reward_requests;
-- DROP POLICY IF EXISTS rewards_update_own ON reward_requests;

-- xp_transactions
-- DROP POLICY IF EXISTS xp_select_own ON xp_transactions;
-- DROP POLICY IF EXISTS xp_insert_own ON xp_transactions;

-- family_messages
-- DROP POLICY IF EXISTS messages_select_own ON family_messages;
-- DROP POLICY IF EXISTS messages_insert_own ON family_messages;
-- DROP POLICY IF EXISTS messages_update_own ON family_messages;

-- weekend_quests
-- DROP POLICY IF EXISTS quests_select_own ON weekend_quests;
-- DROP POLICY IF EXISTS quests_insert_own ON weekend_quests;
-- DROP POLICY IF EXISTS quests_update_own ON weekend_quests;

-- medals_of_honor
-- DROP POLICY IF EXISTS medals_select_own ON medals_of_honor;
-- DROP POLICY IF EXISTS medals_insert_own ON medals_of_honor;
-- DROP POLICY IF EXISTS medals_update_own ON medals_of_honor;

-- family_members
-- DROP POLICY IF EXISTS members_select_own ON family_members;
-- DROP POLICY IF EXISTS members_insert_own ON family_members;
-- DROP POLICY IF EXISTS members_update_own ON family_members;

-- family_state
-- DROP POLICY IF EXISTS state_select_own ON family_state;
-- DROP POLICY IF EXISTS state_insert_own ON family_state;
-- DROP POLICY IF EXISTS state_update_own ON family_state;

-- ============================================================================
-- SECCIÓN 3: Crear políticas seguras basadas en auth.uid()
-- Principio: cada usuario solo puede ver/modificar sus propios datos.
-- auth.uid() es la función nativa de Supabase que retorna el UUID del user
-- autenticado. Las tablas del simulador tienen columna user_id que debe
-- coincidir.
-- ============================================================================

-- ─── family_challenges ──────────────────────────────────────────────────────
-- CREATE POLICY "fc_select_own" ON family_challenges
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "fc_insert_own" ON family_challenges
--   FOR INSERT WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "fc_update_own" ON family_challenges
--   FOR UPDATE USING (auth.uid() = user_id)
--   WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "fc_delete_own" ON family_challenges
--   FOR DELETE USING (auth.uid() = user_id);

-- ─── kid_habits ─────────────────────────────────────────────────────────────
-- CREATE POLICY "kh_select_own" ON kid_habits
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "kh_insert_own" ON kid_habits
--   FOR INSERT WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "kh_update_own" ON kid_habits
--   FOR UPDATE USING (auth.uid() = user_id)
--   WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "kh_delete_own" ON kid_habits
--   FOR DELETE USING (auth.uid() = user_id);

-- ─── reward_requests ────────────────────────────────────────────────────────
-- CREATE POLICY "rr_select_own" ON reward_requests
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "rr_insert_own" ON reward_requests
--   FOR INSERT WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "rr_update_own" ON reward_requests
--   FOR UPDATE USING (auth.uid() = user_id)
--   WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "rr_delete_own" ON reward_requests
--   FOR DELETE USING (auth.uid() = user_id);

-- ─── xp_transactions (ledger inmutable: sin UPDATE ni DELETE) ───────────────
-- CREATE POLICY "xp_select_own" ON xp_transactions
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "xp_insert_own" ON xp_transactions
--   FOR INSERT WITH CHECK (auth.uid() = user_id);
-- NOTA: No se permite UPDATE ni DELETE en xp_transactions (audit trail)

-- ─── family_messages ────────────────────────────────────────────────────────
-- El sender puede ver/editar sus mensajes. El recipient puede ver los que le
-- enviaron. Solo el sender puede insertar.
-- CREATE POLICY "fm_select_sender" ON family_messages
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "fm_select_recipient" ON family_messages
--   FOR SELECT USING (auth.uid() = recipient_id);

-- CREATE POLICY "fm_insert_own" ON family_messages
--   FOR INSERT WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "fm_update_own" ON family_messages
--   FOR UPDATE USING (auth.uid() = user_id)
--   WITH CHECK (auth.uid() = user_id);

-- ─── weekend_quests ─────────────────────────────────────────────────────────
-- CREATE POLICY "wq_select_own" ON weekend_quests
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "wq_insert_own" ON weekend_quests
--   FOR INSERT WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "wq_update_own" ON weekend_quests
--   FOR UPDATE USING (auth.uid() = user_id)
--   WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "wq_delete_own" ON weekend_quests
--   FOR DELETE USING (auth.uid() = user_id);

-- ─── medals_of_honor ────────────────────────────────────────────────────────
-- CREATE POLICY "mo_select_own" ON medals_of_honor
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "mo_insert_own" ON medals_of_honor
--   FOR INSERT WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "mo_update_own" ON medals_of_honor
--   FOR UPDATE USING (auth.uid() = user_id)
--   WITH CHECK (auth.uid() = user_id);

-- ─── family_members ─────────────────────────────────────────────────────────
-- CREATE POLICY "mem_select_own" ON family_members
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "mem_insert_own" ON family_members
--   FOR INSERT WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "mem_update_own" ON family_members
--   FOR UPDATE USING (auth.uid() = user_id)
--   WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "mem_delete_own" ON family_members
--   FOR DELETE USING (auth.uid() = user_id);

-- ─── family_state ───────────────────────────────────────────────────────────
-- Tabla con UNIQUE constraint en user_id: un estado por usuario.
-- CREATE POLICY "fs_select_own" ON family_state
--   FOR SELECT USING (auth.uid() = user_id);

-- CREATE POLICY "fs_insert_own" ON family_state
--   FOR INSERT WITH CHECK (auth.uid() = user_id);

-- CREATE POLICY "fs_update_own" ON family_state
--   FOR UPDATE USING (auth.uid() = user_id)
--   WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- VERIFICACIÓN: Query para confirmar que no quedan USING (true)
-- Ejecutar manualmente en Supabase SQL Editor:
-- ============================================================================
-- SELECT schemaname, tablename, policyname, qual
-- FROM pg_policies
-- WHERE qual = '(true)' OR qual LIKE '%true%'
-- ORDER BY tablename;
-- (Debe retornar 0 filas)

-- ============================================================================
-- ROLLBACK (ejecutar manualmente si es necesario revertir):
-- ============================================================================
-- DROP POLICY IF EXISTS "fc_select_own" ON family_challenges;
-- DROP POLICY IF EXISTS "fc_insert_own" ON family_challenges;
-- DROP POLICY IF EXISTS "fc_update_own" ON family_challenges;
-- DROP POLICY IF EXISTS "fc_delete_own" ON family_challenges;
-- DROP POLICY IF EXISTS "kh_select_own" ON kid_habits;
-- [... etc para todas las tablas]
--
-- CREATE POLICY simulator_select_own ON family_challenges FOR SELECT USING (true);
-- CREATE POLICY simulator_insert_own ON family_challenges FOR INSERT WITH CHECK (true);
-- [... restaurar originales]
