-- =====================================================
-- Verificar el ID real del usuario test@byebut.com
-- =====================================================

-- Verificar en profiles
SELECT id, email, display_name FROM profiles WHERE email = 'test@byebut.com';

-- Verificar en auth.users
SELECT id, email FROM auth.users WHERE email = 'test@byebut.com';

-- Verificar todos los usuarios en profiles
SELECT id, email, display_name FROM profiles LIMIT 10;
