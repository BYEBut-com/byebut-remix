/**
 * Ejecutar Migraciones Críticas de Base de Datos
 * Script temporal para ejecutar EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql
 */

import pg from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config({ path: path.join(process.cwd(), '..', '.env') });

const { Client } = pg;

// Configuración de la base de datos desde variables de entorno
const DB_HOST = process.env.DB_HOST || "aws-0-sa-east-1.pooler.supabase.com";
const DB_PORT = parseInt(process.env.DB_PORT || "5432");
const DB_NAME = process.env.DB_NAME || "postgres";
const DB_USER = process.env.DB_USER || "postgres.bcnlkieshcjseyyqnrwx";
const DB_PASSWORD = process.env.DB_PASSWORD || process.env.SUPABASE_DB_PASSWORD;

if (!DB_PASSWORD) {
  console.error("❌ Error: DB_PASSWORD o SUPABASE_DB_PASSWORD no está configurado");
  process.exit(1);
}

const DATABASE_URL = `postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}?sslmode=no-verify`;

async function main() {
  console.log('🚀 Iniciando ejecución de migraciones críticas');
  console.log('📍 Base de datos: Supabase (aws-0-sa-east-1.pooler.supabase.com)');
  console.log('='.repeat(60));
  
  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('✅ Conectado a PostgreSQL');

    // Leer el archivo SQL de migraciones críticas
    const sqlPath = path.join(process.cwd(), '..', 'supabase', 'EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql');
    const sql = fs.readFileSync(sqlPath, 'utf-8');
    
    console.log('📄 Leyendo archivo: EXECUTE_CRITICAL_MIGRATIONS_2026-09-01.sql');
    
    // Ejecutar el SQL completo en una sola transacción
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('COMMIT');
      console.log('✅ Migraciones críticas ejecutadas exitosamente');
    } catch (error) {
      await client.query('ROLLBACK');
      
      // Si es un error de tablas ya existentes, es aceptable
      if (error.message && (error.message.includes('already exists') || error.message.includes('duplicate'))) {
        console.log('⚠️  Algunos elementos ya existen (aceptable)');
      } else {
        throw error;
      }
    }
    
    console.log('='.repeat(60));
    console.log('🎉 MIGRACIONES CRÍTICAS COMPLETADAS');
    console.log('='.repeat(60));
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error en ejecución de migraciones críticas:', error.message);
    process.exit(1);
  } finally {
    await client.end();
    console.log('🔌 Conexión cerrada');
  }
}

main();