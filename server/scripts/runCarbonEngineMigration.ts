// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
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
import { getSecureSupabaseConfig, validateEnvironment } from './secure-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Validar entorno y obtener configuración segura
validateEnvironment();
const { supabaseUrl, supabaseKey } = getSecureSupabaseConfig();

const supabase = createClient(supabaseUrl, supabaseKey);

async function executeCarbonEngineMigration() {
  console.log('🌍 Iniciando migración del Carbon Engine (modo simplificado)...');

  try {
    // Leer el archivo SQL
    const schemaPath = join(
      __dirname,
      '../../supabase/_archive/legacy_root_migrations/carbon_engine_schema.sql'
    );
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
    console.log('1. Ir a https://supabase.com/dashboard/project/bcnlkieshcjseyyqnrwx/sql');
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
