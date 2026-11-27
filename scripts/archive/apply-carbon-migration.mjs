// DEPRECATED (2026-11-15): script de la era pre-Supabase-CLI. Referencia SQL
// que vivían en supabase/_archive/ (borrado). Usar `supabase migration up`.
import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const connectionString = `postgresql://postgres.bcnlkieshcjseyyqnrwx:${process.env.SUPABASE_DB_PASSWORD}@aws-0-sa-east-1.pooler.supabase.com:5432/postgres?sslmode=no-verify`;

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false }
});

async function applyMigration() {
  const client = await pool.connect();
  
  try {
    const migrationPath = path.join(__dirname, '..', 'supabase', '_archive', 'temp_disabled', '.temp_migration_backup', '20260821000002_carbon_engine_tables.sql');
    const sql = fs.readFileSync(migrationPath, 'utf8');
    
    console.log('Applying Carbon Engine migration...');
    
    await client.query(sql);
    
    console.log('✅ Migration applied successfully!');
    
    // Verify tables were created
    const tables = ['carbon_metrics', 'carbon_credits', 'carbon_credit_transactions', 'carbon_aggregated_metrics', 'carbon_certifications', 'esg_scores', 'compliance_levels', 'encryption_keys', 'audit_logs'];
    
    for (const table of tables) {
      const result = await client.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = $1
        )
      `, [table]);
      
      console.log(`  ${table}: ${result.rows[0].exists ? '✅' : '❌'}`);
    }
    
  } catch (error) {
    console.error('Error applying migration:', error.message);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

applyMigration()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
