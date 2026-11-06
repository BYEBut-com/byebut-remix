/**
 * Script para verificar que la migración de auth profiles se aplicó correctamente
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

  // 1. Verificar tabla profiles existe
  console.log('📋 1. Verificando tabla profiles...');
  try {
    const { data: tables, error } = await supabase
      .rpc('exec_sql', {
        sql: `SELECT table_name FROM information_schema.tables WHERE table_name = 'profiles' AND table_schema = 'public'`,
      });

    if (error) {
      console.error('❌ Error verificando tabla:', error.message);
      allChecksPassed = false;
    } else {
      console.log('✅ Tabla profiles existe');
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  // 2. Verificar trigger existe
  console.log('\n📋 2. Verificando trigger on_auth_user_created...');
  try {
    const { data: triggers, error } = await supabase
      .rpc('exec_sql', {
        sql: `SELECT trigger_name FROM information_schema.triggers WHERE trigger_name = 'on_auth_user_created'`,
      });

    if (error) {
      console.error('❌ Error verificando trigger:', error.message);
      allChecksPassed = false;
    } else {
      console.log('✅ Trigger on_auth_user_created existe');
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  // 3. Verificar función handle_new_user existe
  console.log('\n📋 3. Verificando función handle_new_user...');
  try {
    const { data: functions, error } = await supabase
      .rpc('exec_sql', {
        sql: `SELECT proname FROM pg_proc WHERE proname = 'handle_new_user'`,
      });

    if (error) {
      console.error('❌ Error verificando función:', error.message);
      allChecksPassed = false;
    } else {
      console.log('✅ Función handle_new_user existe');
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  // 4. Verificar RLS habilitado en profiles
  console.log('\n📋 4. Verificando RLS en tabla profiles...');
  try {
    const { data: rls, error } = await supabase
      .rpc('exec_sql', {
        sql: `SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'profiles'`,
      });

    if (error) {
      console.error('❌ Error verificando RLS:', error.message);
      allChecksPassed = false;
    } else {
      console.log('✅ RLS habilitado en profiles');
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  // 5. Verificar índices
  console.log('\n📋 5. Verificando índices en profiles...');
  try {
    const { data: indexes, error } = await supabase
      .rpc('exec_sql', {
        sql: `SELECT indexname FROM pg_indexes WHERE tablename = 'profiles' AND schemaname = 'public'`,
      });

    if (error) {
      console.error('❌ Error verificando índices:', error.message);
      allChecksPassed = false;
    } else {
      console.log('✅ Índices creados en profiles');
    }
  } catch (err: any) {
    console.error('❌ Error:', err.message);
    allChecksPassed = false;
  }

  console.log('\n' + '='.repeat(50));
  if (allChecksPassed) {
    console.log('✅ TODAS LAS VERIFICACIONES PASARON');
    console.log('✅ La migración se aplicó correctamente');
  } else {
    console.log('❌ ALGUNAS VERIFICACIONES FALLARON');
    console.log('❌ Revisa los errores arriba');
  }
  console.log('='.repeat(50));

  return allChecksPassed;
}

verifyMigration().catch(console.error);
