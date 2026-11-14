-- =====================================================
-- REMOCIÓN DE VISTA INSEGURA public.users
-- =====================================================
-- Fecha: 2026-08-05
-- Problema: La vista public.users exponía datos de auth.users
--           con permisos inseguros (SECURITY DEFINER + acceso anon)
-- 
-- Solución: 
--   1. Eliminar la vista public.users (legacy)
--   2. Eliminar el trigger handle_new_user que intenta insertar en tabla inexistente
--   3. Código ya migrado a usar profiles en lugar de users
-- =====================================================

-- 1. Eliminar la vista insegura
DROP VIEW IF EXISTS public.users CASCADE;

-- 2. Eliminar el trigger obsoleto que intenta insertar en 'users' (tabla renombrada a users_backup)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- 3. Eliminar la función del trigger
DROP FUNCTION IF EXISTS public.handle_new_user();

COMMENT ON SCHEMA public IS
  'Aplicación removió vista public.users (legacy). Usar profiles para datos de usuario. '
  'Auth.users maneja autenticación en Supabase Auth.';
