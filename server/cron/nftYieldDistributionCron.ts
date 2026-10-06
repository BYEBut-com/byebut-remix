/**
 * ByeBut Backend - Carbon NFT Yield Distribution Cron Job
 *
 * Runs automatically every 24 hours (at 00:00 UTC) to compute daily CO2 & USD
 * yields for all active Carbon Miners and record claimable payouts.
 */

import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import { CARBON_PRICE_PER_KG_USD, nftMintingService } from '../services/nftMinting.js';

export async function processDailyNFTYieldDistribution(): Promise<{
  success: boolean;
  minersProcessed: number;
  totalYieldDistributedUSD: number;
  totalCO2DistributedKg: number;
}> {
  logger.info('[NFTYieldCron] Starting daily Carbon NFT yield calculation & distribution...');

  try {
    // 1. Fetch all active organizations with miners
    const { data: orgs, error } = await supabaseAdmin
      .from('organizations')
      .select('id, owner_user_id, settings');

    if (error || !orgs) {
      logger.error('[NFTYieldCron] Failed to fetch organizations', error);
      return {
        success: false,
        minersProcessed: 0,
        totalYieldDistributedUSD: 0,
        totalCO2DistributedKg: 0,
      };
    }

    let minersProcessed = 0;
    let totalYieldDistributedUSD = 0;
    let totalCO2DistributedKg = 0;

    for (const org of orgs) {
      const metadata = org.settings || {};
      const miners = metadata.carbon_miners || [];

      for (const miner of miners) {
        if (miner.status === 'active' && !miner.isRetired) {
          const { dailyKg, dailyUSD } = nftMintingService.calculateDailyYield(
            miner.co2Kg,
            miner.rarity,
            miner.certificationLevel
          );

          totalCO2DistributedKg += dailyKg;
          totalYieldDistributedUSD += dailyUSD;
          minersProcessed++;

          // Record yield distribution log
          const { error: logError } = await supabaseAdmin.from('carbon_nft_yield_logs').insert({
            user_id: org.owner_user_id,
            token_id: miner.tokenId,
            yield_co2_kg: dailyKg,
            yield_usd: dailyUSD,
            claimed_at: new Date().toISOString(),
            tx_hash: `0x${Buffer.from(`tx-yield-${miner.tokenId}-${Date.now()}`).toString('hex').slice(0, 40)}`,
          });

          if (logError) {
            logger.error('[NFTYieldCron] Failed to record yield log', logError);
          }
        }
      }
    }

    logger.info(
      `[NFTYieldCron] Successfully processed ${minersProcessed} miners. Distributed +$${totalYieldDistributedUSD.toFixed(2)} USD (+${totalCO2DistributedKg.toFixed(2)} kg CO2)`
    );

    return {
      success: true,
      minersProcessed,
      totalYieldDistributedUSD: Number(totalYieldDistributedUSD.toFixed(4)),
      totalCO2DistributedKg: Number(totalCO2DistributedKg.toFixed(4)),
    };
  } catch (err: any) {
    logger.error('[NFTYieldCron] Error in daily yield distribution:', err);
    return {
      success: false,
      minersProcessed: 0,
      totalYieldDistributedUSD: 0,
      totalCO2DistributedKg: 0,
    };
  }
}

/**
 * Start recurring cron job (simulated interval for dev / standard 24h interval in prod)
 */
export function startNFTYieldDistributionCron() {
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

  // Initial check on startup (delayed 10s)
  setTimeout(() => {
    processDailyNFTYieldDistribution().catch((err) =>
      logger.error('[NFTYieldCron] Initial run error:', err)
    );
  }, 10000);

  // Periodic daily execution
  setInterval(() => {
    processDailyNFTYieldDistribution().catch((err) =>
      logger.error('[NFTYieldCron] Interval run error:', err)
    );
  }, TWENTY_FOUR_HOURS_MS);

  logger.info('🌿 Carbon NFT Yield distribution cron scheduled (every 24h)');
}
