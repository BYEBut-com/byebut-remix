-- 046_check_auth_users.sql
-- Verificar usuarios existentes en auth.users

SELECT 
    'Auth Users' as check_type,
    id,
    email,
    created_at,
    last_sign_in_at,
    raw_user_meta_data
FROM auth.users
LIMIT 10;
