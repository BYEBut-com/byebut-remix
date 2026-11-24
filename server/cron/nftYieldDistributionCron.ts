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
  minersSkipped: number;
  logErrors: number;
  totalYieldDistributedUSD: number;
  totalCO2DistributedKg: number;
}> {
  logger.info('[NFTYieldCron] Starting daily Carbon NFT yield calculation & distribution...');

  const emptyResult = {
    success: false,
    minersProcessed: 0,
    minersSkipped: 0,
    logErrors: 0,
    totalYieldDistributedUSD: 0,
    totalCO2DistributedKg: 0,
  };

  try {
    // 1. Fetch all active organizations with miners
    const { data: orgs, error } = await supabaseAdmin
      .from('organizations')
      .select('id, owner_user_id, settings');

    if (error || !orgs) {
      logger.error('[NFTYieldCron] Failed to fetch organizations', error);
      return emptyResult;
    }

    let minersProcessed = 0;
    let minersSkipped = 0;
    let logErrors = 0;
    let totalYieldDistributedUSD = 0;
    let totalCO2DistributedKg = 0;

    for (const org of orgs) {
      const metadata = org.settings || {};
      const miners = metadata.carbon_miners || [];

      for (const miner of miners) {
        if (miner.status !== 'active' || miner.isRetired) continue;

        // Skip malformed miners instead of inserting garbage / NaN yields
        if (!miner.tokenId || !Number.isFinite(Number(miner.co2Kg)) || Number(miner.co2Kg) <= 0) {
          minersSkipped++;
          continue;
        }

        const { dailyKg, dailyUSD } = nftMintingService.calculateDailyYield(
          miner.co2Kg,
          miner.rarity,
          miner.certificationLevel
        );

        totalCO2DistributedKg += dailyKg;
        totalYieldDistributedUSD += dailyUSD;
        minersProcessed++;

        // Record yield distribution log (ledger — NOT a payout; claim is 501)
        const { error: logError } = await supabaseAdmin.from('carbon_nft_yield_logs').insert({
          user_id: org.owner_user_id ?? null,
          organization_id: org.id,
          token_id: miner.tokenId,
          yield_co2_kg: dailyKg,
          yield_usd: dailyUSD,
          claimed_at: new Date().toISOString(),
          tx_hash: `0x${Buffer.from(`tx-yield-${miner.tokenId}-${Date.now()}`).toString('hex').slice(0, 40)}`,
        });

        if (logError) {
          // 23505 = unique violation on the daily dedup index → already logged today
          if ((logError as { code?: string }).code === '23505') {
            logger.info(
              `[NFTYieldCron] Yield already logged today for token ${miner.tokenId} (deduplicated)`
            );
          } else {
            logErrors++;
            logger.error(
              `[NFTYieldCron] Failed to record yield log for token ${miner.tokenId}`,
              logError
            );
          }
        }
      }
    }

    if (minersProcessed === 0) {
      logger.info(
        `[NFTYieldCron] No active Carbon Miners qualified (orgs=${orgs.length}, skipped=${minersSkipped}). Nothing to distribute.`
      );
    } else {
      logger.info(
        `[NFTYieldCron] Processed ${minersProcessed} miners (skipped=${minersSkipped}, logErrors=${logErrors}). ` +
          `Ledger total: +$${totalYieldDistributedUSD.toFixed(2)} USD (+${totalCO2DistributedKg.toFixed(2)} kg CO2)`
      );
    }

    // Zero qualifying miners = clean no-op (success). If miners qualified but
    // EVERY insert failed, report failure instead of a silent all-fail.
    const success = minersProcessed === 0 ? true : logErrors < minersProcessed;
    if (minersProcessed > 0 && logErrors === minersProcessed) {
      logger.error(
        `[NFTYieldCron] ALL ${logErrors} yield log inserts failed — check carbon_nft_yield_logs table/schema`
      );
    }

    return {
      success,
      minersProcessed,
      minersSkipped,
      logErrors,
      totalYieldDistributedUSD: Number(totalYieldDistributedUSD.toFixed(4)),
      totalCO2DistributedKg: Number(totalCO2DistributedKg.toFixed(4)),
    };
  } catch (err: any) {
    logger.error('[NFTYieldCron] Error in daily yield distribution:', err);
    return emptyResult;
  }
}

/**
 * Start recurring cron job — corrida inicial a los 10s del boot y luego cada 24h.
 * Solo distribuye yield a miners/carbon NFTs calificados; sin registros es un no-op limpio.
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
