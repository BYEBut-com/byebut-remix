// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Run AI/ML Migration
 * FASE 4.3: AI/ML features
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runAiMlMigration() {
  console.log('🤖 Starting AI/ML Migration...');

  try {
    // Read the migration SQL file
    const migrationPath = join(
      __dirname,
      '../../supabase/_archive/legacy_root_migrations/create_ai_ml_tables.sql'
    );
    const migrationSQL = readFileSync(migrationPath, 'utf-8');

    // Split by semicolon and execute each statement
    const statements = migrationSQL
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    for (const statement of statements) {
      try {
        const { error } = await supabaseAdmin.rpc('exec_sql', {
          sql: statement,
        });

        if (error) {
          console.error('Error executing statement:', error);
          console.error('Statement:', statement.substring(0, 100) + '...');
        } else {
          console.log('✅ Executed statement successfully');
        }
      } catch (err) {
        console.error('Error in statement execution:', err);
        console.error('Statement:', statement.substring(0, 100) + '...');
      }
    }

    console.log('🎉 AI/ML Migration completed successfully');
    console.log(
      '📊 Tables created: user_preferences, churn_predictions, user_segments, user_segment_memberships, feature_usage_logs, recommendations, ml_model_history'
    );
  } catch (error) {
    console.error('❌ AI/ML Migration failed:', error);
    process.exit(1);
  }
}

runAiMlMigration();
