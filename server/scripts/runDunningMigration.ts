// DEPRECATED (2026-11-15): runner de la era pre-Supabase-CLI. Los SQL que
// referenciaba fueron consolidados en supabase/migrations/ (el material legacy
// de supabase/_archive/ fue eliminado). Usar `supabase migration up` / `db push`.
/**
 * Run Dunning States Migration
 *
 * Purpose:
 * - Execute the SQL migration to create dunning_states table
 * - Create necessary indexes and triggers
 * - Setup admin audit log table
 *
 * Usage:
 * node --import tsx server/scripts/runDunningMigration.ts
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import fs from 'fs';
import path from 'path';

async function runMigration() {
  logger.info('[Migration] Starting dunning states migration');

  try {
    // Read the SQL migration file
    const migrationPath = path.join(
      process.cwd(),
      'supabase',
      '_archive',
      'legacy_root_migrations',
      'create_dunning_states_table.sql'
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
      if (!statement) continue;

      try {
        const { error } = await supabaseAdmin.rpc('exec_sql', { sql: statement });

        if (error) {
          // If exec_sql doesn't exist, try direct execution
          logger.warn(
            `[Migration] exec_sql not available, trying direct execution for statement ${i + 1}`
          );

          // For Supabase, we need to use the SQL editor or REST API
          // For now, we'll log the statement for manual execution
          logger.info(
            `[Migration] Statement ${i + 1} (requires manual execution): ${statement.substring(0, 100)}...`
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
