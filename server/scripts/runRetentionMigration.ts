// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Run Retention Tables Migration
 *
 * Purpose:
 * - Execute the SQL migration to create retention tracking tables
 * - Create churn_risk_profiles, retention_campaign_events, engagement_logs, support_tickets
 * - Setup indexes and triggers
 *
 * Usage:
 * node --import tsx server/scripts/runRetentionMigration.ts
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import fs from 'fs';
import path from 'path';

async function runMigration() {
  logger.info('[Migration] Starting retention tables migration');

  try {
    // Read the SQL migration file
    const migrationPath = path.join(
      process.cwd(),
      'supabase',
      '_archive',
      'legacy_root_migrations',
      'create_retention_tables.sql'
    );
    const sql = fs.readFileSync(migrationPath, 'utf-8');

    // Split the SQL into individual statements
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--'));

    logger.info(`[Migration] Executing ${statements.length} SQL statements`);

    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];

      try {
        const { error } = await supabaseAdmin.rpc('exec_sql', { sql: statement });

        if (error) {
          logger.warn(
            `[Migration] Statement ${i + 1} failed (may need manual execution): ${String(error)}`
          );
        } else {
          logger.info(`[Migration] Executed statement ${i + 1}/${statements.length}`);
        }
      } catch (err) {
        logger.warn(
          `[Migration] Statement ${i + 1} failed (may need manual execution): ${String(err)}`
        );
      }
    }

    logger.info('[Migration] Migration completed. Please verify tables were created correctly.');
    logger.info('[Migration] You may need to manually run the SQL in Supabase SQL Editor:');
    logger.info(`[Migration] File: ${migrationPath}`);

    process.exit(0);
  } catch (error) {
    logger.error('[Migration] Error running migration:', error);
    process.exit(1);
  }
}

// Run the migration
runMigration();
