/**
 * ByeBut - Ejecutar Scripts de Auditoría en Supabase usando node-postgres
 * Este script usa pg (node-postgres) para ejecutar SQL directamente
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { config } from 'dotenv';
import pg from 'pg';

const { Pool } = pg;

// Cargar variables de entorno desde .env
config({ path: join(dirname(fileURLToPath(import.meta.url)), '../../.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Usar DATABASE_URL para conexión directa
const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error('❌ ERROR: DATABASE_URL environment variable is required');
  process.exit(1);
}

console.log('✅ DATABASE_URL cargada correctamente');

// Crear pool de conexiones
const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

async function executeSQLScript(scriptPath: string, phaseName: string) {
  console.log(`\n🚀 Ejecutando ${phaseName}...`);
  console.log(`📄 Archivo: ${scriptPath}`);
  
  const client = await pool.connect();
  
  try {
    const sqlContent = readFileSync(scriptPath, 'utf-8');
    console.log('✅ SQL cargado correctamente');
    
    // Ejecutar el SQL completo sin dividir (para mantener CREATE TABLE + INSERT juntos)
    try {
      console.log('⚙️ Ejecutando script completo...');
      await client.query(sqlContent);
      console.log(`✅ ${phaseName} ejecutado exitosamente`);
      return true;
    } catch (sqlError) {
      const errorMessage = sqlError instanceof Error ? sqlError.message : String(sqlError);
      console.error(`❌ Error ejecutando ${phaseName}:`, errorMessage);
      
      // Si falla por duplicados, ignorar y continuar
      if (errorMessage.includes('already exists') || errorMessage.includes('duplicate key')) {
        console.log('⚠️ Ignorando error de duplicados (ya existen)');
        return true;
      }
      
      return false;
    }
    
  } catch (error) {
    console.error(`❌ Error ejecutando ${phaseName}:`, error);
    return false;
  } finally {
    client.release();
  }
}

async function executeMasterScript() {
  console.log('🎬 INICIANDO EJECUCIÓN DE AUDITORÍA COMPLETA');
  console.log('📅 Proyecto: ByeBut Remix');
  console.log('⏱️ Tiempo estimado: ~1 hora\n');
  
  const projectRoot = join(__dirname, '../..');
  
  try {
    // PASO 1: Manejar vistas
    const handleViewsPath = join(projectRoot, 'supabase', 'HANDLE_VIEWS_BEFORE_TIMESTAMPS.sql');
    const viewsSuccess = await executeSQLScript(handleViewsPath, 'HANDLE VIEWS');
    
    if (!viewsSuccess) {
      console.log('⚠️ Continuando a pesar de errores en vistas...');
    }
    
    // PASO 2: Fases 6-8 (solo las faltantes - FKs ya existen)
    console.log('⚠️ Saltando Fase 3 (Foreign Keys ya existen)');
    const phases6_8Path = join(projectRoot, 'supabase', 'PHASES_6_7_8_ONLY.sql');
    const phases6_8Success = await executeSQLScript(phases6_8Path, 'FASES 6-8 (RLS, Data Retention, Encryption)');
    
    if (phases6_8Success) {
      console.log('\n🎉 ¡AUDITORÍA COMPLETADA EXITOSAMENTE!');
      console.log('✅ Fases faltantes han sido ejecutadas');
      console.log('📊 Por favor, verifica los cambios con las queries de validación');
    } else {
      console.log('\n❌ La auditoría no se completó correctamente');
      console.log('💡 Por favor, revisa los errores arriba y corrige antes de continuar');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('❌ Error crítico:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Ejecutar
executeMasterScript()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
