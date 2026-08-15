/**
 * OAuth Token Refresh Cron Job
 *
 * Automatically refreshes Mercado Pago client credentials token
 * every 5 hours to prevent token expiration (tokens expire in 6 hours)
 */

import cron from 'node-cron';
import { refreshAccessToken, getAccessTokenStatus } from '../services/mercadoPago.js';
import { logger } from '../services/logger.js';

/**
 * Cron job to refresh Mercado Pago access token
 * Runs every 5 hours: 0 *\/5 * * *
 */
export function startOAuthTokenRefreshCron() {
  logger.info('[Cron] Starting OAuth token refresh cron job (every 5 hours)');

  // Schedule: Every 5 hours (at minute 0)
  cron.schedule('0 */5 * * *', async () => {
    try {
      logger.info('[Cron] [OAuth] Starting automatic token refresh...');
      
      // Check current status before refreshing
      const status = await getAccessTokenStatus();
      logger.info('[Cron] [OAuth] Current token status:', {
        valid: status.valid,
        expiresAt: status.expiresAt,
        usingDynamic: status.usingDynamic,
      });

      // Refresh the token
      await refreshAccessToken();
      
      // Verify the refresh worked
      const newStatus = await getAccessTokenStatus();
      logger.info('[Cron] [OAuth] Token refreshed successfully:', {
        valid: newStatus.valid,
        expiresAt: newStatus.expiresAt,
      });
      
    } catch (error) {
      logger.error('[Cron] [OAuth] Error refreshing token:', error);
      // Don't throw - let the cron continue trying
    }
  });

  logger.info('[Cron] OAuth token refresh cron job scheduled');
}

/**
 * Manual trigger for token refresh (for testing or emergency refresh)
 */
export async function manualTokenRefresh(): Promise<void> {
  try {
    logger.info('[Cron] [OAuth] Manual token refresh triggered');
    await refreshAccessToken();
    logger.info('[Cron] [OAuth] Manual token refresh completed');
  } catch (error) {
    logger.error('[Cron] [OAuth] Manual token refresh failed:', error);
    throw error;
  }
}

/**
 * Get next scheduled refresh time
 */
export function getNextRefreshTime(): Date {
  const now = new Date();
  const nextRefresh = new Date(now);
  nextRefresh.setHours(nextRefresh.getHours() + 5);
  nextRefresh.setMinutes(0);
  nextRefresh.setSeconds(0);
  nextRefresh.setMilliseconds(0);
  return nextRefresh;
}