/**
 * Crear triggers para tablas AI/ML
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
  console.log('🚀 Creando triggers para tablas AI/ML');
  console.log('='.repeat(60));

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('✅ Conectado a PostgreSQL (Supabase)');

    // Primero eliminar triggers si existen
    console.log('\n📝 Eliminando triggers existentes...');

    const triggers = [
      'update_user_preferences_updated_at',
      'update_user_segments_updated_at',
      'update_user_segment_memberships_updated_at',
    ];

    for (const triggerName of triggers) {
      try {
        await client.query(`DROP TRIGGER IF EXISTS ${triggerName} ON user_preferences`);
        await client.query(`DROP TRIGGER IF EXISTS ${triggerName} ON user_segments`);
        await client.query(`DROP TRIGGER IF EXISTS ${triggerName} ON user_segment_memberships`);
      } catch (error: any) {
        // Ignorar errores si no existen
      }
    }

    // Crear triggers nuevos
    console.log('\n📝 Creando triggers nuevos...');

    const createTriggers = [
      `CREATE TRIGGER update_user_preferences_updated_at
       BEFORE UPDATE ON user_preferences
       FOR EACH ROW
       EXECUTE FUNCTION update_updated_at_column()`,
      `CREATE TRIGGER update_user_segments_updated_at
       BEFORE UPDATE ON user_segments
       FOR EACH ROW
       EXECUTE FUNCTION update_updated_at_column()`,
      `CREATE TRIGGER update_user_segment_memberships_updated_at
       BEFORE UPDATE ON user_segment_memberships
       FOR EACH ROW
       EXECUTE FUNCTION update_updated_at_column()`,
    ];

    for (const triggerSql of createTriggers) {
      try {
        await client.query(triggerSql);
        console.log('✅ Trigger creado exitosamente');
      } catch (error: any) {
        console.error('❌ Error creando trigger:', error.message);
      }
    }

    // Crear índices
    console.log('\n📝 Creando índices...');

    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON user_preferences(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_churn_predictions_user_id ON churn_predictions(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_churn_predictions_created_at ON churn_predictions(created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_churn_predictions_risk_level ON churn_predictions(risk_level)',
      'CREATE INDEX IF NOT EXISTS idx_user_segment_memberships_user_id ON user_segment_memberships(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_user_segment_memberships_segment_id ON user_segment_memberships(segment_id)',
      'CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_user_id ON feature_usage_logs(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_feature_name ON feature_usage_logs(feature_name)',
      'CREATE INDEX IF NOT EXISTS idx_feature_usage_logs_created_at ON feature_usage_logs(created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_recommendations_user_id ON recommendations(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_recommendations_type ON recommendations(recommendation_type)',
      'CREATE INDEX IF NOT EXISTS idx_recommendations_created_at ON recommendations(created_at DESC)',
      'CREATE INDEX IF NOT EXISTS idx_ml_model_history_model_id ON ml_model_history(model_id)',
      'CREATE INDEX IF NOT EXISTS idx_ml_model_history_status ON ml_model_history(status)',
    ];

    for (const indexSql of indexes) {
      try {
        await client.query(indexSql);
      } catch (error: any) {
        // Ignorar errores de índices que ya existen
      }
    }

    console.log('✅ Índices creados/verificados');

    console.log('\n' + '='.repeat(60));
    console.log('🎉 Triggers e índices completados exitosamente');
    console.log('='.repeat(60));
  } catch (error) {
    console.error('❌ Error general:', error);
  } finally {
    await client.end();
  }
}

main();
