/**
 * Verificar Migraciones en PostgreSQL
 * 
 * Este script verifica que todas las tablas se crearon correctamente
 */

import pg from 'pg';
import dotenv from 'dotenv';

// Cargar variables de entorno
dotenv.config();

const { Client } = pg;

// Configuración de la base de datos desde variables de entorno
const DB_HOST = process.env.DB_HOST || "aws-0-sa-east-1.pooler.supabase.com";
const DB_PORT = parseInt(process.env.DB_PORT || "5432");
const DB_NAME = process.env.DB_NAME || "postgres";
const DB_USER = process.env.DB_USER || "postgres.bcnlkieshcjseyyqnrwx";
const DB_PASSWORD = process.env.DB_PASSWORD || process.env.SUPABASE_DB_PASSWORD;

if (!DB_PASSWORD) {
  console.error("❌ Error: DB_PASSWORD o SUPABASE_DB_PASSWORD no está configurado en .env");
  process.exit(1);
}

const DATABASE_URL = `postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}?sslmode=no-verify`;

const expectedTables = [
  'dunning_states',
  'admin_audit_log',
  'upsell_interactions',
  'screen_time_logs',
  'feature_usage_logs',
  'churn_risk_profiles',
  'retention_campaign_events',
  'engagement_logs',
  'support_tickets',
  'experiment_assignments',
  'experiment_events',
  'analytics_reports',
  'report_history',
  'content_categories',
  'content_tags',
  'blog_posts',
  'blog_post_tags',
  'pdf_guides',
  'guide_downloads',
  'community_groups',
  'community_members',
  'community_messages',
  'verification_codes',
  'data_exports',
];

async function verifyMigrations() {
  console.log('🔍 Verificando migraciones en PostgreSQL');
  console.log('='.repeat(60));
  
  const client = new Client({
    connectionString: DATABASE_URL,
  });

  try {
    await client.connect();
    console.log('✅ Conectado a PostgreSQL\n');

    // Verificar cada tabla
    for (const table of expectedTables) {
      try {
        const result = await client.query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name = '${table}'
          );
        `);
        
        const exists = result.rows[0].exists;
        
        if (exists) {
          console.log(`✅ ${table}`);
          
          // Obtener número de registros
          const countResult = await client.query(`SELECT COUNT(*) FROM ${table}`);
          const count = countResult.rows[0].count;
          console.log(`   Registros: ${count}`);
        } else {
          console.log(`❌ ${table} - NO EXISTE`);
        }
      } catch (error: any) {
        console.log(`❌ ${table} - Error: ${error.message}`);
      }
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ Verificación completada');
    console.log('='.repeat(60));
    
  } catch (error: any) {
    console.error('❌ Error verificando migraciones:', error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

verifyMigrations();