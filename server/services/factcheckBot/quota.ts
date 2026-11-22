/**
 * Cuota diaria gratis por remitente (canal + hash). Persiste en Supabase
 * (factcheck_bot_usage). Fail-open con warn: la cuota es anti-abuso, no
 * billing — si la DB falla no bloqueamos verificaciones legítimas.
 */

import { createHash } from 'crypto';
import { supabaseAdmin } from '../supabaseClient.js';
import { logger } from '../logger.js';
import { FREE_DAILY, HASH_SALT } from './config.js';
import type { BotChannel } from './types.js';

export function hashSender(channel: BotChannel, senderId: string): string {
  return createHash('sha256')
    .update(`${HASH_SALT()}:${channel}:${senderId}`)
    .digest('hex')
    .slice(0, 32);
}

function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface QuotaState {
  allowed: boolean;
  used: number;
  limit: number;
}

export async function checkQuota(
  channel: BotChannel,
  senderHash: string
): Promise<QuotaState> {
  const limit = FREE_DAILY();
  const day = todayUTC();
  try {
    const { data, error } = await supabaseAdmin
      .from('factcheck_bot_usage')
      .select('checks_used')
      .eq('channel', channel)
      .eq('sender_hash', senderHash)
      .eq('day', day)
      .maybeSingle();

    if (error) throw error;
    const used = data?.checks_used ?? 0;
    return { allowed: used < limit, used, limit };
  } catch (err) {
    logger.warn('[FactCheckBot] quota read failed — fail-open', {
      error: err instanceof Error ? err.message : String(err),
    });
    return { allowed: true, used: 0, limit };
  }
}

export async function consumeQuota(
  channel: BotChannel,
  senderHash: string
): Promise<void> {
  const day = todayUTC();
  try {
    const { data: existing } = await supabaseAdmin
      .from('factcheck_bot_usage')
      .select('checks_used')
      .eq('channel', channel)
      .eq('sender_hash', senderHash)
      .eq('day', day)
      .maybeSingle();

    const next = (existing?.checks_used ?? 0) + 1;
    const { error } = await supabaseAdmin.from('factcheck_bot_usage').upsert(
      {
        channel,
        sender_hash: senderHash,
        day,
        checks_used: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'channel,sender_hash,day' }
    );
    if (error) throw error;
  } catch (err) {
    logger.warn('[FactCheckBot] quota consume failed', {
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
