/**
 * ByeBut - Carbon Engine Database Migration
 * 
 * Este script ejecuta la migración del schema del Carbon Engine
 * usando el cliente SQL directo de Supabase
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configuración de Supabase
const supabaseUrl = process.env.SUPABASE_URL || 'https://mkshoaosrtjhsxvwskxe.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1rc2hvYW9zcnRqaHN4dndza3hlIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NDY4OTA4NSwiZXhwIjoyMTAwMjY1MDg1fQ.SDHo14GRiDBiSqsg_6VuIkccE9nZY2TT4ig3Xc_QF0A';

const supabase = createClient(supabaseUrl, supabaseKey);

async function executeCarbonEngineMigration() {
  console.log('🌍 Iniciando migración del Carbon Engine (modo simplificado)...');
  
  try {
    // Leer el archivo SQL
    const schemaPath = join(__dirname, '../../migrations/carbon_engine_schema.sql');
    const schemaSQL = readFileSync(schemaPath, 'utf-8');
    
    console.log('📄 Schema SQL cargado correctamente');
    
    // Ejecutar usando Supabase SQL direct query
    const { data, error } = await supabase.rpc('exec_sql', { sql: schemaSQL });
    
    if (error) {
      console.error('❌ Error ejecutando SQL:', error);
      console.log('📝 Sugerencia: Ejecutar el SQL manualmente en el dashboard de Supabase');
      console.log('� Archivo SQL:', schemaPath);
      return;
    }
    
    console.log('✅ Migración completada exitosamente');
    console.log('📊 Resultado:', data);
    
  } catch (error) {
    console.error('❌ Error crítico en la migración:', error);
    console.log('📝 Instrucciones alternativas:');
    console.log('1. Ir a https://supabase.com/dashboard/project/mkshoaosrtjhsxvwskxe/sql');
    console.log('2. Copiar el contenido de migrations/carbon_engine_schema.sql');
    console.log('3. Ejecutar el SQL manualmente en el editor SQL de Supabase');
  }
}

// Ejecutar migración
executeCarbonEngineMigration()
  .then(() => {
    console.log('\n✨ Proceso de migración finalizado');
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Error no manejado:', error);
    process.exit(1);
  });
