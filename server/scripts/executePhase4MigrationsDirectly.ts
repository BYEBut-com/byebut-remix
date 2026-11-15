// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Ejecutar Migraciones FASE 4 Directamente en PostgreSQL
 * FASE 4.1: Geo-Routing
 * FASE 4.3: AI/ML Features
 */

import pg from 'pg';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config();

const { Client } = pg;

// Configuración de la base de datos desde variables de entorno
const SUPABASE_PROJECT_REF = process.env.SUPABASE_PROJECT_REF || 'bcnlkieshcjseyyqnrwx';
const DB_PASSWORD = process.env.SUPABASE_DB_PASSWORD;

if (!DB_PASSWORD) {
  console.error('❌ Error: SUPABASE_DB_PASSWORD no está configurado en .env');
  process.exit(1);
}

// Usar el formato correcto de conexión Supabase con SNI hostname
const DATABASE_URL = `postgresql://postgres.${SUPABASE_PROJECT_REF}:${DB_PASSWORD}@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=no-verify`;

async function executeMigration(sqlFile: string, migrationName: string) {
  console.log(`\n🔄 Ejecutando migración: ${migrationName}`);
  console.log('='.repeat(60));

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('✅ Conectado a PostgreSQL (Supabase)');

    // Leer el archivo SQL
    const sqlPath = path.join(process.cwd(), sqlFile);
    const sql = fs.readFileSync(sqlPath, 'utf-8');

    console.log(`📄 Leyendo archivo: ${sqlFile}`);

    // Ejecutar el SQL completo en una sola transacción
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('COMMIT');
      console.log('✅ Migración ejecutada exitosamente');
    } catch (error: any) {
      await client.query('ROLLBACK');

      // Si es un error de objetos que ya existen, intentar ejecución individual
      if (
        error.message.includes('already exists') ||
        error.message.includes('duplicate') ||
        error.message.includes('does not exist')
      ) {
        console.log('⚠️  Algunos objetos ya existen, intentando ejecución individual...');

        // Dividir el SQL pero preservando bloques $$ ... $$
        const statements = splitPreservingBlocks(sql);

        let successCount = 0;
        let errorCount = 0;

        for (const statement of statements) {
          if (!statement.trim() || statement.trim().startsWith('--')) continue;

          try {
            await client.query(statement);
            successCount++;
          } catch (stmtError: any) {
            if (
              stmtError.message.includes('already exists') ||
              stmtError.message.includes('duplicate')
            ) {
              console.log(`⚠️  Ignorado (ya existe): ${statement.substring(0, 40)}...`);
              successCount++;
            } else {
              console.error(`❌ Error: ${stmtError.message}`);
              errorCount++;
            }
          }
        }

        console.log(`✅ Ejecución individual: ${successCount} exitosas, ${errorCount} errores`);
      } else {
        throw error;
      }
    }

    console.log('='.repeat(60));
    return true;
  } catch (error: any) {
    console.error(`❌ Error ejecutando migración ${migrationName}:`, error.message);
    return false;
  } finally {
    await client.end();
    console.log('🔌 Conexión cerrada');
  }
}

// Función para dividir SQL preservando bloques $$ ... $$
function splitPreservingBlocks(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inDollarBlock = false;
  let dollarTag = '';

  for (let i = 0; i < sql.length; i++) {
    const char = sql[i];
    const nextTwo = sql.substr(i, 2);
    const nextDollar = sql.substr(i, 2);

    if (!inDollarBlock && nextDollar === '$$') {
      dollarTag = '$$';
      inDollarBlock = true;
      current += '$$';
      i++;
    } else if (inDollarBlock && nextDollar === dollarTag) {
      inDollarBlock = false;
      current += '$$';
      i++;
    } else if (!inDollarBlock && char === ';') {
      statements.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  if (current.trim()) {
    statements.push(current.trim());
  }

  return statements.filter((s) => s.length > 0);
}

async function verifyTables(tableName: string, description: string) {
  console.log(`\n🔍 Verificando tabla: ${tableName} (${description})`);

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();

    const result = await client.query(
      `SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = $1
      )`,
      [tableName]
    );

    const exists = result.rows[0].exists;
    console.log(exists ? '✅ Tabla existe' : '❌ Tabla no existe');
    return exists;
  } catch (error: any) {
    console.error(`❌ Error verificando tabla ${tableName}:`, error.message);
    return false;
  } finally {
    await client.end();
  }
}

async function main() {
  console.log('🚀 Iniciando ejecución de migraciones FASE 4 en PostgreSQL');
  console.log('📍 Base de datos: Supabase (aws-0-sa-east-1.pooler.supabase.com)');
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

    // Verificar tablas creadas
    console.log('\n' + '='.repeat(60));
    console.log('🔍 VERIFICANDO TABLAS CREADAS');
    console.log('='.repeat(60));

    const geoTables = [
      { name: 'regions', desc: 'Regiones configuradas' },
      { name: 'routing_decisions', desc: 'Decisiones de routing' },
      { name: 'cdn_cache_purges', desc: 'Logs de purga CDN' },
      { name: 'db_replication_status', desc: 'Estado replicación BD' },
      { name: 'failover_events', desc: 'Eventos de failover' },
    ];

    const aiMlTables = [
      { name: 'user_preferences', desc: 'Preferencias usuario' },
      { name: 'churn_predictions', desc: 'Predicciones de churn' },
      { name: 'user_segments', desc: 'Segmentos de usuarios' },
      { name: 'user_segment_memberships', desc: 'Membresías segmentos' },
      { name: 'feature_usage_logs', desc: 'Logs de uso features' },
      { name: 'recommendations', desc: 'Historial recomendaciones' },
      { name: 'ml_model_history', desc: 'Historial modelos ML' },
    ];

    let geoTablesOk = 0;
    let aiMlTablesOk = 0;

    for (const table of geoTables) {
      const exists = await verifyTables(table.name, table.desc);
      if (exists) geoTablesOk++;
    }

    for (const table of aiMlTables) {
      const exists = await verifyTables(table.name, table.desc);
      if (exists) aiMlTablesOk++;
    }

    console.log('\n' + '='.repeat(60));
    console.log('📊 RESUMEN FINAL:');
    console.log('='.repeat(60));
    console.log(`   FASE 4.1 (Geo-Routing): ${geoRoutingSuccess ? '✅ EJECUTADA' : '❌ FALLÓ'}`);
    console.log(`   Tablas Geo-Routing: ${geoTablesOk}/5 creadas`);
    console.log(`   FASE 4.3 (AI/ML): ${aiMlSuccess ? '✅ EJECUTADA' : '❌ FALLÓ'}`);
    console.log(`   Tablas AI/ML: ${aiMlTablesOk}/7 creadas`);
    console.log('='.repeat(60));

    if (geoTablesOk === 5 && aiMlTablesOk === 7) {
      console.log('\n🎉 TODAS LAS MIGRACIONES COMPLETADAS EXITOSAMENTE');
      console.log('✅ FASE 4: Bajos - 100% IMPLEMENTADA');
    } else {
      console.log('\n⚠️  Algunas tablas no se crearon correctamente');
      console.log('   Revisa los errores arriba para más detalles');
    }

    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error en ejecución de migraciones:', error);
    process.exit(1);
  }
}

main();
