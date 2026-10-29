import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../services/logger.js';
import { requireMultiTenant } from '../middleware/extractTenantId.js';

// === Zod Schemas ===

const CreateOrganizationSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z0-9-]+$/),
});

const UpdateOrganizationSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  billing_email: z.string().email().optional(),
});

const InviteMemberSchema = z.object({
  user_email: z.string().email(),
  role: z.enum(['admin', 'member']).optional(),
});

// === Router ===

const router = Router();

/**
 * GET /api/v1/organizations
 * List organizations the user is member of
 */
router.get('/', requireMultiTenant, async (req: Request, res: Response) => {
  const user = (req as any).user;

  if (!user) {
    logger.warn('GET /organizations: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // TODO: Query organizations where user is member
    // SELECT o.* FROM organizations o
    // JOIN organization_members om ON o.id = om.organization_id
    // WHERE om.user_id = $1 AND om.joined_at IS NOT NULL
    // ORDER BY o.created_at DESC

    logger.info('GET /organizations: Stub response (database not implemented)', {
      user_id: user.id,
    });

    res.json({
      data: [],
      message: 'Multi-tenant mode enabled but database integration not implemented',
      hint: 'Implement organization_members table query when ENABLE_MULTI_TENANT is true',
    });
  } catch (error) {
    logger.error('GET /organizations: Error', error, { user_id: user.id });
    res.status(500).json({ error: 'Failed to fetch organizations' });
  }
});

/**
 * POST /api/v1/organizations
 * Create a new organization (user becomes owner)
 */
router.post('/', requireMultiTenant, async (req: Request, res: Response) => {
  const user = (req as any).user;

  if (!user) {
    logger.warn('POST /organizations: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const body = CreateOrganizationSchema.parse(req.body);

    // TODO: Create organization and add user as owner
    // BEGIN TRANSACTION
    // INSERT INTO organizations (name, slug, owner_id, tier)
    // VALUES ($1, $2, $3, 'free')
    // RETURNING *;
    //
    // INSERT INTO organization_members (organization_id, user_id, role, joined_at)
    // VALUES ($1, $3, 'owner', NOW());

    logger.info('POST /organizations: Stub response (database not implemented)', {
      user_id: user.id,
      org_name: body.name,
    });

    const created = {
      id: 'stub-org-id',
      name: body.name,
      slug: body.slug,
      tier: 'free',
      owner_id: user.id,
      created_at: new Date().toISOString(),
    };

    res.status(201).json(created);
  } catch (error) {
    if (error instanceof z.ZodError) {
      logger.warn('POST /organizations: Validation error', {
        user_id: user.id,
        errors: error.issues,
      });
      return res.status(400).json({
        error: 'validation_error',
        issues: error.issues,
      });
    }

    logger.error('POST /organizations: Error', error, { user_id: user.id });
    res.status(500).json({ error: 'Failed to create organization' });
  }
});

/**
 * GET /api/v1/organizations/:id
 * Get organization details
 */
router.get('/:id', requireMultiTenant, async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (!user) {
    logger.warn('GET /organizations/:id: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // TODO: Verify user is member, then return org details
    // SELECT o.* FROM organizations o
    // JOIN organization_members om ON o.id = om.organization_id
    // WHERE o.id = $1 AND om.user_id = $2

    logger.info('GET /organizations/:id: Stub response', { user_id: user.id, org_id: id });

    res.json({
      id,
      name: 'Organization Name',
      slug: 'org-slug',
      tier: 'free',
      owner_id: user.id,
      created_at: new Date().toISOString(),
      message: 'Database integration not implemented',
    });
  } catch (error) {
    logger.error('GET /organizations/:id: Error', error, { user_id: user.id, org_id: id });
    res.status(500).json({ error: 'Failed to fetch organization' });
  }
});

/**
 * PUT /api/v1/organizations/:id
 * Update organization (owner only)
 */
router.put('/:id', requireMultiTenant, async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (!user) {
    logger.warn('PUT /organizations/:id: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const body = UpdateOrganizationSchema.parse(req.body);

    // TODO: Verify user is owner, then update
    // UPDATE organizations SET name = $1, billing_email = $2, updated_at = NOW()
    // WHERE id = $3 AND owner_id = $4

    logger.info('PUT /organizations/:id: Stub response', { user_id: user.id, org_id: id });

    res.json({
      id,
      ...body,
      message: 'Database integration not implemented',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      logger.warn('PUT /organizations/:id: Validation error', {
        user_id: user.id,
        org_id: id,
        errors: error.issues,
      });
      return res.status(400).json({
        error: 'validation_error',
        issues: error.issues,
      });
    }

    logger.error('PUT /organizations/:id: Error', error, { user_id: user.id, org_id: id });
    res.status(500).json({ error: 'Failed to update organization' });
  }
});

/**
 * DELETE /api/v1/organizations/:id
 * Delete organization (owner only)
 */
router.delete('/:id', requireMultiTenant, async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (!user) {
    logger.warn('DELETE /organizations/:id: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // TODO: Verify user is owner, then delete cascade
    // DELETE FROM organizations WHERE id = $1 AND owner_id = $2

    logger.info('DELETE /organizations/:id: Stub deletion', {
      user_id: user.id,
      org_id: id,
    });

    res.status(204).send();
  } catch (error) {
    logger.error('DELETE /organizations/:id: Error', error, { user_id: user.id, org_id: id });
    res.status(500).json({ error: 'Failed to delete organization' });
  }
});

/**
 * GET /api/v1/organizations/:id/members
 * List organization members
 */
router.get('/:id/members', requireMultiTenant, async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (!user) {
    logger.warn('GET /organizations/:id/members: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // TODO: Verify user is in org, then list members
    // SELECT om.id, om.user_id, om.role, om.joined_at
    // FROM organization_members om
    // WHERE om.organization_id = $1

    logger.info('GET /organizations/:id/members: Stub response', { user_id: user.id, org_id: id });

    res.json({
      data: [],
      message: 'Database integration not implemented',
    });
  } catch (error) {
    logger.error('GET /organizations/:id/members: Error', error, {
      user_id: user.id,
      org_id: id,
    });
    res.status(500).json({ error: 'Failed to fetch organization members' });
  }
});

/**
 * POST /api/v1/organizations/:id/members
 * Invite member to organization
 */
router.post('/:id/members', requireMultiTenant, async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (!user) {
    logger.warn('POST /organizations/:id/members: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const body = InviteMemberSchema.parse(req.body);
    const role = body.role || 'member';

    // TODO: Verify user is admin/owner in org
    // TODO: Create invitation (send email)
    // INSERT INTO organization_invites (organization_id, email, role, token)
    // VALUES ($1, $2, $3, generate_random_token());
    // TODO: Send email with invite link

    logger.info('POST /organizations/:id/members: Stub invitation', {
      user_id: user.id,
      org_id: id,
      invited_email: body.user_email,
      role,
    });

    res.status(201).json({
      id: 'stub-member-id',
      organization_id: id,
      email: body.user_email,
      role,
      invited_at: new Date().toISOString(),
      message: 'Email invitation not implemented',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      logger.warn('POST /organizations/:id/members: Validation error', {
        user_id: user.id,
        org_id: id,
        errors: error.issues,
      });
      return res.status(400).json({
        error: 'validation_error',
        issues: error.issues,
      });
    }

    logger.error('POST /organizations/:id/members: Error', error, {
      user_id: user.id,
      org_id: id,
    });
    res.status(500).json({ error: 'Failed to invite member' });
  }
});

/**
 * DELETE /api/v1/organizations/:id/members/:userId
 * Remove member from organization
 */
router.delete('/:id/members/:userId', requireMultiTenant, async (req: Request, res: Response) => {
  const user = (req as any).user;
  const { id, userId } = req.params;

  if (!user) {
    logger.warn('DELETE /organizations/:id/members/:userId: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // TODO: Verify user is admin/owner, then remove member
    // DELETE FROM organization_members
    // WHERE organization_id = $1 AND user_id = $2

    logger.info('DELETE /organizations/:id/members/:userId: Stub removal', {
      user_id: user.id,
      org_id: id,
      removed_user_id: userId,
    });

    res.status(204).send();
  } catch (error) {
    logger.error('DELETE /organizations/:id/members/:userId: Error', error, {
      user_id: user.id,
      org_id: id,
      removed_user_id: userId,
    });
    res.status(500).json({ error: 'Failed to remove member' });
  }
});

export default router;
