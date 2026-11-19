/**
 * Accounts API Routes
 *
 * Endpoints for account management (CRUD operations).
 *
 * Task: 1.13 Create API route structure
 * Routes: 2.1 - 2.2 Implement account management endpoints
 */

import { Router } from 'express';
import { requireAccountAccess } from '../../middleware/auth';
import { validate } from '../../schemas/dashboard';
import { CreateAccountSchema, UpdateAccountSchema } from '../../schemas/dashboard';
import { supabaseAdmin } from '../../lib/supabase-server';
import { cacheSet, cacheDelete, cacheInvalidatePattern } from '../../lib/redis';
import { logger } from '../../services/logger';

const router = Router();

// ============================================
// CREATE ACCOUNT
// ============================================

/**
 * POST /api/dashboard/accounts
 *
 * Create new account
 *
 * Body:
 * - account_type: 'individual' | 'family' | 'enterprise' | 'school' | 'government'
 * - account_name: string
 *
 * Returns: Created account with owner member
 */
router.post('/', validate(CreateAccountSchema), async (req, res) => {
  try {
    const { account_type, account_name, metadata } = req.body;
    const userId = (req as any).user?.id;

    logger.debug(`Creating account: type=${account_type}, owner=${userId}`);

    // 1. Create account record
    const { data: accountData, error: accountError } = await supabaseAdmin
      .from('accounts')
      .insert({
        account_type,
        account_name,
        owner_id: userId,
        subscription_tier: 'free',
        tenant_data: metadata || {},
      })
      .select()
      .single();

    if (accountError) {
      logger.error('Account creation failed:', accountError);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to create account',
      });
    }

    // 2. Create account_member record for owner.
    // La DB tiene un trigger que auto-crea la membresía del owner al insertar
    // la cuenta — si ya existe (23505), la reutilizamos en vez de fallar.
    let memberData: any = null;
    const { data: insertedMember, error: memberError } = await supabaseAdmin
      .from('account_members')
      .insert({
        account_id: accountData.id,
        user_id: userId,
        member_role: 'owner',
        status: 'active',
        display_name: 'Account Owner',
        member_metadata: { display_name: 'Account Owner' },
      })
      .select()
      .single();

    if (memberError) {
      if ((memberError as any).code === '23505') {
        const { data: existing } = await supabaseAdmin
          .from('account_members')
          .select('*')
          .eq('account_id', accountData.id)
          .eq('user_id', userId)
          .single();
        memberData = existing;
      } else {
        logger.error('Member record creation failed:', memberError);
        await supabaseAdmin.from('accounts').delete().eq('id', accountData.id);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to create account member record',
        });
      }
    } else {
      memberData = insertedMember;
    }

    // 3. Initialize default widget layout
    const defaultLayout = {
      device_status: { x: 0, y: 0, w: 3, h: 2, enabled: true },
      screen_time: { x: 3, y: 0, w: 3, h: 2, enabled: true },
      carbon_footprint: { x: 6, y: 0, w: 3, h: 2, enabled: true },
      leaderboard: { x: 0, y: 2, w: 3, h: 2, enabled: true },
    };

    const { error: layoutError } = await supabaseAdmin.from('widget_layouts').insert({
      account_id: accountData.id,
      user_id: userId,
      widgets: defaultLayout,
      layout_name: 'Default',
      is_default: true,
    });

    if (layoutError) {
      logger.warn('Default widget layout creation failed (non-critical):', {
        error: String(layoutError),
      });
      // Don't fail if layout creation fails; it's not critical
    }

    logger.info(`✓ Account created: ${accountData.id} (type=${account_type})`);

    // 4. Return created account
    res.status(201).json({
      account: {
        id: accountData.id,
        account_type: accountData.account_type,
        account_name: accountData.account_name,
        subscription_tier: accountData.subscription_tier,
        owner_id: accountData.owner_id,
        created_at: accountData.created_at,
        updated_at: accountData.updated_at,
      },
      owner_member: memberData,
    });
  } catch (error) {
    logger.error('Account creation exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to create account',
    });
  }

  return;
});

// ============================================
// LIST ACCOUNTS
// ============================================

/**
 * GET /api/dashboard/accounts
 *
 * List all accounts user owns or is member of
 *
 * Query params:
 * - limit: number (default: 20)
 * - offset: number (default: 0)
 *
 * Returns: Array of accounts
 */
router.get('/', async (req, res) => {
  try {
    const userId = (req as any).user?.id;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;

    logger.debug(`Listing accounts for user=${userId}, limit=${limit}, offset=${offset}`);

    // Query accounts where user is owner or active member
    const { data: accounts, error } = await supabaseAdmin
      .from('account_members')
      .select(
        `
        account:accounts(
          id,
          account_type,
          account_name,
          subscription_tier,
          owner_id,
          created_at,
          updated_at
        ),
        member_role,
        status
      `
      )
      .eq('user_id', userId)
      .eq('status', 'active')
      .range(offset, offset + limit - 1);

    if (error) {
      logger.error('Account listing failed:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to list accounts',
      });
    }

    // Flatten response
    const accountList = accounts
      .map((membership: any) => ({
        ...membership.account,
        your_role: membership.member_role,
      }))
      .filter((acc: any) => acc.id); // Remove nulls

    logger.debug(`✓ Listed ${accountList.length} accounts for user=${userId}`);

    res.status(200).json({
      accounts: accountList,
      limit,
      offset,
      total: accountList.length,
    });
  } catch (error) {
    logger.error('Account listing exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to list accounts',
    });
  }

  return;
});

// ============================================
// GET ACCOUNT
// ============================================

/**
 * GET /api/dashboard/accounts/:id
 *
 * Get account details (with membership check)
 *
 * Returns: Account details with member list
 */
router.get('/:id', requireAccountAccess(), async (req, res) => {
  try {
    const accountId = req.params.id;

    logger.debug(`Getting account=${accountId}`);

    const { data: account, error } = await supabaseAdmin
      .from('accounts')
      .select(
        `
        *,
        members: account_members(
          id,
          user_id,
          member_role,
          status,
          joined_at,
          member_metadata
        )
      `
      )
      .eq('id', accountId)
      .single();

    if (error) {
      logger.error('Get account failed:', error);
      return res.status(404).json({
        error: 'Not Found',
        message: 'Account not found',
      });
    }

    logger.debug(`✓ Got account=${accountId}`);

    res.status(200).json(account);
  } catch (error) {
    logger.error('Get account exception:', error);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to get account',
    });
  }

  return;
});

// ============================================
// UPDATE ACCOUNT
// ============================================

/**
 * PUT /api/dashboard/accounts/:id
 *
 * Update account (owner only)
 *
 * Body:
 * - account_name: string (optional)
 * - subscription_tier: string (optional, owner/admin only)
 * - metadata: JSONB (optional)
 *
 * Returns: Updated account
 */
router.put(
  '/:id',
  requireAccountAccess(() => ['owner', 'admin']),
  validate(UpdateAccountSchema),
  async (req, res) => {
    try {
      const accountId = req.params.id;
      const userId = (req as any).user?.id;
      const { account_name, subscription_tier, metadata } = req.body;

      logger.debug(`Updating account=${accountId} by user=${userId}`);

      // Build update object with only provided fields
      const updateData: any = {};
      if (account_name !== undefined) updateData.account_name = account_name;
      if (subscription_tier !== undefined) updateData.subscription_tier = subscription_tier;
      if (metadata !== undefined) updateData.tenant_data = metadata;
      updateData.updated_at = new Date().toISOString();

      const { data: updated, error } = await supabaseAdmin
        .from('accounts')
        .update(updateData)
        .eq('id', accountId)
        .select()
        .single();

      if (error) {
        logger.error('Account update failed:', error);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to update account',
        });
      }

      // Invalidate cache for this account
      await cacheInvalidatePattern(`byebut:dashboard:${accountId}*`);

      logger.info(`✓ Account updated=${accountId}`);

      res.status(200).json(updated);
    } catch (error) {
      logger.error('Account update exception:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to update account',
      });
    }

    return;
  }
);

// ============================================
// DELETE ACCOUNT
// ============================================

/**
 * DELETE /api/dashboard/accounts/:id
 *
 * Delete account (owner only, with cascade)
 *
 * Cascades delete:
 * - All members
 * - All devices
 * - All data (carbon logs, NFTs, etc.)
 *
 * Returns: Success message
 */
router.delete(
  '/:id',
  requireAccountAccess(() => ['owner']),
  async (req, res) => {
    try {
      const accountId = req.params.id;
      const userId = (req as any).user?.id;

      logger.debug(`Deleting account=${accountId} by user=${userId}`);

      // Delete account (cascade handled by DB triggers)
      const { error } = await supabaseAdmin.from('accounts').delete().eq('id', accountId);

      if (error) {
        logger.error('Account deletion failed:', error);
        return res.status(500).json({
          error: 'Internal Server Error',
          message: 'Failed to delete account',
        });
      }

      // Clear all caches related to this account
      await cacheInvalidatePattern(`byebut:*:${accountId}*`);
      await cacheDelete(`byebut:dashboard:${accountId}`);

      logger.info(`✓ Account deleted=${accountId}`);

      res.status(200).json({
        message: 'Account deleted successfully',
        accountId,
      });
    } catch (error) {
      logger.error('Account deletion exception:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to delete account',
      });
    }

    return;
  }
);

export default router;
