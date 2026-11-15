// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * ByeBut - Ejecutar SQL usando el endpoint SQL de Supabase
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { getSecureSupabaseConfig, validateEnvironment } from './secure-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Validar entorno y obtener configuración segura
validateEnvironment();
const { supabaseUrl, supabaseKey } = getSecureSupabaseConfig();

async function executeSQL() {
  console.log('🌍 Ejecutando SQL en Supabase...');

  try {
    const schemaPath = join(
      __dirname,
      '../../supabase/_archive/legacy_root_migrations/carbon_engine_schema.sql'
    );
    const schemaSQL = readFileSync(schemaPath, 'utf-8');

    console.log('📄 SQL cargado');

    // Usar el endpoint SQL de Supabase
    const response = await fetch(`${supabaseUrl}/sql`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
      },
      body: JSON.stringify({ query: schemaSQL }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('❌ Error:', response.status, error);
      return;
    }

    const result = await response.json();
    console.log('✅ Ejecución exitosa');
    console.log('📊 Resultado:', result);
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

executeSQL()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
