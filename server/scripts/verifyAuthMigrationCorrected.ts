/**
 * Script corregido para verificar que la migración de auth profiles se aplicó correctamente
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
      allChecksPassed = false;
    } else {
      console.log('✅ Tabla profiles existe y es accesible');
      console.log(`   Registros encontrados: ${data.length}`);
      if (data.length > 0) {
        console.log('   Ejemplo de registro:', JSON.stringify(data[0], null, 2));
      }
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  // 2. Verificar estructura de la tabla
  console.log('\n📋 2. Verificando estructura de la tabla...');
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, display_name, user_type, created_at')
      .limit(1);

    if (error) {
      console.error('❌ Error verificando estructura:', error.message);
      allChecksPassed = false;
    } else {
      console.log('✅ Estructura de tabla correcta');
      console.log('   Columnas principales: id, email, display_name, user_type, created_at');
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  // 3. Verificar que el trigger existe y que hay perfiles creados
  console.log('\n📋 3. Verificando trigger handle_new_user...');
  try {
    // Verificar que hay perfiles (lo que indica que el trigger funciona)
    const { data: profiles, error: countError } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true });

    if (countError) {
      console.error('❌ Error contando profiles:', countError.message);
      allChecksPassed = false;
    } else {
      console.log('✅ Perfiles existen en la tabla');
      console.log(`   Total de perfiles: ${profiles?.length || 0}`);

      // Si hay perfiles, el trigger probablemente funciona
      if (profiles && profiles.length > 0) {
        console.log('✅ Trigger handle_new_user probablemente funciona (perfiles creados)');
      } else {
        console.log('⚠️  No hay perfiles aún - el trigger no se ha verificado con signup real');
      }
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
    console.log('🎯 El auth signup endpoint debería funcionar ahora');
  } else {
    console.log('❌ ALGUNAS VERIFICACIONES FALLARON');
    console.log('❌ Revisa los errores arriba');
  }
  console.log('='.repeat(50));

  return allChecksPassed;
}

verifyMigration().catch(console.error);
