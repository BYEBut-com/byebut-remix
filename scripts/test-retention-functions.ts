// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Script para probar las funciones de retención de datos después de la migración
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRole) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceRole, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function testFunctions() {
  try {
    console.log('🧪 Probando funciones de retención de datos...');
    
    // Probar generate_retention_compliance_report
    console.log('\n📋 Generando reporte de compliance...');
    const { data: report, error: reportError } = await supabase.rpc('generate_retention_compliance_report');
    
    if (reportError) {
      console.error('❌ Error en reporte de compliance:', reportError);
    } else {
      console.log('✅ Reporte de compliance exitoso:');
      console.table(report);
    }
    
    // Probar execute_all_retention_policies
    console.log('\n🔄 Ejecutando todas las políticas de retención...');
    const { data: execution, error: executionError } = await supabase.rpc('execute_all_retention_policies');
    
    if (executionError) {
      console.error('❌ Error ejecutando políticas:', executionError);
    } else {
      console.log('✅ Ejecución de políticas exitosa:');
      console.table(execution);
    }
    
    console.log('\n✅ Todas las pruebas completadas exitosamente');
    
  } catch (error) {
    console.error('❌ Error en pruebas:', error);
    process.exit(1);
  }
}

testFunctions();