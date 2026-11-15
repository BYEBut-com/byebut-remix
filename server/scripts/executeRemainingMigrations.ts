// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Script para ejecutar migraciones restantes
 * Ejecuta content_management, community_features y privacy_storage_modes
 */

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { pool, initializePool } from '../services/dbPool.js';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Cargar variables de entorno
dotenv.config();

const remainingMigrations = [
  '020_content_management.sql',
  '021_community_features.sql',
  '022_privacy_storage_modes.sql',
];

async function executeMigration(fileName: string) {
  console.log(`🔄 Ejecutando migración: ${fileName}`);
  console.log('='.repeat(60));

  // Leer el archivo SQL
  const migrationPath = join(__dirname, '../../supabase/_archive/legacy_root_migrations', fileName);
  const sql = readFileSync(migrationPath, 'utf-8');

  console.log('📄 Leyendo archivo:', migrationPath);
  console.log('📝 SQL leído (longitud):', sql.length);

  // Ejecutar el SQL completo como un solo bloque
  console.log('🔄 Ejecutando migración completa...');

  let successCount = 0;
  let errorCount = 0;

  try {
    await pool.query(sql);
    console.log('✅ Migración ejecutada exitosamente');
    successCount = 1;
  } catch (err: any) {
    // Si falla como bloque, intentar dividir en comandos individuales
    console.log('⚠️  Ejecución como bloque falló, intentando comandos individuales...');

    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    console.log(`📝 Ejecutando ${statements.length} comandos SQL...`);

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      if (!statement) continue;
      if (!statement.trim()) continue;

      console.log(`🔄 Ejecutando comando ${i + 1}/${statements.length}...`);
      console.log(`   ${statement.substring(0, 50)}...`);

      try {
        await pool.query(statement);
        console.log(`✅ Comando ${i + 1} ejecutado`);
        successCount++;
      } catch (err: any) {
        // Ignorar errores de "ya existe"
        if (
          err.message &&
          (err.message.includes('already exists') ||
            err.message.includes('already defined') ||
            err.message.includes('duplicate key'))
        ) {
          console.log(`⚠️  Comando ${i + 1} ya existe (aceptable)`);
          successCount++;
        } else {
          console.error(`❌ Error en comando ${i + 1}:`, err.message);
          errorCount++;
        }
      }
    }
  }

  console.log('============================================================');
  console.log(
    `✅ Migración ${fileName} completada: ${successCount} comandos exitosos, ${errorCount} errores`
  );

  return { successCount, errorCount };
}

async function executeAllRemainingMigrations() {
  console.log('🚀 Iniciando ejecución de migraciones restantes...');
  console.log('='.repeat(60));

  try {
    // Inicializar pool de PostgreSQL una sola vez
    await initializePool();

    let totalSuccess = 0;
    let totalErrors = 0;

    for (const migration of remainingMigrations) {
      try {
        const result = await executeMigration(migration);
        totalSuccess += result.successCount;
        totalErrors += result.errorCount;
      } catch (error) {
        console.error(`❌ Error ejecutando ${migration}:`, error);
        totalErrors++;
      }
      console.log();
    }

    console.log('============================================================');
    console.log(`🎉 TODAS LAS MIGRACIONES RESTANTES COMPLETADAS`);
    console.log(`Total comandos exitosos: ${totalSuccess}`);
    console.log(`Total errores: ${totalErrors}`);
    console.log('============================================================');

    // Cerrar pool al final
    await pool.end();
  } catch (error) {
    console.error('❌ Error en proceso de migraciones:', error);
    await pool.end();
    throw error;
  }
}

executeAllRemainingMigrations()
  .then(() => {
    console.log('🔌 Proceso completado');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error fatal:', error);
    process.exit(1);
  });
