/**
 * Retention Cron Job - Process Retention Campaigns
 *
 * Purpose:
 * - Automatically calculate churn risk for users
 * - Process scheduled retention email campaigns
 * - Update user segments based on engagement
 * - Should be run periodically (e.g., daily via cron)
 *
 * Usage:
 * node --import tsx server/scripts/retentionCronJob.ts
 */

import cron from 'node-cron';
import { processRetentionCampaigns, calculateChurnRisk, segmentUsersByRisk } from '../services/retentionService.js';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

/**
 * Execute retention processing
 */
async function runRetentionProcessing() {
  logger.info('[Retention Cron] Starting retention campaign processing');
  
  try {
    // Step 1: Recalculate churn risk for active users
    logger.info('[Retention Cron] Calculating churn risk for active users');
    
    const { data: activeUsers } = await supabaseAdmin
      .from('users')
      .select('id')
      .in('subscriptions.status', ['active', 'trial']);
    
    const userIds = activeUsers?.map(u => u.id) || [];
    
    let riskCalculated = 0;
    let riskErrors = 0;
    
    for (const userId of userIds) {
      try {
        await calculateChurnRisk(userId);
        riskCalculated++;
      } catch (error) {
        logger.error(`[Retention Cron] Error calculating risk for user ${userId}:`, error);
        riskErrors++;
      }
    }
    
    logger.info(`[Retention Cron] Churn risk calculated: ${riskCalculated} users, ${riskErrors} errors`);
    
    // Step 2: Process retention campaigns
    logger.info('[Retention Cron] Processing retention email campaigns');
    
    const campaignResult = await processRetentionCampaigns();
    
    logger.info('[Retention Cron] Campaign processing completed', {
      processed: campaignResult.processed,
      successful: campaignResult.successful,
      failed: campaignResult.failed,
    });
    
    // Step 3: Update user segments
    logger.info('[Retention Cron] Updating user segments');
    
    const segments = await segmentUsersByRisk();
    
    logger.info('[Retention Cron] User segments updated', {
      low: segments.low.length,
      medium: segments.medium.length,
      high: segments.high.length,
      critical: segments.critical.length,
    });
    
    // Summary
    logger.info('[Retention Cron] Retention processing completed', {
      churnRiskCalculated: riskCalculated,
      churnRiskErrors: riskErrors,
      emailsProcessed: campaignResult.processed,
      emailsSuccessful: campaignResult.successful,
      emailsFailed: campaignResult.failed,
      segments: {
        low: segments.low.length,
        medium: segments.medium.length,
        high: segments.high.length,
        critical: segments.critical.length,
      },
    });
    
    return {
      success: true,
      churnRiskCalculated: riskCalculated,
      churnRiskErrors: riskErrors,
      emailsProcessed: campaignResult.processed,
      emailsSuccessful: campaignResult.successful,
      emailsFailed: campaignResult.failed,
      segments: {
        low: segments.low.length,
        medium: segments.medium.length,
        high: segments.high.length,
        critical: segments.critical.length,
      },
    };
  } catch (error) {
    logger.error('[Retention Cron] Error in retention processing:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Start the retention cron job
 * Default schedule: Daily at 6 AM UTC
 * Can be customized via RETENTION_SCHEDULE environment variable
 */
export function startRetentionCron() {
  const schedule = process.env.RETENTION_SCHEDULE || '0 6 * * *'; // Default: 6 AM daily
  
  logger.info(`[Retention Cron] Starting retention cron job with schedule: ${schedule}`);
  
  // Schedule the retention processing
  cron.schedule(schedule, async () => {
    try {
      await runRetentionProcessing();
    } catch (error) {
      logger.error('[Retention Cron] Scheduled retention processing failed:', error);
    }
  });
  
  logger.info('[Retention Cron] Retention cron job scheduled successfully');
}

/**
 * Manual trigger for retention processing (for testing)
 */
export async function manualRetentionProcessing(): Promise<any> {
  try {
    logger.info('[Retention Cron] Manual retention processing triggered');
    const result = await runRetentionProcessing();
    logger.info('[Retention Cron] Manual retention processing completed');
    return result;
  } catch (error) {
    logger.error('[Retention Cron] Manual retention processing failed:', error);
    throw error;
  }
}

// Run standalone if executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runRetentionProcessing()
    .then(() => {
      logger.info('[Retention Cron] Retention processing finished');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('[Retention Cron] Retention processing failed:', error);
      process.exit(1);
    });
}

export default { startRetentionCron, manualRetentionProcessing, runRetentionProcessing };