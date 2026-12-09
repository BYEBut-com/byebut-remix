/**
 * ByeBut - Pricing SSOT del token $BYE
 *
 * Fuente única de verdad: tabla `bye_token_pricing` (historial inmutable,
 * RPC `get_current_bye_price()` = USD por 1 BYE).
 * Fallback: env BYE_TOKEN_RATE_PER_USD (BYE por 1 USD, default 10).
 *
 * OJO con la semántica: la tabla guarda USD/BYE; el código de pagos usa
 * BYE/USD (cuántos BYE cuestan 1 USD). Este módulo normaliza.
 */

import logger from './logger.js';
import { supabaseAdmin } from './supabaseClient.js';

/** USD que vale 1 BYE según la tabla de pricing (fallback env). */
export async function getByePriceUsd(): Promise<number> {
  try {
    const { data, error } = await supabaseAdmin.rpc('get_current_bye_price');
    const price = typeof data === 'number' ? data : parseFloat(String(data ?? ''));
    if (!error && Number.isFinite(price) && price > 0) {
      return price;
    }
    if (error) {
      logger.warn('[ByePricing] get_current_bye_price failed, using env fallback', {
        error: error.message,
      });
    }
  } catch (err) {
    logger.warn('[ByePricing] pricing RPC unreachable, using env fallback', {
      error: err instanceof Error ? err.message : 'unknown',
    });
  }

  // Fallback: env define BYE por USD → invertimos a USD por BYE.
  const byePerUsd = parseFloat(process.env.BYE_TOKEN_RATE_PER_USD || '10');
  if (!Number.isFinite(byePerUsd) || byePerUsd <= 0) return 0.1;
  return 1 / byePerUsd;
}

/**
 * Cantidad de BYE que equivalen a 1 USD (tasa de conversión para cobros).
 * 10 BYE/USD es el default de diseño (1 BYE ≈ USD 0.10).
 */
export async function getByeRatePerUsd(): Promise<number> {
  const priceUsd = await getByePriceUsd();
  const rate = 1 / priceUsd;
  return Math.round(rate * 1e6) / 1e6;
}
