/**
 * Challenge Progress Service
 *
 * Task: 3.18 Implement challenge progress tracking
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §6.1 Challenges API
 *
 * Responsibilities:
 * - Calculate per-participant progress from source data (carbon_logs, etc.)
 * - Update the progress JSONB and overall percentage on family_challenges
 * - Complete the challenge (status=completed) when progress >= 100%
 * - Award reward_eco_points to all participants proportional to contribution
 * - Award reward_nft to the top contributor
 * - Mark status=expired when end_date has passed without completion
 * - Broadcast challenge_progress event (fire-and-forget via Rust WebSocket bridge)
 * - Expose startChallengeProgressJob() for in-process background scheduling
 *
 * Properties verified:
 * - Property 11: contribution value >= 0 AND <= goal_target (enforced in calcProgress)
 * - Property 17: on 100% completion all participants receive reward_eco_points
 * - Property 7:  balance_after >= 0 enforced before inserting eco_points transaction
 */

import { supabaseAdmin } from '../lib/supabase-server';
import { logger } from './logger';
import { RUST_WS_SIDECAR_URL } from '../config/sidecar.js';
import axios from 'axios';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Challenge {
  id: string;
  account_id: string;
  challenge_name: string;
  challenge_type: string;
  goal_type: 'screen_time_reduction' | 'co2_saved' | 'device_usage' | 'app_blocking';
  goal_target: Record<string, unknown>;
  reward_eco_points: number;
  reward_nft_id: string | null;
  status: 'active' | 'completed' | 'expired' | 'cancelled';
  progress: Record<string, unknown>;
  participants: string[];
  start_date: string;
  end_date: string;
  completed_at: string | null;
}

interface ParticipantProgress {
  member_id: string;
  current_value: number;
  target_value: number;
  percentage: number; // 0–100
}

// ── Internal: fetch current balance for a member ──────────────────────────────

async function getMemberBalance(memberId: string, accountId: string): Promise<number> {
  const { data } = await supabaseAdmin
    .from('eco_points_transactions')
    .select('balance_after')
    .eq('member_id', memberId)
    .eq('account_id', accountId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return (data as { balance_after: number } | null)?.balance_after ?? 0;
}

// ── Internal: compute target value from goal_target JSONB ────────────────────

function extractTargetValue(goalTarget: Record<string, unknown>): number {
  if (typeof goalTarget.value === 'number') return goalTarget.value;
  if (typeof goalTarget.target === 'number') return goalTarget.target;
  if (typeof goalTarget.target_hours === 'number') return goalTarget.target_hours;
  if (typeof goalTarget.target_co2_kg === 'number') return goalTarget.target_co2_kg;
  if (typeof goalTarget.target_days === 'number') return goalTarget.target_days;
  return 0;
}

// ── Internal: sum CO₂ saved per participant from carbon_logs ─────────────────

async function calcCo2SavedPerParticipant(
  accountId: string,
  participantIds: string[],
  sinceDate: string
): Promise<Map<string, number>> {
  const result = new Map<string, number>(participantIds.map((id) => [id, 0]));
  if (participantIds.length === 0) return result;

  // carbon_logs links to devices; devices link to assigned_member_id in devices_unified
  // We join carbon_logs → devices_unified to get member_id context
  const { data, error } = await supabaseAdmin
    .from('carbon_logs')
    .select('co2_saved_kg, member_id')
    .eq('account_id', accountId)
    .in('member_id', participantIds)
    .gte('logged_at', sinceDate);

  if (error) {
    logger.warn('calcCo2SavedPerParticipant: query failed', { error: String(error) });
    return result;
  }

  for (const row of data ?? []) {
    const memberId = row.member_id as string;
    if (result.has(memberId)) {
      result.set(memberId, (result.get(memberId) ?? 0) + Number(row.co2_saved_kg ?? 0));
    }
  }

  return result;
}

// ── Internal: compute per-participant progress ────────────────────────────────

async function calcParticipantProgress(challenge: Challenge): Promise<ParticipantProgress[]> {
  const participantIds: string[] = Array.isArray(challenge.participants)
    ? challenge.participants
    : [];

  if (participantIds.length === 0) return [];

  const targetValue = extractTargetValue(challenge.goal_target);

  // Collect current values by goal_type
  let valuesByMember = new Map<string, number>(participantIds.map((id) => [id, 0]));

  switch (challenge.goal_type) {
    case 'co2_saved': {
      valuesByMember = await calcCo2SavedPerParticipant(
        challenge.account_id,
        participantIds,
        challenge.start_date
      );
      break;
    }

    case 'screen_time_reduction':
    case 'device_usage':
    case 'app_blocking': {
      // These goal types accumulate data via the progress JSONB that the device
      // heartbeat/agent writes. We read whatever is already stored and keep it
      // so as not to regress values already contributed.
      const stored = (challenge.progress ?? {}) as Record<string, { value?: number }>;
      for (const [memberId, entry] of Object.entries(stored)) {
        if (participantIds.includes(memberId) && typeof entry?.value === 'number') {
          valuesByMember.set(memberId, Math.max(0, entry.value));
        }
      }
      break;
    }

    default:
      break;
  }

  // Build output — Property 11: clamp contribution value to [0, targetValue]
  return participantIds.map((memberId) => {
    const rawValue = valuesByMember.get(memberId) ?? 0;
    const currentValue =
      targetValue > 0 ? Math.min(Math.max(0, rawValue), targetValue) : Math.max(0, rawValue);
    const percentage =
      targetValue > 0 ? Math.min(100, Math.round((currentValue / targetValue) * 100)) : 0;
    return {
      member_id: memberId,
      current_value: currentValue,
      target_value: targetValue,
      percentage,
    };
  });
}

// ── Internal: award eco_points proportional to contribution ──────────────────

async function awardEcoPoints(
  challenge: Challenge,
  breakdown: ParticipantProgress[]
): Promise<void> {
  if (!challenge.reward_eco_points || challenge.reward_eco_points <= 0) return;
  if (breakdown.length === 0) return;

  const totalContribution = breakdown.reduce((sum, p) => sum + p.current_value, 0);
  const now = new Date().toISOString();

  for (const participant of breakdown) {
    // Proportional share; if everyone contributed equally (or 0), distribute evenly
    const share =
      totalContribution > 0 ? participant.current_value / totalContribution : 1 / breakdown.length;

    const pointsToAward = Math.round(challenge.reward_eco_points * share);
    if (pointsToAward <= 0) continue;

    // Get current balance (Property 7: balance_after >= 0)
    const currentBalance = await getMemberBalance(participant.member_id, challenge.account_id);

    const { error } = await supabaseAdmin.from('eco_points_transactions').insert({
      account_id: challenge.account_id,
      member_id: participant.member_id,
      transaction_type: 'earned_challenge',
      points: pointsToAward,
      balance_after: currentBalance + pointsToAward,
      description: `Challenge completed: ${challenge.challenge_name}`,
      metadata: {
        challenge_id: challenge.id,
        contribution: participant.current_value,
        share_pct: Math.round(share * 100),
      },
      created_at: now,
    });

    if (error) {
      logger.error(
        `awardEcoPoints: failed for member=${participant.member_id} challenge=${challenge.id}`,
        error
      );
    } else {
      logger.info(
        `✓ Awarded ${pointsToAward} eco_points to member=${participant.member_id} (challenge=${challenge.id})`
      );
    }
  }
}

// ── Internal: award NFT to top contributor ───────────────────────────────────

async function awardNFTToTopContributor(
  challenge: Challenge,
  breakdown: ParticipantProgress[]
): Promise<void> {
  if (!challenge.reward_nft_id || breakdown.length === 0) return;

  // Find the participant with the highest current_value
  const sorted = [...breakdown].sort((a, b) => b.current_value - a.current_value);
  const topContributor = sorted[0];

  if (!topContributor) return;

  // Transfer NFT ownership to the top contributor's member record
  const { error } = await supabaseAdmin
    .from('nft_collection')
    .update({
      owner_member_id: topContributor.member_id,
      account_id: challenge.account_id,
      acquisition_type: 'reward',
      updated_at: new Date().toISOString(),
    })
    .eq('nft_id', challenge.reward_nft_id);

  if (error) {
    logger.error(
      `awardNFTToTopContributor: failed for member=${topContributor.member_id} nft=${challenge.reward_nft_id}`,
      error
    );
  } else {
    logger.info(
      `✓ Awarded NFT=${challenge.reward_nft_id} to member=${topContributor.member_id} (top contributor, challenge=${challenge.id})`
    );
  }
}

// ── Internal: broadcast challenge_progress event (fire-and-forget) ────────────

/**
 * Broadcast a ChallengeProgress event to the Rust WS sidecar (:8085).
 *
 * Contrato Rust (axum_server.rs): RealtimeEvent usa serde adjacently tagged
 *   #[serde(tag = "type", content = "payload")]
 * → {"account_id": "...", "event": {"type":"ChallengeProgress","payload":{
 *      "challenge_id": "...", "member_id": "...", "progress_percentage": 0-100
 *    }}}
 * La variante NO tiene campos `status`/`overall_percentage`: se emite un
 * evento por participante con su porcentaje individual.
 */
async function broadcastChallengeProgress(
  accountId: string,
  challengeId: string,
  memberId: string,
  progressPercentage: number
): Promise<void> {
  const rustUrl = RUST_WS_SIDECAR_URL;

  try {
    await axios.post(
      `${rustUrl}/broadcast`,
      {
        account_id: accountId,
        event: {
          type: 'ChallengeProgress',
          payload: {
            challenge_id: challengeId,
            member_id: memberId,
            progress_percentage: progressPercentage,
          },
        },
      },
      {
        timeout: 2000,
        // El ws-server (:8085) exige shared secret en /broadcast.
        headers: process.env.SIDECAR_API_KEY
          ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY }
          : {},
      }
    );
    logger.debug(
      `✓ Broadcast challenge_progress for challenge=${challengeId} member=${memberId} account=${accountId}`
    );
  } catch {
    // Fire-and-forget: sidecar may be unavailable; do not fail the job
    logger.debug(`Broadcast skipped (sidecar unavailable) for challenge=${challengeId}`);
  }
}

// ── invalidateChallengesCache (local import to avoid circular deps) ────────────

async function invalidateChallengesCache(accountId: string): Promise<void> {
  try {
    const { invalidateChallenges } = await import('./dashboardCache.js');
    await invalidateChallenges(accountId);
  } catch {
    // cache invalidation is best-effort
  }
}

// ── Core: update progress for one challenge ──────────────────────────────────

/**
 * updateChallengeProgress
 *
 * Loads the challenge, recalculates per-participant progress, persists
 * the updated progress JSONB, and handles completion/expiry side-effects.
 *
 * @param challengeId - UUID of the family_challenge row
 * @returns The updated challenge row, or null if not found / already terminal
 */
export async function updateChallengeProgress(challengeId: string): Promise<Challenge | null> {
  // 1. Load the challenge
  const { data: raw, error: fetchError } = await supabaseAdmin
    .from('family_challenges')
    .select('*')
    .eq('id', challengeId)
    .single();

  if (fetchError || !raw) {
    logger.warn(`updateChallengeProgress: challenge=${challengeId} not found`);
    return null;
  }

  const challenge = raw as unknown as Challenge;

  // Skip terminal states
  if (['completed', 'expired', 'cancelled'].includes(challenge.status)) {
    logger.debug(
      `updateChallengeProgress: challenge=${challengeId} already ${challenge.status}, skipping`
    );
    return challenge;
  }

  const now = new Date();

  // 2. Handle expiry first (end_date < now AND status is still active)
  if (new Date(challenge.end_date) < now && challenge.status === 'active') {
    const { data: expired, error: expireError } = await supabaseAdmin
      .from('family_challenges')
      .update({
        status: 'expired',
        updated_at: now.toISOString(),
      })
      .eq('id', challengeId)
      .select()
      .single();

    if (expireError) {
      logger.error(`updateChallengeProgress: failed to expire challenge=${challengeId}`, {
        error: String(expireError),
      });
    } else {
      logger.info(`Challenge=${challengeId} expired`);
      await invalidateChallengesCache(challenge.account_id);
      // Un evento por participante (la variante ChallengeProgress exige member_id).
      for (const participantId of Array.isArray(challenge.participants)
        ? challenge.participants
        : []) {
        await broadcastChallengeProgress(challenge.account_id, challengeId, participantId, 0);
      }
    }

    return (expired as unknown as Challenge) ?? challenge;
  }

  // 3. Calculate per-participant progress
  const breakdown = await calcParticipantProgress(challenge);

  // 4. Compute overall percentage = average of participant percentages
  const overallPercentage =
    breakdown.length > 0
      ? Math.min(
          100,
          Math.round(breakdown.reduce((sum, p) => sum + p.percentage, 0) / breakdown.length)
        )
      : 0;

  // 5. Build the new progress JSONB
  const newProgress: Record<string, unknown> = {
    current_value: breakdown.reduce((sum, p) => sum + p.current_value, 0),
    percentage: overallPercentage,
    last_updated: now.toISOString(),
    participants: Object.fromEntries(
      breakdown.map((p) => [
        p.member_id,
        {
          value: p.current_value,
          percentage: p.percentage,
        },
      ])
    ),
  };

  // 6. Persist updated progress
  const newStatus = overallPercentage >= 100 ? 'completed' : 'active';
  const completedAt = newStatus === 'completed' ? now.toISOString() : null;

  const updatePayload: Record<string, unknown> = {
    progress: newProgress,
    status: newStatus,
    updated_at: now.toISOString(),
  };
  if (completedAt) {
    updatePayload.completed_at = completedAt;
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('family_challenges')
    .update(updatePayload)
    .eq('id', challengeId)
    .select()
    .single();

  if (updateError) {
    logger.error(`updateChallengeProgress: DB update failed for challenge=${challengeId}`, {
      error: String(updateError),
    });
    return null;
  }

  logger.info(
    `✓ Challenge=${challengeId} progress updated: ${overallPercentage}% status=${newStatus}`
  );

  await invalidateChallengesCache(challenge.account_id);

  // 7. If just completed, award rewards (Property 17)
  if (newStatus === 'completed') {
    logger.info(`Challenge=${challengeId} completed — distributing rewards`);
    await awardEcoPoints(challenge, breakdown);
    await awardNFTToTopContributor(challenge, breakdown);
  }

  // 8. Broadcast event (fire-and-forget) — un evento por participante con su
  // porcentaje individual (la variante Rust ChallengeProgress requiere member_id).
  for (const participant of breakdown) {
    await broadcastChallengeProgress(
      challenge.account_id,
      challengeId,
      participant.member_id,
      participant.percentage
    );
  }

  return updated as unknown as Challenge;
}

// ── Background job: tick all active challenges every 60s ─────────────────────

let _jobInterval: ReturnType<typeof setInterval> | null = null;

/**
 * startChallengeProgressJob
 *
 * Starts an in-process background interval that queries all active challenges
 * and calls updateChallengeProgress() for each one.
 *
 * Safe to call multiple times — subsequent calls are no-ops.
 *
 * @param intervalMs - Polling interval in milliseconds (default: 60 000)
 */
export function startChallengeProgressJob(intervalMs = 60_000): void {
  if (_jobInterval !== null) {
    logger.debug('startChallengeProgressJob: job already running, skipping duplicate start');
    return;
  }

  logger.info(`🏆 Challenge progress job started (interval=${intervalMs}ms)`);

  const tick = async () => {
    try {
      const { data: challenges, error } = await supabaseAdmin
        .from('family_challenges')
        .select('id, account_id')
        .in('status', ['active']);

      if (error) {
        logger.warn('Challenge progress job: failed to query active challenges', {
          error: String(error),
        });
        return;
      }

      if (!challenges || challenges.length === 0) return;

      logger.debug(`Challenge progress job: updating ${challenges.length} active challenge(s)`);

      // Process sequentially to avoid overwhelming the DB with parallel queries
      for (const { id } of challenges) {
        try {
          await updateChallengeProgress(id as string);
        } catch (err) {
          logger.warn(`Challenge progress job: error updating challenge=${id}`, {
            error: String(err),
          });
        }
      }
    } catch (err) {
      logger.warn('Challenge progress job: tick exception', { error: String(err) });
    }
  };

  // Run once immediately, then on every interval
  tick();
  _jobInterval = setInterval(tick, intervalMs);
}

/**
 * stopChallengeProgressJob
 *
 * Stops the background interval. Useful for clean shutdown in tests.
 */
export function stopChallengeProgressJob(): void {
  if (_jobInterval !== null) {
    clearInterval(_jobInterval);
    _jobInterval = null;
    logger.info('Challenge progress job stopped');
  }
}
