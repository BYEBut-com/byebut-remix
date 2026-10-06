/**
 * Crear tablas AI/ML individualmente para debug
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

const tables = [
  {
    name: 'user_preferences',
    sql: `CREATE TABLE IF NOT EXISTS user_preferences (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL UNIQUE,
      theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark', 'auto')),
      language TEXT NOT NULL DEFAULT 'en',
      notifications_email BOOLEAN NOT NULL DEFAULT true,
      notifications_push BOOLEAN NOT NULL DEFAULT true,
      notifications_sms BOOLEAN NOT NULL DEFAULT false,
      dashboard_layout TEXT NOT NULL DEFAULT 'default',
      preferred_content_types TEXT[],
      learning_style TEXT CHECK (learning_style IN ('visual', 'textual', 'interactive')),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );`,
  },
  {
    name: 'churn_predictions',
    sql: `CREATE TABLE IF NOT EXISTS churn_predictions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      churn_probability DECIMAL(5, 4) NOT NULL,
      risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
      confidence DECIMAL(5, 4) NOT NULL,
      factors JSONB NOT NULL,
      predicted_churn_date TIMESTAMP WITH TIME ZONE,
      recommended_actions TEXT[],
      model_version TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );`,
  },
  {
    name: 'user_segments',
    sql: `CREATE TABLE IF NOT EXISTS user_segments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      characteristics JSONB NOT NULL,
      behavior_patterns TEXT[],
      churn_risk DECIMAL(5, 2),
      lifetime_value DECIMAL(10, 2),
      created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
    );`,
  },
  {
    name: 'user_segment_memberships',
    sql: `CREATE TABLE IF NOT EXISTS user_segment_memberships (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      segment_id TEXT NOT NULL REFERENCES user_segments(id),
      confidence DECIMAL(5, 4),
      assigned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      UNIQUE(user_id, segment_id)
    );`,
  },
  {
    name: 'recommendations',
    sql: `CREATE TABLE IF NOT EXISTS recommendations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id TEXT NOT NULL,
      recommendation_type TEXT NOT NULL CHECK (recommendation_type IN ('feature', 'content', 'upgrade', 'retention')),
      items JSONB NOT NULL,
      confidence DECIMAL(5, 4) NOT NULL,
      reasoning TEXT,
      shown_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      clicked_at TIMESTAMP WITH TIME ZONE,
      converted_at TIMESTAMP WITH TIME ZONE,
      dismissed_at TIMESTAMP WITH TIME ZONE
    );`,
  },
  {
    name: 'ml_model_history',
    sql: `CREATE TABLE IF NOT EXISTS ml_model_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      model_id TEXT NOT NULL,
      model_name TEXT NOT NULL,
      model_type TEXT NOT NULL,
      version TEXT NOT NULL,
      accuracy DECIMAL(5, 4),
      precision DECIMAL(5, 4),
      recall DECIMAL(5, 4),
      f1_score DECIMAL(5, 4),
      training_data_size INTEGER,
      training_duration_ms INTEGER,
      features_used TEXT[],
      hyperparameters JSONB,
      trained_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
      deployed_at TIMESTAMP WITH TIME ZONE,
      status TEXT NOT NULL CHECK (status IN ('training', 'trained', 'deployed', 'deprecated'))
    );`,
  },
];

async function main() {
  console.log('🚀 Creando tablas AI/ML individualmente');
  console.log('='.repeat(60));

  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('✅ Conectado a PostgreSQL (Supabase)');

    for (const table of tables) {
      console.log(`\n📝 Creando tabla: ${table.name}`);
      try {
        await client.query(table.sql);
        console.log(`✅ Tabla ${table.name} creada exitosamente`);
      } catch (error: any) {
        console.error(`❌ Error creando tabla ${table.name}:`, error.message);
      }
    }

    // Insertar datos iniciales
    console.log('\n📝 Insertando datos iniciales...');

    try {
      await client.query(`INSERT INTO user_segments (id, name, description, characteristics, behavior_patterns, churn_risk, lifetime_value) VALUES
        ('power-users', 'Power Users', 'Highly engaged users using multiple features',
         '{"engagementScore": 85, "featureDiversity": 90, "loginFrequency": 95}'::jsonb,
         ARRAY['Daily active', 'Feature explorer', 'Community participant'],
         10.0, 500.0),
        ('at-risk-users', 'At-Risk Users', 'Users showing signs of potential churn',
         '{"engagementScore": 35, "featureDiversity": 40, "loginFrequency": 30}'::jsonb,
         ARRAY['Declining engagement', 'Support interactions', 'Payment issues'],
         75.0, 150.0),
        ('new-users', 'New Users', 'Users who joined in the last 7 days',
         '{"engagementScore": 60, "featureDiversity": 30, "loginFrequency": 70}'::jsonb,
         ARRAY['Onboarding phase', 'Feature discovery', 'High questions'],
         40.0, 50.0),
        ('dormant-users', 'Dormant Users', 'Users inactive for 30+ days',
         '{"engagementScore": 5, "featureDiversity": 10, "loginFrequency": 0}'::jsonb,
         ARRAY['No recent activity', 'Low feature usage', 'High churn risk'],
         90.0, 20.0)
      ON CONFLICT (id) DO NOTHING`);
      console.log('✅ Segmentos de usuarios insertados');
    } catch (error: any) {
      console.error('❌ Error insertando segmentos:', error.message);
    }

    try {
      await client.query(`INSERT INTO ml_model_history (model_id, model_name, model_type, version, accuracy, precision, recall, f1_score, training_data_size, features_used, hyperparameters, trained_at, status) VALUES
        ('churn-prediction-v2', 'Enhanced Churn Prediction', 'churn_prediction', '2.0.0', 0.8700, 0.8500, 0.8900, 0.8700, 10000,
         ARRAY['engagement_decline', 'payment_issues', 'support_interactions', 'feature_usage', 'login_frequency', 'subscription_age', 'device_count', 'family_size', 'usage_patterns', 'seasonal_factors'],
         '{"learning_rate": 0.001, "epochs": 100, "batch_size": 32}'::jsonb,
         NOW(), 'deployed')
      ON CONFLICT DO NOTHING`);
      console.log('✅ Modelo ML inicial insertado');
    } catch (error: any) {
      console.error('❌ Error insertando modelo ML:', error.message);
    }

    // Crear función y triggers
    console.log('\n📝 Creando función y triggers...');

    try {
      await client.query(`CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ language 'plpgsql'`);
      console.log('✅ Función update_updated_at_column creada');
    } catch (error: any) {
      console.error('❌ Error creando función:', error.message);
    }

    const triggers = [
      'CREATE TRIGGER IF NOT EXISTS update_user_preferences_updated_at BEFORE UPDATE ON user_preferences FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()',
      'CREATE TRIGGER IF NOT EXISTS update_user_segments_updated_at BEFORE UPDATE ON user_segments FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()',
      'CREATE TRIGGER IF NOT EXISTS update_user_segment_memberships_updated_at BEFORE UPDATE ON user_segment_memberships FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()',
    ];

    for (const triggerSql of triggers) {
      try {
        await client.query(triggerSql);
        console.log('✅ Trigger creado');
      } catch (error: any) {
        console.error('❌ Error creando trigger:', error.message);
      }
    }

    console.log('\n' + '='.repeat(60));
    console.log('🎉 Proceso completado');
    console.log('='.repeat(60));
  } catch (error) {
    console.error('❌ Error general:', error);
  } finally {
    await client.end();
  }
}

main();
