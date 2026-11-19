import { Router, Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * POST /api/v1/admin/run-migrations
 *
 * TEMPORARY endpoint to execute multi-model billing migrations
 * Should be removed after migrations are applied
 *
 * Requires admin authentication
 */
router.post('/run-migrations', async (req: Request, res: Response) => {
  try {
    // Read the migration script
    const migrationPath = path.join(
      __dirname,
      '../../supabase/EXECUTE_MULTI_MODEL_BILLING_MIGRATIONS.sql'
    );
    const migrationScript = await fs.promises.readFile(migrationPath, 'utf8');

    console.log('[RunMigrations] Executing migration script...');

    // Execute the migration script
    const { data, error } = await supabaseAdmin.rpc('exec_sql', {
      sql: migrationScript,
    });

    if (error) {
      console.error('[RunMigrations] Error:', error);
      return res.status(500).json({
        error: 'Migration failed',
        details: error.message,
      });
    }

    // Verify tables were created
    const { data: tables, error: verifyError } = await supabaseAdmin
      .from('information_schema.tables')
      .select('table_name')
      .in('table_name', [
        'performance_based_contracts',
        'performance_measurements',
        'esg_certifications',
        'data_analytics_subscriptions',
        'consulting_projects',
        'invoices',
      ])
      .eq('table_schema', 'public');

    if (verifyError) {
      console.error('[RunMigrations] Verification error:', verifyError);
    }

    console.log('[RunMigrations] Migrations executed successfully');
    console.log('[RunMigrations] Tables created:', tables?.length || 0);

    res.json({
      success: true,
      message: 'Migrations executed successfully',
      tablesCreated: tables?.length || 0,
      tables: tables?.map((t: any) => t.table_name) || [],
    });
  } catch (error: any) {
    console.error('[RunMigrations] Unexpected error:', error);
    res.status(500).json({
      error: 'Unexpected error',
      details: error.message,
    });
  }

  return;
});

export default router;
