/**
 * Script para aplicar migración de tabla profiles directamente
 * Ejecuta el SQL de migración usando el cliente Supabase admin
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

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

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
  db: {
    schema: 'public',
  },
});

async function applyMigration() {
  console.log('🚀 Aplicando migración de tabla profiles...');

  // Leer el archivo de migración
  const migrationPath = join(
    __dirname,
    '../../supabase/migrations/20261102000001_fix_auth_profiles_table.sql'
  );
  const sql = readFileSync(migrationPath, 'utf-8');

  console.log('📋 Archivo de migración leído:', migrationPath);
  console.log(`📝 Tamaño del SQL: ${sql.length} caracteres`);

  try {
    // Ejecutar el SQL usando el endpoint RPC de Supabase
    // Nota: Supabase no tiene un endpoint directo para ejecutar SQL arbitrario
    // Necesitamos usar el endpoint SQL a través de la API REST o dashboard

    // Opción 1: Usar pg.Client directamente con DATABASE_URL
    const { Pool } = await import('pg');
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      console.error('❌ Error: DATABASE_URL es requerido para ejecutar SQL');
      console.error('❌ Por favor aplica la migración manualmente en Supabase Dashboard:');
      console.error('   1. Ve a https://app.supabase.com/project/bcnlkieshcjseyyqnrwx/sql');
      console.error('   2. Copia el contenido de:', migrationPath);
      console.error('   3. Ejecuta el SQL en el SQL Editor');
      process.exit(1);
    }

    const pool = new Pool({ connectionString: databaseUrl });
    const client = await pool.connect();

    console.log('✅ Conectado a la base de datos');

    try {
      // Dividir el SQL en statements individuales por -- comentarios
      const statements = sql
        .split(/-- [^\n]*\n/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && !s.startsWith('--'));

      console.log(`📊 Ejecutando ${statements.length} statements...`);

      for (let i = 0; i < statements.length; i++) {
        const statement = statements[i]?.trim();
        if (!statement) continue;

        try {
          await client.query(statement);
          console.log(`✅ Statement ${i + 1}/${statements.length} ejecutado`);
        } catch (err: any) {
          console.error(`❌ Error en statement ${i + 1}:`, err.message);
          // Continuar con el siguiente statement si es un error de "already exists"
          if (!err.message.includes('already exists') && !err.message.includes('does not exist')) {
            throw err;
          }
        }
      }

      console.log('✅ Migración aplicada exitosamente');
    } finally {
      client.release();
      await pool.end();
    }
  } catch (error: any) {
    console.error('❌ Error aplicando migración:', error.message);
    console.error('\n💡 Instrucciones manuales:');
    console.error('   1. Ve a https://app.supabase.com/project/bcnlkieshcjseyyqnrwx/sql');
    console.error('   2. Copia el contenido de:', migrationPath);
    console.error('   3. Ejecuta el SQL en el SQL Editor');
    process.exit(1);
  }
}

applyMigration().catch(console.error);
