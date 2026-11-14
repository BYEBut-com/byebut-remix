-- 042_cleanup_users_table.sql
-- Limpiar la tabla users corrupta y usar exclusivamente auth.users de Supabase

-- Renombrar la tabla users corrupta a users_backup
ALTER TABLE IF EXISTS users RENAME TO users_backup;

-- Crear una vista users que apunte a auth.users para compatibilidad
-- Esto mantiene la compatibilidad con código existente que consulta la tabla users
CREATE OR REPLACE VIEW users AS
SELECT 
    id,
    email,
    aud,
    encrypted_password,
    email_confirmed_at,
    last_sign_in_at,
    raw_app_meta_data,
    raw_user_meta_data,
    is_super_admin,
    created_at,
    updated_at,
    phone,
    phone_confirmed_at,
    phone_change,
    phone_change_token,
    phone_change_sent_at,
    confirmed_at,
    email_change_token_new,
    email_change,
    email_change_sent_at,
    email_change_token_current,
    email_change_confirm_status,
    banned_until,
    reauthentication_token,
    reauthentication_sent_at,
    is_sso_user,
    deleted_at,
    is_anonymous
FROM auth.users;

COMMENT ON VIEW users IS 'Vista de compatibilidad que apunta a auth.users de Supabase';
