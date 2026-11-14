/**
 * Challenges API Routes
 *
 * Endpoints for family/account challenges management.
 *
 * Task: 3.17 Implement challenges endpoints
 * Task: 3.18 Implement challenge progress tracking (POST /:id/progress)
 * Routes: GET /api/challenges, POST /api/challenges,
 *         POST /api/challenges/:id/join, GET /api/challenges/:id/progress,
 *         POST /api/challenges/:id/progress (manual trigger)
 * Requirements: 10.1-10.11
 * Design: .kiro/specs/unified-platform-dashboard/design.md §6.1 Challenges API
 */

import { Router } from 'express';
import { extractJWT, authenticateUser, requireAccountAccess } from '../../middleware/auth';
import { validate } from '../../schemas/dashboard';
import { CreateChallengeSchema, JoinChallengeSchema } from '../../schemas/dashboard';
import { supabaseAdmin } from '../../lib/supabase-server';
import {
  getCachedChallenges,
  setCachedChallenges,
  invalidateChallenges,
} from '../../services/dashboardCache';
import { logger } from '../../services/logger';
import { updateChallengeProgress } from '../../services/challengeProgressService';

const router = Router();

// Apply JWT extraction and authentication to all challenge routes
router.use(extractJWT());
router.use(authenticateUser());

// ============================================
// LIST CHALLENGES
// ============================================

/**
 * GET /api/challenges?account_id=&status=
 *
 * List challenges for account. Optionally filter by status.
 *
 * Query params:
 * - account_id: UUID (required)
 * - status: 'active' | 'completed' | 'expired' (optional, returns all if omitted)
 *
 * Returns: { challenges: FamilyChallenge[] }
 */
router.get('/', async (req, res) => {
  try {
    const accountId = req.query.account_id as string;
    const status = req.query.status as string | undefined;
    const userId = (req as any).user?.id;

    if (!accountId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'account_id query parameter is required',
      });
    }

    // Verify account membership
    const { data: membership } = await supabaseAdmin
      .from('account_members')
      .select('member_role')
      .eq('account_id', accountId)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (!membership) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You do not have access to this account',
      });
    }

    logger.debug(`Listing challenges for account=${accountId}${status ? ` status=${status}` : ''}`);

    // Attempt cache (only for requests without status filter)
    if (!status) {
      const cached = await getCachedChallenges(accountId);
      if (cached) {
        return res.status(200).json({ challenges: cached });
      }
    }

    // Build query
    let query = supabaseAdmin
      .from('family_challenges')
      .select('*')
      .eq('account_id', accountId)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    const { data: challenges, error } = await query;

    if (error) {
      logger.error('Challenge listing failed:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to list challenges',
      });
    }

    const result = challenges ?? [];

    // Cache the unfiltered result
    if (!status) {
      await setCachedChallenges(accountId, result);
    }

    logger.debug(`✓ Listed ${result.length} challenges for account=${accountId}`);

    return res.status(200).json({ challenges: result });
  } catch (error) {
    logger.error('Challenge listing exception:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to list challenges',
    });
  }
});

// ============================================
// CREATE CHALLENGE
// ============================================

/**
 * POST /api/challenges
 *
 * Create a new challenge (admin/parent/manager/teacher/owner only).
 *
 * Body:
 * - account_id: UUID
 * - challenge_type: 'daily' | 'weekly' | 'monthly' | 'special_event'
 * - challenge_name: string
 * - challenge_description?: string
 * - goal_type: 'screen_time_reduction' | 'co2_saved' | 'device_usage' | 'app_blocking'
 * - goal_target: object
 * - reward_eco_points?: number (default 0)
 * - start_date: ISO datetime string
 * - end_date: ISO datetime string
 * - participant_member_ids?: string[]
 *
 * Returns: { success: true, challenge: FamilyChallenge }
 */
router.post(
  '/',
  validate(CreateChallengeSchema),
  requireAccountAccess(() => ['owner', 'admin', 'parent', 'manager', 'teacher']),
  async (req, res) => {
    try {
      const {
        account_id,
        challenge_type,
        challenge_name,
        challenge_description,
        goal_type,
        goal_target,
        reward_eco_points = 0,
        start_date,
        end_date,
        participant_member_ids,
      } = req.body;

      logger.debug(
        `Creating challenge: name=${challenge_name}, type=${challenge_type}, account=${account_id}`
      );

      // Build initial participants list from provided member IDs
      const participants: string[] = participant_member_ids ?? [];

      const { data: challenge, error } = await supabaseAdmin
        .from('family_challenges')
        .insert({
          account_id,
          challenge_type,
          challenge_name,
          challenge_description: challenge_description ?? null,
          goal_type,
          goal_target,
          reward_eco_points,
          status: 'active',
          progress: {},
          participants,
          start_date,
          end_date,
        })
        .select()
        .single();

      if (error) {
        logger.error('Challenge creation failed:', error);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to create challenge',
        });
      }

      // Invalidate cache so next list fetch is fresh
      await invalidateChallenges(account_id);

      logger.info(`✓ Challenge created=${challenge.id} for account=${account_id}`);

      return res.status(201).json({ success: true, challenge });
    } catch (error) {
      logger.error('Challenge creation exception:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to create challenge',
      });
    }
  }
);

// ============================================
// JOIN CHALLENGE
// ============================================

/**
 * POST /api/challenges/:id/join
 *
 * Join a challenge by appending member_id to participants array.
 *
 * Params:
 * - id: challenge UUID
 *
 * Body:
 * - member_id: UUID of the account_member joining
 *
 * Returns: { success: true, challenge: FamilyChallenge }
 */
router.post('/:id/join', validate(JoinChallengeSchema), async (req, res) => {
  try {
    const challengeId = req.params.id;
    const { member_id } = req.body;
    const userId = (req as any).user?.id;

    logger.debug(`Member=${member_id} joining challenge=${challengeId}`);

    // 1. Fetch current challenge
    const { data: current, error: fetchError } = await supabaseAdmin
      .from('family_challenges')
      .select('account_id, participants, status')
      .eq('id', challengeId)
      .single();

    if (fetchError || !current) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Challenge not found',
      });
    }

    // 1b. El usuario que joinea debe ser miembro activo de la cuenta del challenge
    const { data: requesterMember } = await supabaseAdmin
      .from('account_members')
      .select('id')
      .eq('account_id', current.account_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();

    if (!requesterMember) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You are not an active member of this account',
      });
    }

    // 2. Verify member_id belongs to user's account
    const { data: memberRecord, error: memberError } = await supabaseAdmin
      .from('account_members')
      .select('id')
      .eq('id', member_id)
      .eq('account_id', current.account_id)
      .eq('status', 'active')
      .single();

    if (memberError || !memberRecord) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Member does not belong to this account or is not active',
      });
    }

    if (current.status !== 'active') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Cannot join a challenge that is not active',
      });
    }

    const existingParticipants: string[] = Array.isArray(current.participants)
      ? current.participants
      : [];

    if (existingParticipants.includes(member_id)) {
      return res.status(409).json({
        error: 'Conflict',
        message: 'Member is already a participant in this challenge',
      });
    }

    // 3. Append member_id to participants
    const updatedParticipants = [...existingParticipants, member_id];

    const { data: challenge, error: updateError } = await supabaseAdmin
      .from('family_challenges')
      .update({
        participants: updatedParticipants,
        updated_at: new Date().toISOString(),
      })
      .eq('id', challengeId)
      .select()
      .single();

    if (updateError) {
      logger.error('Challenge join failed:', updateError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to join challenge',
      });
    }

    // Invalidate cache
    await invalidateChallenges(current.account_id);

    logger.info(`✓ Member=${member_id} joined challenge=${challengeId}`);

    return res.status(200).json({ success: true, participants: challenge.participants });
  } catch (error) {
    logger.error('Challenge join exception:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to join challenge',
    });
  }
});

// ============================================
// GET CHALLENGE PROGRESS
// ============================================

/**
 * GET /api/challenges/:id/progress
 *
 * Get challenge details with per-participant progress breakdown.
 *
 * Params:
 * - id: challenge UUID
 *
 * Returns:
 * {
 *   challenge: FamilyChallenge,
 *   progress: Array<{
 *     member_id: string,
 *     member_name: string,
 *     current_value: number,
 *     target_value: number,
 *     percentage: number
 *   }>
 * }
 */
router.get('/:id/progress', async (req, res) => {
  try {
    const challengeId = req.params.id;

    logger.debug(`Getting progress for challenge=${challengeId}`);

    // 1. Fetch challenge with all fields
    const { data: challenge, error: fetchError } = await supabaseAdmin
      .from('family_challenges')
      .select('*')
      .eq('id', challengeId)
      .single();

    if (fetchError || !challenge) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Challenge not found',
      });
    }

    // El caller debe ser miembro activo de la cuenta del challenge
    const userId = (req as any).user?.id;
    const { data: requesterMember } = await supabaseAdmin
      .from('account_members')
      .select('id')
      .eq('account_id', challenge.account_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .maybeSingle();

    if (!requesterMember) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You are not an active member of this account',
      });
    }

    // 2. Fetch participant member names
    const participantIds: string[] = Array.isArray(challenge.participants)
      ? challenge.participants
      : [];

    let memberNames: Record<string, string> = {};

    if (participantIds.length > 0) {
      const { data: members } = await supabaseAdmin
        .from('account_members')
        .select('id, member_metadata, display_name')
        .in('id', participantIds);

      if (members) {
        memberNames = Object.fromEntries(
          members.map((m: any) => [
            m.id,
            m.display_name ||
              (m.member_metadata as any)?.name ||
              (m.member_metadata as any)?.email ||
              m.id,
          ])
        );
      }
    }

    // 3. Extract target value from goal_target (use 'value' key or first numeric value)
    const goalTarget = (challenge.goal_target as any) ?? {};
    const targetValue: number =
      typeof goalTarget.value === 'number'
        ? goalTarget.value
        : typeof goalTarget.target === 'number'
          ? goalTarget.target
          : 0;

    // 4. Build per-participant progress breakdown from the progress JSONB field
    const progressData = (challenge.progress as Record<string, any>) ?? {};

    const progressBreakdown = participantIds.map((memberId) => {
      const currentValue: number =
        typeof progressData[memberId]?.value === 'number' ? progressData[memberId].value : 0;

      const percentage =
        targetValue > 0 ? Math.min(100, Math.round((currentValue / targetValue) * 100)) : 0;

      return {
        member_id: memberId,
        member_name: memberNames[memberId] ?? memberId,
        current_value: currentValue,
        target_value: targetValue,
        percentage,
      };
    });

    logger.debug(
      `✓ Progress fetched for challenge=${challengeId}, participants=${participantIds.length}`
    );

    return res.status(200).json({
      challenge,
      progress: progressBreakdown,
    });
  } catch (error) {
    logger.error('Challenge progress exception:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to get challenge progress',
    });
  }
});

// ============================================
// TRIGGER PROGRESS UPDATE (manual)
// ============================================

/**
 * POST /api/challenges/:id/progress
 *
 * Manually trigger a progress recalculation for a specific challenge.
 * Also runs automatically every 60 s via startChallengeProgressJob().
 *
 * Params:
 * - id: challenge UUID
 *
 * Returns:
 * {
 *   success: true,
 *   challenge: FamilyChallenge,
 *   overall_percentage: number
 * }
 */
router.post('/:id/progress', async (req, res) => {
  try {
    const challengeId = req.params.id;

    logger.debug(`Manual progress trigger for challenge=${challengeId}`);

    // Verify the challenge exists and the caller has access to its account
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('family_challenges')
      .select('account_id, status')
      .eq('id', challengeId)
      .single();

    if (fetchError || !existing) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Challenge not found',
      });
    }

    // Verify caller is a member of the challenge's account
    const userId = (req as any).user?.id;
    if (userId) {
      const { data: membership } = await supabaseAdmin
        .from('account_members')
        .select('member_role')
        .eq('account_id', existing.account_id)
        .eq('user_id', userId)
        .eq('status', 'active')
        .single();

      if (!membership) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'You do not have access to this account',
        });
      }
    }

    const updated = await updateChallengeProgress(challengeId);

    if (!updated) {
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to update challenge progress',
      });
    }

    const progressData = (updated.progress as Record<string, unknown>) ?? {};
    const overallPercentage =
      typeof progressData.percentage === 'number' ? progressData.percentage : 0;

    logger.info(`✓ Progress updated for challenge=${challengeId}: ${overallPercentage}%`);

    return res.status(200).json({
      success: true,
      challenge: updated,
      overall_percentage: overallPercentage,
    });
  } catch (err) {
    logger.error('Challenge progress trigger exception:', err);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to update challenge progress',
    });
  }
});

export default router;
