-- 048_fix_curfew_configs_fk.sql
-- Corregir foreign key de curfew_configs para que apunte a profiles

-- Eliminar el foreign key incorrecto
ALTER TABLE curfew_configs DROP CONSTRAINT IF EXISTS curfew_configs_user_id_fkey;

-- Crear el foreign key correcto apuntando a profiles
ALTER TABLE curfew_configs 
ADD CONSTRAINT curfew_configs_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- Hacer lo mismo para otras tablas que tienen el mismo problema
ALTER TABLE audit_log DROP CONSTRAINT IF EXISTS audit_log_user_id_fkey;
ALTER TABLE audit_log 
ADD CONSTRAINT audit_log_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE relay_sessions DROP CONSTRAINT IF EXISTS relay_sessions_owner_user_id_fkey;
ALTER TABLE relay_sessions 
ADD CONSTRAINT relay_sessions_owner_user_id_fkey 
FOREIGN KEY (owner_user_id) REFERENCES profiles(id) ON DELETE CASCADE;

ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_user_id_fkey;
ALTER TABLE subscriptions 
ADD CONSTRAINT subscriptions_user_id_fkey 
FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
