// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Script para ejecutar la migración de analytics_reports directamente
 * Usando el pool de PostgreSQL para ejecución directa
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

async function executeMigration() {
  console.log('🚀 Iniciando migración de analytics_reports...');

  try {
    // Inicializar pool de PostgreSQL
    await initializePool();

    // Leer el archivo SQL
    const migrationPath = join(
      __dirname,
      '../../supabase/_archive/legacy_root_migrations/create_analytics_reports_tables.sql'
    );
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
            (err.message.includes('already exists') || err.message.includes('already defined'))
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
      `✅ Migración completada: ${successCount} comandos exitosos, ${errorCount} errores`
    );
    console.log('🎉 Tablas analytics_reports y report_history creadas/actualizadas');

    console.log('============================================================');
    console.log(
      `✅ Migración completada: ${successCount} comandos exitosos, ${errorCount} errores`
    );
    console.log('🎉 Tablas analytics_reports y report_history creadas/actualizadas');

    // Cerrar pool
    await pool.end();
  } catch (error) {
    console.error('❌ Error en migración:', error);
    process.exit(1);
  }
}

executeMigration()
  .then(() => {
    console.log('🔌 Conexión cerrada');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Error fatal:', error);
    process.exit(1);
  });
