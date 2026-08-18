/**
 * ByeBut - Ejecutar SQL directamente en Supabase
 * 
 * Este script ejecuta el SQL usando la API REST de Supabase
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// SECURITY: All credentials from environment variables (Railway secrets)
// NEVER hardcode secrets in code
const supabaseUrl = process.env.SUPABASE_URL || 'https://mkshoaosrtjhsxvwskxe.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseKey) {
  throw new Error('SUPABASE_SERVICE_ROLE_KEY environment variable is required (set in Railway secrets)');
}

async function executeSQL() {
  console.log('🌍 Ejecutando SQL directamente en Supabase...');
  
  try {
    // Leer el archivo SQL
    const schemaPath = join(__dirname, '../../migrations/carbon_engine_schema.sql');
    const schemaSQL = readFileSync(schemaPath, 'utf-8');
    
    console.log('📄 Schema SQL cargado correctamente');
    console.log(`📊 Tamaño del SQL: ${schemaSQL.length} caracteres`);
    
    // Usar el endpoint de SQL de Supabase
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': supabaseKey,
        'Authorization': `Bearer ${supabaseKey}`,
        'Prefer': 'return=minimal'
      },
      body: JSON.stringify({ sql: schemaSQL })
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Error ejecutando SQL:', response.status, response.statusText);
      console.error('Detalle:', errorText);
      
      // Intentar método alternativo: ejecutar statement por statement
      console.log('\n🔄 Intentando método alternativo...');
      return executeStatementByStatement(schemaSQL);
    }
    
    console.log('✅ Migración completada exitosamente');
    
  } catch (error) {
    console.error('❌ Error crítico:', error);
  }
}

async function executeStatementByStatement(sql: string) {
  // Dividir el SQL en statements individuales
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0 && !s.startsWith('--') && !s.startsWith('/*'));
  
  console.log(`🔍 ${statements.length} statements identificados`);
  
  let successCount = 0;
  let errorCount = 0;
  
  for (let i = 0; i < statements.length; i++) {
    const statement = statements[i];
    
    try {
      const response = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': supabaseKey,
          'Authorization': `Bearer ${supabaseKey}`,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({ sql: statement })
      });
      
      if (response.ok) {
        successCount++;
        console.log(`✅ Statement ${i + 1}/${statements.length}: OK`);
      } else {
        errorCount++;
        const errorText = await response.text();
        console.log(`⚠️  Statement ${i + 1}/${statements.length}: ${response.status} - ${errorText.substring(0, 100)}`);
      }
    } catch (error) {
      errorCount++;
      console.log(`❌ Statement ${i + 1}/${statements.length}: Error - ${error.message}`);
    }
  }
  
  console.log('\n📊 Resumen:');
  console.log(`✅ Exitosos: ${successCount}`);
  console.log(`❌ Errores: ${errorCount}`);
  console.log(`📋 Total: ${statements.length}`);
  
  if (successCount > statements.length * 0.5) {
    console.log('\n🎉 Migración parcialmente exitosa');
  } else {
    console.log('\n⚠️  Migración tuvo muchos errores, revisa manualmente');
  }
}

executeSQL()
  .then(() => {
    console.log('\n✨ Proceso finalizado');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error no manejado:', error);
    process.exit(1);
  });
