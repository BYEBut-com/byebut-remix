/**
 * Data Exports Cleanup Cron Job
 * 
 * Purpose:
 * - Clean up expired data export files periodically
 * - Run daily to remove exports expired more than 7 days ago
 * - Can be scheduled via cron or Railway cron jobs
 */

import { createClient } from '@supabase/supabase-js';
import { logger } from '../services/logger.js';

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function runCleanup() {
  try {
    logger.info('[DataExportsCron] Starting data exports cleanup...');
    
    // Call the cleanup function from the database
    const { data, error } = await supabase.rpc('cleanup_expired_data_exports');
    
    if (error) {
      logger.error(`[DataExportsCron] ❌ Cleanup failed: ${error.message}`);
      process.exit(1);
    }
    
    const deletedCount = data || 0;
    logger.info(`[DataExportsCron] ✅ Cleanup completed successfully. Deleted: ${deletedCount} exports`);
    
    process.exit(0);
  } catch (error: any) {
    logger.error(`[DataExportsCron] ❌ Unexpected error: ${error.message}`);
    process.exit(1);
  }
}

runCleanup();