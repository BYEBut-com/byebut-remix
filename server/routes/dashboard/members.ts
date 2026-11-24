/**
 * Members API Routes
 *
 * Endpoints for account member management (invite, list, update, remove).
 *
 * Task: 1.13 Create API route structure
 * Routes: 2.3 Implement member management endpoints
 */

import { Router } from 'express';
import { requireAccountAccess } from '../../middleware/auth';
import { checkMemberLimit } from '../../middleware/subscriptionTier';
import { validate } from '../../schemas/dashboard';
import { InviteMemberSchema, UpdateMemberSchema } from '../../schemas/dashboard';
import { supabaseAdmin } from '../../lib/supabase-server';
import { cacheInvalidatePattern } from '../../lib/redis';
import { logger } from '../../services/logger';

const router = Router();

// ============================================
// INVITE MEMBER
// ============================================

/**
 * POST /api/dashboard/members
 *
 * Invite new member to account
 *
 * Body:
 * - account_id: UUID
 * - email: string
 * - member_role: 'owner' | 'admin' | 'parent' | 'child' | 'employee' | 'manager' | 'teacher' | 'student' | 'staff' | 'public_user'
 *
 * Returns: Invitation sent to email
 */
router.post(
  '/',
  validate(InviteMemberSchema),
  requireAccountAccess(() => ['owner', 'admin', 'parent', 'manager', 'teacher']),
  checkMemberLimit(),
  async (req, res) => {
    try {
      const { account_id, email, member_role, metadata } = req.body;
      const userId = (req as any).user?.id;

      logger.debug(`Inviting member: email=${email}, role=${member_role}, account=${account_id}`);

      // 1. Find user by email (or create placeholder if not registered yet)
      let targetUserId: string;
      let authUser: any = null;
      let wasInvited = false;

      // Try to find user in Supabase Auth
      try {
        const {
          data: { users },
          error: listError,
        } = await supabaseAdmin.auth.admin.listUsers();
        if (!listError) {
          authUser = users?.find((u: any) => u.email === email);
        }
      } catch (err) {
        logger.debug(`Failed to list users for email lookup: ${err}`);
      }

      if (authUser) {
        targetUserId = authUser.id;
      } else {
        // account_members.user_id es UUID con FK a auth.users — no se puede
        // guardar un placeholder "pending:email". La vía real es invitar por
        // email: Supabase crea el usuario auth y envía el mail de invitación.
        const { data: invited, error: inviteError } =
          await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
            data: { account_id, member_role, invited_by: userId },
          });
        if (inviteError || !invited?.user) {
          logger.error('Member invitation email failed:', inviteError);
          return res.status(500).json({
            error: 'Internal Server Error',
            message: 'Failed to send invitation email',
          });
        }
        authUser = invited.user;
        targetUserId = invited.user.id;
        wasInvited = true;
        logger.debug(`Invitation email sent for email=${email}, auth user created`);
      }

      // 2. Check if member already exists in account
      if (!targetUserId.startsWith('pending:')) {
        const { data: existing } = await supabaseAdmin
          .from('account_members')
          .select('id')
          .eq('account_id', account_id)
          .eq('user_id', targetUserId)
          .single();

        if (existing) {
          return res.status(400).json({
            error: 'Bad Request',
            message: 'User is already a member of this account',
          });
        }
      }

      // 3. Create account_member record
      const { data: member, error: memberError } = await supabaseAdmin
        .from('account_members')
        .insert({
          account_id,
          user_id: targetUserId,
          member_role,
          status: authUser ? 'active' : 'pending',
          metadata: metadata || { email },
        })
        .select()
        .single();

      if (memberError) {
        logger.error('Member invitation failed:', memberError);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to invite member',
        });
      }

      // 4. Confirmar membresía (el email de invitación ya se envió arriba para
      //    usuarios nuevos vía Supabase Auth; usuarios existentes quedan
      //    activos directamente)
      logger.debug(`✓ Member added for email=${email}`);

      // Invalidate account members cache
      await cacheInvalidatePattern(`byebut:members:${account_id}`);

      res.status(201).json({
        message: wasInvited
          ? `Invitation sent to ${email}`
          : `Member added for ${email}`,
        member,
      });
    } catch (error) {
      logger.error('Member invitation exception:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to invite member',
      });
    }

    return;
  }
);

// ============================================
// LIST MEMBERS
// ============================================

/**
 * GET /api/dashboard/members?account_id=:id
 *
 * List all members of account
 *
 * Returns: Array of members with roles and status
 */
router.get('/', requireAccountAccess(), async (req, res) => {
  try {
    const accountId = req.query.account_id as string;

    logger.debug(`Listing members for account=${accountId}`);

    const { data: members, error } = await supabaseAdmin
      .from('account_members')
      .select('*')
      .eq('account_id', accountId)
      .order('joined_at', { ascending: false });

    if (error) {
      logger.error('Member listing failed:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to list members',
      });
    }

    logger.debug(`✓ Listed ${members.length} members for account=${accountId}`);

    res.status(200).json({
      members,
      total: members.length,
    });
  } catch (error) {
    logger.error('Member listing exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to list members',
    });
  }

  return;
});

// ============================================
// UPDATE MEMBER
// ============================================

/**
 * PUT /api/dashboard/members/:id
 *
 * Update member (change role, status, etc.)
 *
 * Body:
 * - member_role: string (optional)
 * - status: 'active' | 'suspended' | 'pending' (optional)
 * - metadata: JSONB (optional)
 *
 * Returns: Updated member
 */
router.put('/:id', validate(UpdateMemberSchema), async (req, res) => {
  try {
    const memberId = req.params.id;
    const userId = (req as any).user?.id;
    const { member_role, status, metadata } = req.body;

    logger.debug(`Updating member=${memberId}`);

    // 1. Get current member to verify account access
    const { data: currentMember, error: fetchError } = await supabaseAdmin
      .from('account_members')
      .select('account_id')
      .eq('id', memberId)
      .single();

    if (fetchError || !currentMember) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Member not found',
      });
    }

    // 2. Verify user has permission to update members in this account
    const { data: permission } = await supabaseAdmin
      .from('account_members')
      .select('member_role')
      .eq('account_id', currentMember.account_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (!permission || !['owner', 'admin'].includes(permission.member_role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'You do not have permission to update members',
      });
    }

    // 3. Build update object
    const updateData: any = {};
    if (member_role !== undefined) updateData.member_role = member_role;
    if (status !== undefined) updateData.status = status;
    if (metadata !== undefined) updateData.metadata = metadata;
    updateData.updated_at = new Date().toISOString();

    // 4. Update member
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('account_members')
      .update(updateData)
      .eq('id', memberId)
      .select()
      .single();

    if (updateError) {
      logger.error('Member update failed:', updateError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to update member',
      });
    }

    // Invalidate cache
    await cacheInvalidatePattern(`byebut:members:${currentMember.account_id}`);

    logger.info(`✓ Member updated=${memberId}`);

    res.status(200).json(updated);
  } catch (error) {
    logger.error('Member update exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to update member',
    });
  }

  return;
});

// ============================================
// REMOVE MEMBER
// ============================================

/**
 * DELETE /api/dashboard/members/:id
 *
 * Remove member from account
 *
 * Returns: Success message
 */
router.delete('/:id', async (req, res) => {
  try {
    const memberId = req.params.id;
    const userId = (req as any).user?.id;

    logger.debug(`Removing member=${memberId}`);

    // 1. Get current member to verify account access
    const { data: currentMember, error: fetchError } = await supabaseAdmin
      .from('account_members')
      .select('account_id, member_role')
      .eq('id', memberId)
      .single();

    if (fetchError || !currentMember) {
      return res.status(404).json({
        error: 'Not Found',
        message: 'Member not found',
      });
    }

    // 2. Verify user has permission (owner only)
    const { data: permission } = await supabaseAdmin
      .from('account_members')
      .select('member_role')
      .eq('account_id', currentMember.account_id)
      .eq('user_id', userId)
      .eq('status', 'active')
      .single();

    if (!permission || permission.member_role !== 'owner') {
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Only account owner can remove members',
      });
    }

    // 3. Don't allow removing the owner (account needs at least one owner)
    if (currentMember.member_role === 'owner') {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Cannot remove account owner. Transfer ownership first.',
      });
    }

    // 4. Delete member
    const { error: deleteError } = await supabaseAdmin
      .from('account_members')
      .delete()
      .eq('id', memberId);

    if (deleteError) {
      logger.error('Member deletion failed:', deleteError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to remove member',
      });
    }

    // Invalidate cache
    await cacheInvalidatePattern(`byebut:members:${currentMember.account_id}`);

    logger.info(`✓ Member removed=${memberId}`);

    res.status(200).json({
      message: 'Member removed successfully',
      memberId,
    });
  } catch (error) {
    logger.error('Member removal exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to remove member',
    });
  }

  return;
});

export default router;
