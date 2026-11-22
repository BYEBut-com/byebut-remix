/**
 * Eventos del funnel del bot → factcheck_bot_events (Supabase).
 * Fire-and-forget: nunca bloquea ni rompe la respuesta al usuario.
 */

import { supabaseAdmin } from '../supabaseClient.js';
import { logger } from '../logger.js';
import type { BotChannel } from './types.js';

export type BotEventKind = 'message' | 'verify' | 'upsell' | 'error' | 'command';

export function trackEvent(
  channel: BotChannel,
  senderHash: string | null,
  kind: BotEventKind,
  extra?: { verdict?: string; claim_count?: number; detail?: string }
): void {
  void (async () => {
    try {
      const { error } = await supabaseAdmin.from('factcheck_bot_events').insert({
        channel,
        sender_hash: senderHash,
        kind,
        verdict: extra?.verdict ?? null,
        claim_count: extra?.claim_count ?? null,
        detail: extra?.detail?.slice(0, 500) ?? null,
      });
      if (error) throw error;
    } catch (err) {
      logger.warn('[FactCheckBot] event insert failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  })();
}
