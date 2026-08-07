-- =====================================================
-- FUNCIÓN Y TRIGGER PARA AUTO-CREAR PROFILE
-- =====================================================

-- Eliminar trigger existente si existe
drop trigger if exists on_auth_user_created on auth.users;

-- Función actualizada que usa user_type de los metadatos
create or replace function handle_new_user()
returns trigger as $$
declare
  user_type_param text;
begin
  -- Obtener user_type de los metadatos, default 'family' si no existe
  user_type_param := coalesce(
    new.raw_user_meta_data->>'user_type',
    new.raw_user_meta_data->>'userType',
    'family'
  );
  
  insert into profiles (id, full_name, user_type)
  values (
    new.id, 
    new.raw_user_meta_data->>'full_name',
    user_type_param
  );
  return new;
end;
$$ language plpgsql security definer;

-- Trigger que llama a la función cuando se crea un usuario
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();

-- =====================================================
-- FUNCIÓN PARA ACTUALIZAR PROFILE DESDE EL FRONTEND
-- =====================================================

-- Función para actualizar el profile después del registro
create or replace function update_profile(user_id uuid, new_full_name text, new_user_type text)
returns void as $$
begin
  update profiles
  set 
    full_name = coalesce(new_full_name, full_name),
    user_type = coalesce(new_user_type, user_type)
  where id = user_id;
end;
$$ language plpgsql security definer;

-- =====================================================
-- NOTA DE USO
-- =====================================================
-- 
-- Para registrar un usuario con user_type específico desde el frontend:
-- 
-- const { data, error } = await supabase.auth.signUp({
--   email: 'user@example.com',
--   password: 'password',
--   options: {
--     data: {
--       full_name: 'Juan Pérez',
--       user_type: 'family' // o 'corporate'
--     }
--   }
-- });
-- 
-- El trigger automáticamente creará el profile con el user_type correcto.
