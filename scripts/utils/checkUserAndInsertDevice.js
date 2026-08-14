import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('Faltan credenciales de Supabase');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  db: { schema: 'public' },
});

async function main() {
  try {
    console.log('1. Verificando usuario en profiles...');
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, email, display_name')
      .eq('email', 'test@byebut.com');

    if (profilesError) {
      console.error('Error en profiles:', profilesError);
    } else {
      console.log('Profiles:', profiles);
    }

    console.log('\n2. Verificando usuario en auth.users (via admin)...');
    const { data: authUsers, error: authError } = await supabase.auth.admin.listUsers();
    if (authError) {
      console.error('Error en auth.users:', authError);
    } else {
      const testUser = authUsers.users.find(u => u.email === 'test@byebut.com');
      console.log('Auth user:', testUser ? { id: testUser.id, email: testUser.email } : 'No encontrado');
    }

    console.log('\n3. Insertando manualmente en profiles si no existe...');
    if (profiles && profiles.length > 0) {
      console.log('Usuario ya existe en profiles, ID:', profiles[0].id);
      const userId = profiles[0].id;

      console.log('\n4. Insertando dispositivo...');
      const { data: device, error: deviceError } = await supabase
        .from('devices')
        .insert({
          owner_id: userId,
          device_id: 'ipad-mateo-001',
          device_name: 'iPad de Mateo',
          device_type: 'ios',
          is_active: true,
        })
        .select();

      if (deviceError) {
        console.error('Error insertando dispositivo:', deviceError);
      } else {
        console.log('Dispositivo insertado:', device);
      }
    } else {
      console.log('Usuario no encontrado en profiles. Creando...');
      // Necesitamos el ID de auth.users primero
      const { data: authData } = await supabase.auth.admin.listUsers();
      const authUser = authData.users.find(u => u.email === 'test@byebut.com');
      
      if (authUser) {
        const { data: newProfile, error: insertError } = await supabase
          .from('profiles')
          .insert({
            id: authUser.id,
            email: authUser.email,
            display_name: authUser.user_metadata?.full_name || authUser.email.split('@')[0],
            user_type: authUser.user_metadata?.user_type || 'family',
          })
          .select();

        if (insertError) {
          console.error('Error creando profile:', insertError);
        } else {
          console.log('Profile creado:', newProfile);
          
          // Ahora insertar dispositivo
          const { data: device, error: deviceError } = await supabase
            .from('devices')
            .insert({
              owner_id: authUser.id,
              device_id: 'ipad-mateo-001',
              device_name: 'iPad de Mateo',
              device_type: 'ios',
              is_active: true,
            })
            .select();

          if (deviceError) {
            console.error('Error insertando dispositivo:', deviceError);
          } else {
            console.log('Dispositivo insertado:', device);
          }
        }
      }
    }

  } catch (error) {
    console.error('Error general:', error);
  }
}

main();
