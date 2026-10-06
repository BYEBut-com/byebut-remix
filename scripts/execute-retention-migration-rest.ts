// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Script para ejecutar migración usando API REST de Supabase
 */

import { readFileSync } from 'fs';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRole) {
  console.error('❌ Missing Supabase credentials');
  process.exit(1);
}

const validatedSupabaseUrl: string = supabaseUrl;
const validatedSupabaseServiceRole: string = supabaseServiceRole;

async function executeMigration() {
  try {
    console.log('🚀 Ejecutando migración de retención de datos GDPR/LGPD via API REST...');
    
    // Leer el archivo SQL
    const sqlContent = readFileSync('./supabase/migrations/20260921000001_enhanced_data_retention_gdpr.sql', 'utf-8');
    
    // Intentar ejecutar usando el endpoint de SQL de Supabase
    const response = await fetch(`${validatedSupabaseUrl}/rest/v1/rpc/exec_sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': validatedSupabaseServiceRole,
        'Authorization': `Bearer ${validatedSupabaseServiceRole}`,
        'Prefer': 'return=representation'
      },
      body: JSON.stringify({
        query: sqlContent
      })
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Error ejecutando migración:', response.status, errorText);
      
      // Si falla, mostrar instrucciones manuales
      console.log('\n📝 Por favor ejecuta manualmente el SQL en:');
      console.log('https://app.supabase.com/project/bcnlkieshcjseyyqnrwx/sql/new');
      console.log('\n📋 Copia el contenido de: supabase/migrations/20260921000001_enhanced_data_retention_gdpr.sql');
      
      process.exit(1);
    }
    
    const result = await response.json();
    console.log('✅ Migración ejecutada exitosamente');
    console.log('📊 Resultado:', result);
    
  } catch (error) {
    console.error('❌ Error en ejecución:', error);
    process.exit(1);
  }
}

executeMigration();