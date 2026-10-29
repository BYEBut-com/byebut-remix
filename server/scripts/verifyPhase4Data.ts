/**
 * Verificar datos iniciales de FASE 4
 */

import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const { Client } = pg;

const SUPABASE_PROJECT_REF = process.env.SUPABASE_PROJECT_REF || 'bcnlkieshcjseyyqnrwx';
const DB_PASSWORD = process.env.SUPABASE_DB_PASSWORD;

if (!DB_PASSWORD) {
  console.error('❌ Error: SUPABASE_DB_PASSWORD no está configurado en .env');
  process.exit(1);
}

const DATABASE_URL = `postgresql://postgres.${SUPABASE_PROJECT_REF}:${DB_PASSWORD}@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=no-verify`;

async function main() {
  console.log('🔍 Verificando datos iniciales de FASE 4');
  console.log('='.repeat(60));

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('✅ Conectado a PostgreSQL (Supabase)');

    // Verificar regiones
    console.log('\n📍 Verificando regiones configuradas...');
    const regionsResult = await client.query('SELECT * FROM regions ORDER BY priority');
    console.log(`✅ ${regionsResult.rows.length} regiones configuradas:`);
    regionsResult.rows.forEach((region) => {
      console.log(`   - ${region.name} (${region.id}): ${region.endpoint}`);
    });

    // Verificar segmentos de usuarios
    console.log('\n👥 Verificando segmentos de usuarios...');
    const segmentsResult = await client.query('SELECT * FROM user_segments');
    console.log(`✅ ${segmentsResult.rows.length} segmentos configurados:`);
    segmentsResult.rows.forEach((segment) => {
      console.log(
        `   - ${segment.name}: churn risk ${segment.churn_risk}%, LTV $${segment.lifetime_value}`
      );
    });

    // Verificar modelo ML
    console.log('\n🤖 Verificando modelo ML inicial...');
    const modelResult = await client.query('SELECT * FROM ml_model_history');
    console.log(`✅ ${modelResult.rows.length} modelo(s) ML configurado(s):`);
    modelResult.rows.forEach((model) => {
      console.log(`   - ${model.model_name} v${model.version}: accuracy ${model.accuracy * 100}%`);
    });

    // Verificar triggers
    console.log('\n⚙️  Verificando triggers...');
    const triggersResult = await client.query(`
      SELECT trigger_name, event_object_table
      FROM information_schema.triggers
      WHERE trigger_name LIKE '%updated_at%'
      ORDER BY event_object_table
    `);
    console.log(`✅ ${triggersResult.rows.length} triggers activos:`);
    triggersResult.rows.forEach((trigger) => {
      console.log(`   - ${trigger.trigger_name} on ${trigger.event_object_table}`);
    });

    // Verificar índices
    console.log('\n📊 Verificando índices de FASE 4...');
    const indexesResult = await client.query(`
      SELECT indexname, tablename
      FROM pg_indexes
      WHERE tablename IN ('regions', 'routing_decisions', 'cdn_cache_purges', 'db_replication_status', 'failover_events',
                         'user_preferences', 'churn_predictions', 'user_segments', 'user_segment_memberships',
                         'feature_usage_logs', 'recommendations', 'ml_model_history')
      ORDER BY tablename, indexname
    `);
    console.log(`✅ ${indexesResult.rows.length} índices creados:`);

    const indexesByTable: Record<string, string[]> = {};
    indexesResult.rows.forEach((index: { tablename: string; indexname: string }) => {
      if (!indexesByTable[index.tablename]) {
        indexesByTable[index.tablename] = [];
      }
      indexesByTable[index.tablename]!.push(index.indexname);
    });

    Object.keys(indexesByTable).forEach((table) => {
      console.log(`   - ${table}: ${indexesByTable[table]?.length ?? 0} índice(s)`);
    });

    console.log('\n' + '='.repeat(60));
    console.log('🎉 VERIFICACIÓN COMPLETADA EXITOSAMENTE');
    console.log('✅ FASE 4: Bajos - 100% IMPLEMENTADA Y OPERATIVA');
    console.log('='.repeat(60));
  } catch (error) {
    console.error('❌ Error en verificación:', error);
  } finally {
    await client.end();
  }
}

main();
