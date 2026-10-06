/**
 * ByeBut Backend - Organizations Routes
 * Datos 100% reales – sin mocks – multi-tenant
 *
 * Enterprise organization management con multi-tenancy real.
 * Todas las rutas requieren autenticación y usan RLS.
 *
 * Endpoints:
 *   POST   /api/organizations                        - Create organization (usa función create_organization_with_owner)
 *   GET    /api/organizations                        - List user's organizations (via organization_members)
 *   GET    /api/organizations/:id                    - Get organization details
 *   PUT    /api/organizations/:id                    - Update organization
 *   DELETE /api/organizations/:id                    - Delete organization
 *   GET    /api/organizations/:id/metrics           - Get organization metrics
 *   GET    /api/organizations/:id/esg-report        - Get ESG report
 *   POST   /api/organizations/:id/members           - Invite member
 *   PUT    /api/organizations/:id/members/:userId    - Update member role
 *   DELETE /api/organizations/:id/members/:userId    - Remove member
 *   POST   /api/organizations/:id/seats             - Add seats to organization
 *   GET    /api/organizations/:id/bulk-import/template - Get CSV template for bulk import
 *   POST   /api/organizations/:id/bulk-import        - Bulk import users from CSV
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, schemas } from '../middleware/validation.js';
import { requireOrganizationMembership } from '../services/accessControl.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { bulkImportUsers, generateCSVTemplate } from '../services/bulkUserImport.js';
import { auditLog, extractIp } from '../services/auditLogger.js';

const router = express.Router();

// All routes require authentication
router.use(requireAuth);

/**
 * POST /api/organizations
 * Create a new organization usando la función create_organization_with_owner
 * Esto crea la org y asigna al usuario actual como owner automáticamente
 */
router.post('/', validateBody(schemas.createOrganization), async (req: Request, res: Response) => {
  try {
    const { name, segment, taxId, address } = req.body;
    const userId = req.user!.id;

    // Generar slug desde name
    const finalSlug = name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');

    // Usar la función create_organization_with_owner
    const { data, error } = await supabaseAdmin.rpc('create_organization_with_owner', {
      p_name: name.trim(),
      p_slug: finalSlug,
      p_plan_tier: 'free',
      p_industry: segment || null,
      p_size: 1,
      p_country: 'UY',
      p_timezone: 'America/Montevideo',
      p_settings: {},
    });

    if (error) {
      console.error('[Organizations] Create error:', error);
      res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      return;
    }

    // Obtener la organización creada
    const { data: orgData, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('*')
      .eq('id', data)
      .single();

    if (orgError || !orgData) {
      res
        .status(500)
        .json({ error: 'RETRIEVE_FAILED', message: 'Failed to retrieve created organization' });
      return;
    }

    res.status(201).json({ organization: orgData });
  } catch (error) {
    console.error('[Organizations] Create error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to create organization' });
  }
});

/**
 * GET /api/organizations
 * List organizations for the current user via organization_members
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;

    const { data, error } = await supabaseAdmin
      .from('organization_members')
      .select(
        `
        role,
        organizations (
          id,
          name,
          slug,
          plan_tier,
          industry,
          size,
          country,
          timezone,
          settings,
          is_active,
          created_at,
          updated_at
        )
      `
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[Organizations] List error:', error);
      res.status(400).json({ error: 'LIST_FAILED', message: error.message });
      return;
    }

    const organizations = (data || []).map((member: any) => ({
      ...member.organizations,
      user_role: member.role,
    }));

    res.status(200).json({ organizations });
  } catch (error) {
    console.error('[Organizations] List error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to list organizations' });
  }
});

/**
 * GET /api/organizations/:id
 * Get organization by ID (solo si el usuario es miembro)
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;

    const member = await requireOrganizationMembership(userId, id);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('organizations')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    res.status(200).json({ organization: { ...data, user_role: member.role } });
  } catch (error) {
    console.error('[Organizations] Get error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get organization' });
  }
});

/**
 * PUT /api/organizations/:id
 * Update organization (solo owner/admin)
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;
    const updates = req.body || {};

    const member = await requireOrganizationMembership(userId, id, ['owner', 'admin']);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only owners and admins can update organization' });
      return;
    }

    // Solo permitir campos específicos
    const allowedFields = ['name', 'industry', 'size', 'country', 'timezone', 'settings'];
    const sanitizedUpdates: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        sanitizedUpdates[field] = updates[field];
      }
    }

    if (Object.keys(sanitizedUpdates).length === 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'No valid fields to update' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('organizations')
      .update(sanitizedUpdates)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      res
        .status(404)
        .json({ error: 'NOT_FOUND', message: 'Organization not found or access denied' });
      return;
    }

    res.status(200).json({ organization: data });
  } catch (error) {
    console.error('[Organizations] Update error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update organization' });
  }
});

/**
 * DELETE /api/organizations/:id
 * Delete organization (solo owner)
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;

    const member = await requireOrganizationMembership(userId, id, ['owner']);
    if (!member) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners can delete organization' });
      return;
    }

    const { error } = await supabaseAdmin.from('organizations').delete().eq('id', id);

    if (error) {
      console.error('[Organizations] Delete error:', error);
      res.status(400).json({ error: 'DELETE_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ message: 'Organization deleted successfully' });
  } catch (error) {
    console.error('[Organizations] Delete error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to delete organization' });
  }
});

/**
 * GET /api/organizations/:id/metrics
 * Get organization metrics (CO₂, screen time, burnout, focus)
 */
router.get('/:id/metrics', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;
    const { from, to } = req.query;

    const member = await requireOrganizationMembership(userId, id);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
      return;
    }

    let query = supabaseAdmin
      .from('organization_metrics')
      .select('*')
      .eq('org_id', id)
      .order('date', { ascending: false });

    if (from) {
      query = query.gte('date', from);
    }
    if (to) {
      query = query.lte('date', to);
    }

    const { data, error } = await query;

    if (error) {
      console.error('[Organizations] Metrics error:', error);
      res.status(400).json({ error: 'METRICS_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ metrics: data || [] });
  } catch (error) {
    console.error('[Organizations] Metrics error:', error);
    res
      .status(500)
      .json({ error: 'INTERNAL_ERROR', message: 'Failed to get organization metrics' });
  }
});

/**
 * GET /api/organizations/:id/esg-report
 * Get ESG report for organization
 */
router.get('/:id/esg-report', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;
    const { period } = req.query;

    const member = await requireOrganizationMembership(userId, id);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
      return;
    }

    let query = supabaseAdmin
      .from('esg_reports')
      .select('*')
      .eq('org_id', id)
      .order('period_start', { ascending: false });

    if (period) {
      query = query.eq('period_start', period);
    }

    const { data, error } = await query.limit(1).single();

    if (error) {
      // Si no hay reporte, devolver 404
      if (error.code === 'PGRST116') {
        res
          .status(404)
          .json({ error: 'NOT_FOUND', message: 'No ESG report found for this organization' });
        return;
      }
      console.error('[Organizations] ESG report error:', error);
      res.status(400).json({ error: 'ESG_REPORT_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ report: data });
  } catch (error) {
    console.error('[Organizations] ESG report error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get ESG report' });
  }
});

/**
 * POST /api/organizations/:id/members
 * Invite member to organization (solo owner/admin)
 */
router.post('/:id/members', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;
    const { email, role } = req.body || {};

    const member = await requireOrganizationMembership(userId, id, ['owner', 'admin']);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only owners and admins can invite members' });
      return;
    }

    if (!email || !role) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Email and role are required' });
      return;
    }

    // Buscar usuario por email en profiles
    const { data: userData, error: userError } = await supabaseAdmin
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single();

    if (userError || !userData) {
      res.status(404).json({ error: 'USER_NOT_FOUND', message: 'User not found with this email' });
      return;
    }

    // Crear invitación
    const { data, error } = await supabaseAdmin
      .from('organization_members')
      .insert({
        org_id: id,
        user_id: userData.id,
        role: role,
        invited_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('[Organizations] Invite error:', error);
      res.status(400).json({ error: 'INVITE_FAILED', message: error.message });
      return;
    }

    res.status(201).json({ member: data });
  } catch (error) {
    console.error('[Organizations] Invite error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to invite member' });
  }
});

/**
 * PUT /api/organizations/:id/members/:userId
 * Update member role (solo owner)
 */
router.put('/:id/members/:userId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const targetUserId = req.params.userId as string;
    const currentUserId = req.user!.id;
    const { role } = req.body || {};

    const member = await requireOrganizationMembership(currentUserId, id, ['owner']);
    if (!member) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners can update member roles' });
      return;
    }

    if (!role) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Role is required' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('organization_members')
      .update({ role })
      .eq('org_id', id)
      .eq('user_id', targetUserId)
      .select()
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Member not found' });
      return;
    }

    res.status(200).json({ member: data });
  } catch (error) {
    console.error('[Organizations] Update member error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to update member role' });
  }
});

/**
 * POST /api/organizations/:id/seats
 * Add seats to organization (solo owner/admin)
 */
router.post('/:id/seats', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;
    const { seats, billingCycle } = req.body || {};

    const member = await requireOrganizationMembership(userId, id, ['owner', 'admin']);
    if (!member) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners and admins can add seats' });
      return;
    }

    if (!seats || seats <= 0) {
      res
        .status(400)
        .json({ error: 'VALIDATION_ERROR', message: 'Seats must be a positive number' });
      return;
    }

    // Obtener organización actual
    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .select('size, settings')
      .eq('id', id)
      .single();

    if (orgError || !org) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found' });
      return;
    }

    // Actualizar número de seats
    const newTotalSeats = (org.size || 0) + seats;
    const { data: updatedOrg, error: updateError } = await supabaseAdmin
      .from('organizations')
      .update({
        size: newTotalSeats,
        settings: {
          ...org.settings,
          last_seat_update: new Date().toISOString(),
          billing_cycle: billingCycle || org.settings?.billing_cycle || 'monthly',
        },
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError || !updatedOrg) {
      console.error('[Organizations] Add seats error:', updateError);
      res
        .status(400)
        .json({ error: 'UPDATE_FAILED', message: updateError?.message || 'Failed to add seats' });
      return;
    }

    res.status(200).json({
      organization: updatedOrg,
      seats_added: seats,
      total_seats: newTotalSeats,
    });
  } catch (error) {
    console.error('[Organizations] Add seats error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to add seats' });
  }
});

/**
 * DELETE /api/organizations/:id/members/:userId
 * Remove member from organization (solo owner)
 */
router.delete('/:id/members/:userId', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const targetUserId = req.params.userId as string;
    const currentUserId = req.user!.id;

    const member = await requireOrganizationMembership(currentUserId, id, ['owner']);
    if (!member) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners can remove members' });
      return;
    }

    const { error } = await supabaseAdmin
      .from('organization_members')
      .delete()
      .eq('org_id', id)
      .eq('user_id', targetUserId);

    if (error) {
      console.error('[Organizations] Remove member error:', error);
      res.status(400).json({ error: 'REMOVE_FAILED', message: error.message });
      return;
    }

    res.status(200).json({ message: 'Member removed successfully' });
  } catch (error) {
    console.error('[Organizations] Remove member error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to remove member' });
  }
});

/**
 * GET /api/organizations/:id/bulk-import/template
 * Get CSV template for bulk user import
 */
router.get('/:id/bulk-import/template', async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const userId = req.user!.id;

    const member = await requireOrganizationMembership(userId, id, ['owner', 'admin']);
    if (!member) {
      res
        .status(403)
        .json({ error: 'FORBIDDEN', message: 'Only owners and admins can access bulk import' });
      return;
    }

    const template = generateCSVTemplate();

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="byebut-bulk-import-template.csv"');
    res.status(200).send(template);
  } catch (error) {
    console.error('[Organizations] Get template error:', error);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to generate template' });
  }
});

/**
 * POST /api/organizations/:id/bulk-import
 * Bulk import users from CSV (solo owner/admin)
 */
router.post(
  '/:id/bulk-import',
  validateBody(schemas.bulkImport),
  async (req: Request, res: Response) => {
    try {
      const id = req.params.id as string;
      const userId = req.user!.id;
      const { csvContent, defaultRole, sendInvitations, skipExisting } = req.body;

      const member = await requireOrganizationMembership(userId, id, ['owner', 'admin']);
      if (!member) {
        res
          .status(403)
          .json({ error: 'FORBIDDEN', message: 'Only owners and admins can bulk import users' });
        return;
      }

      if (!csvContent) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'CSV content is required' });
        return;
      }

      // Validate CSV content size (max 5MB)
      if (csvContent.length > 5 * 1024 * 1024) {
        res
          .status(400)
          .json({ error: 'VALIDATION_ERROR', message: 'CSV content too large (max 5MB)' });
        return;
      }

      const result = await bulkImportUsers(
        csvContent,
        {
          organizationId: id,
          defaultRole: defaultRole || 'member',
          sendInvitations: sendInvitations !== false,
          skipExisting: skipExisting !== false,
        },
        {
          ipAddress: extractIp(req) ?? undefined,
          userAgent: req.headers['user-agent'] ?? undefined,
          userId,
        }
      );

      if (!result.success) {
        res.status(400).json({
          error: 'IMPORT_PARTIAL_FAILURE',
          message: 'Import completed with errors',
          result,
        });
        return;
      }

      res.status(200).json({
        message: 'Bulk import completed successfully',
        result,
      });
    } catch (error) {
      console.error('[Organizations] Bulk import error:', error);
      res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to bulk import users' });
    }
  }
);

export default router;
