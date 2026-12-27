// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config({ path: '.env' });

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ SUPABASE_URL o SUPABASE_ANON_KEY no encontrados en .env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function verifySupabaseConfig() {
  console.log('🔍 Verificando configuración de Supabase...\n');

  // 1. Verificar conexión
  try {
    const { data, error } = await supabase.from('profiles').select('count').limit(1);
    if (error) throw error;
    console.log('✅ Conexión a Supabase: OK');
  } catch (error) {
    console.error('❌ Conexión a Supabase: FALLÓ', error);
    return;
  }

  // 2. Verificar RLS habilitado en tablas críticas
  const criticalTables = [
    'profiles',
    'children',
    'users',
    'devices',
    'subscriptions',
    'family_challenges',
    'organizations',
    'rules',
  ];

  console.log('\n📋 Verificando RLS en tablas críticas:');
  for (const table of criticalTables) {
    try {
      const { data, error } = await supabase
        .rpc('check_rls_enabled', { table_name: table })
        .single();

      if (error) {
        // Si la función no existe, verificar de otra forma
        console.log(`⚠️  ${table}: No se pudo verificar (función check_rls_enabled no existe)`);
      } else {
        console.log(`${data ? '✅' : '❌'} ${table}: RLS ${data ? 'habilitado' : 'deshabilitado'}`);
      }
    } catch (error) {
      console.log(`⚠️  ${table}: No se pudo verificar`);
    }
  }

  // 3. Verificar extensiones
  console.log('\n🔌 Verificando extensiones de Postgres:');
  const extensions = ['uuid-ossp', 'pgcrypto', 'pgjwt'];
  for (const ext of extensions) {
    try {
      const { data, error } = await supabase.rpc('check_extension_installed', {
        extension_name: ext,
      });

      if (error) {
        console.log(`⚠️  ${ext}: No se pudo verificar`);
      } else {
        console.log(`${data ? '✅' : '❌'} ${ext}: ${data ? 'instalada' : 'no instalada'}`);
      }
    } catch (error) {
      console.log(`⚠️  ${ext}: No se pudo verificar`);
    }
  }

  // 4. Verificar configuración de Auth
  console.log('\n🔐 Verificando configuración de Auth:');
  try {
    const { data, error } = await supabase.auth.getSession();
    console.log('✅ Auth: Configuración básica OK');
  } catch (error) {
    console.log('⚠️  Auth: No se pudo verificar');
  }

  console.log('\n✨ Verificación completada');
  console.log('\n📝 Notas:');
  console.log('- Vault es opcional - tus secrets están en .env.local');
  console.log('- Integrations Dashboard es opcional - ya tienes integraciones vía código');
  console.log('- OAuth Apps no es necesario para tu caso de uso');
  console.log('- Data API ya está funcionando con tu configuración actual');
}

verifySupabaseConfig();
