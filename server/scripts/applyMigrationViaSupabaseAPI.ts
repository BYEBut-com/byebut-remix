/**
 * Script para aplicar migración SQL usando la API de Supabase Management
 * Usa el endpoint /sql del proyecto Supabase
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Extraer project ref de SUPABASE_URL
const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error('❌ Error: SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY son requeridos');
  console.error('Variables de entorno actuales:', {
    SUPABASE_URL: supabaseUrl ? '***' : 'MISSING',
    SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey ? '***' : 'MISSING',
  });
  process.exit(1);
}

const projectRef = supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];

if (!projectRef) {
  console.error('❌ Error: No se pudo extraer el project ref de SUPABASE_URL');
  process.exit(1);
}

console.log('📋 Project Ref:', projectRef);

// Leer el archivo de migración
const migrationPath = join(
  __dirname,
  '../../supabase/migrations/20261102000001_fix_auth_profiles_table.sql'
);
const sql = readFileSync(migrationPath, 'utf-8');

console.log('📋 Archivo de migración leído:', migrationPath);
console.log(`📝 Tamaño del SQL: ${sql.length} caracteres`);

// Usar la API de Supabase Management para ejecutar SQL
// Endpoint: https://api.supabase.com/v1/projects/{ref}/database/query
const apiUrl = `https://api.supabase.com/v1/projects/${projectRef}/database/query`;

async function applyMigration() {
  console.log('🚀 Aplicando migración via Supabase Management API...');

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: sql,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Error en la API de Supabase:', response.status, response.statusText);
      console.error('❌ Detalles:', errorText);
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const result = await response.json();
    console.log('✅ Migración aplicada exitosamente');
    console.log('📊 Resultado:', JSON.stringify(result, null, 2));

    return result;
  } catch (error: any) {
    console.error('❌ Error aplicando migración:', error.message);
    console.error('\n💡 Instrucciones manuales:');
    console.error('   1. Ve a https://app.supabase.com/project/' + projectRef + '/sql');
    console.error('   2. Copia el contenido de:', migrationPath);
    console.error('   3. Ejecuta el SQL en el SQL Editor');
    process.exit(1);
  }
}

applyMigration().catch(console.error);
