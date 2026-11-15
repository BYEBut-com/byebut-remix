// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Ejecutar Migraciones FASE 4
 * FASE 4.1: Geo-Routing
 * FASE 4.3: AI/ML Features
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function executeMigration(sqlFile: string, migrationName: string) {
  console.log(`\n🔄 Ejecutando migración: ${migrationName}`);
  console.log('='.repeat(60));

  try {
    // Read the migration SQL file
    const migrationPath = join(__dirname, '../../', sqlFile);
    const migrationSQL = readFileSync(migrationPath, 'utf-8');

    console.log(`📄 Leyendo archivo: ${sqlFile}`);

    // Try to execute via SQL RPC if available, otherwise provide guidance
    const { error: rpcError } = await supabaseAdmin.rpc('exec_sql', {
      sql: migrationSQL,
    });

    if (rpcError) {
      console.log('⚠️  La función exec_sql no está disponible en Supabase');
      console.log('ℹ️  Para ejecutar esta migración manualmente:');
      console.log('   1. Ve al SQL Editor en tu dashboard de Supabase');
      console.log(`   2. Copia y ejecuta el contenido de: ${sqlFile}`);
      console.log('   3. Las tablas se crearán automáticamente');
      console.log('\n📋 Contenido de la migración:');
      console.log('---');
      console.log(migrationSQL.substring(0, 500) + '...');
      console.log('---');
    } else {
      console.log('✅ Migración ejecutada exitosamente');
    }

    console.log('='.repeat(60));
    return !rpcError;
  } catch (error: any) {
    console.error(`❌ Error ejecutando migración ${migrationName}:`, error.message);
    return false;
  }
}

async function main() {
  console.log('🚀 Iniciando ejecución de migraciones FASE 4');
  console.log('='.repeat(60));

  try {
    // Ejecutar migraciones FASE 4
    const geoRoutingSuccess = await executeMigration(
      'supabase/_archive/legacy_root_migrations/create_geo_routing_tables.sql',
      'FASE 4.1: Geo-Routing (Multi-region Deployment)'
    );

    const aiMlSuccess = await executeMigration(
      'supabase/_archive/legacy_root_migrations/create_ai_ml_tables.sql',
      'FASE 4.3: AI/ML Features (Advanced Analytics & Personalization)'
    );

    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN DE MIGRACIONES:');
    console.log(`   FASE 4.1 (Geo-Routing): ${geoRoutingSuccess ? '✅ EJECUTADA' : '⚠️  MANUAL'}`);
    console.log(`   FASE 4.3 (AI/ML): ${aiMlSuccess ? '✅ EJECUTADA' : '⚠️  MANUAL'}`);
    console.log('='.repeat(60));

    if (!geoRoutingSuccess || !aiMlSuccess) {
      console.log('\nℹ️  Algunas migraciones requieren ejecución manual en Supabase SQL Editor');
      console.log('   Verifica el dashboard de Supabase para completar las tablas pendientes');
    }

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error en ejecución de migraciones:', error);
    process.exit(1);
  }
}

main();
