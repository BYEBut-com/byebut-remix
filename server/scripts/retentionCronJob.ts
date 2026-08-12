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

import { processRetentionCampaigns, calculateChurnRisk, segmentUsersByRisk } from '../services/retentionService.js';
import { logger } from '../services/logger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

async function main() {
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
    
    process.exit(0);
  } catch (error) {
    logger.error('[Retention Cron] Error in retention processing:', error);
    process.exit(1);
  }
}

// Run the cron job
main();