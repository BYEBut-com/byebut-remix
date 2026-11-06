/**
 * Script simple para verificar que la migración de auth profiles se aplicó correctamente
 * Intenta hacer queries directas a la tabla profiles
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('❌ Error: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son requeridos');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
  db: {
    schema: 'public',
  },
});

async function verifyMigration() {
  console.log('🔍 Verificando migración de auth profiles...\n');

  let allChecksPassed = true;

  // 1. Intentar consultar la tabla profiles
  console.log('📋 1. Verificando tabla profiles...');
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .limit(1);

    if (error) {
      console.error('❌ Error consultando tabla profiles:', error.message);
      console.error('   Código:', error.code);
      console.error('   Detalles:', error.details);
      allChecksPassed = false;
    } else {
      console.log('✅ Tabla profiles existe y es accesible');
      console.log(`   Registros encontrados: ${data.length}`);
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  // 2. Intentar insertar un registro de prueba
  console.log('\n📋 2. Verificando permisos de inserción...');
  const testUserId = '00000000-0000-0000-0000-000000000000';
  try {
    const { data, error } = await supabase
      .from('profiles')
      .insert({
        id: testUserId,
        email: 'test@example.com',
        display_name: 'Test User',
        user_type: 'family',
      })
      .select();

    if (error) {
      console.error('❌ Error insertando en profiles:', error.message);
      console.error('   Código:', error.code);
      allChecksPassed = false;
    } else {
      console.log('✅ Permisos de inserción funcionan');
      console.log('   Registro de prueba insertado');

      // Limpiar el registro de prueba
      await supabase.from('profiles').delete().eq('id', testUserId);
      console.log('   Registro de prueba eliminado');
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  console.log('\n' + '='.repeat(50));
  if (allChecksPassed) {
    console.log('✅ TODAS LAS VERIFICACIONES PASARON');
    console.log('✅ La migración se aplicó correctamente');
    console.log('');
    console.log('🎯 Ahora puedes probar el auth signup endpoint');
  } else {
    console.log('❌ ALGUNAS VERIFICACIONES FALLARON');
    console.log('❌ Revisa los errores arriba');
  }
  console.log('='.repeat(50));

  return allChecksPassed;
}

verifyMigration().catch(console.error);
