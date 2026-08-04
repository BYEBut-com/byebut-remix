/**
 * ByeBut Backend - Organizations Routes
 * Datos 100% reales – sin mocks – multi-tenant
 *
 * Enterprise organization management con multi-tenancy real.
 * Todas las rutas requieren autenticación y usan RLS.
 *
 * Endpoints:
 *   POST   /api/organizations                    - Create organization (usa función create_organization_with_owner)
 *   GET    /api/organizations                    - List user's organizations (via organization_members)
 *   GET    /api/organizations/:id                - Get organization details
 *   PUT    /api/organizations/:id                - Update organization
 *   DELETE /api/organizations/:id                - Delete organization
 *   GET    /api/organizations/:id/metrics       - Get organization metrics
 *   GET    /api/organizations/:id/esg-report    - Get ESG report
 *   POST   /api/organizations/:id/members       - Invite member
 *   PUT    /api/organizations/:id/members/:userId - Update member role
 *   DELETE /api/organizations/:id/members/:userId - Remove member
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody, schemas } from '../middleware/validation.js';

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

    // Generar slug desde name si no se proporciona
    const finalSlug = slug || name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

    // Usar la función create_organization_with_owner
    const { data, error } = await supabaseAdmin.rpc('create_organization_with_owner', {
      p_name: name.trim(),
      p_slug: finalSlug,
      p_plan_tier: plan_tier || 'free',
      p_industry: industry || null,
      p_size: size || 1,
      p_country: country || 'UY',
      p_timezone: timezone || 'America/Montevideo',
      p_settings: settings || {}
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
      res.status(500).json({ error: 'RETRIEVE_FAILED', message: 'Failed to retrieve created organization' });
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
      .select(`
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
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[Organizations] List error:', error);
      res.status(400).json({ error: 'LIST_FAILED', message: error.message });
      return;
    }

    const organizations = (data || []).map((member: any) => ({
      ...member.organizations,
      user_role: member.role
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
    const { id } = req.params;
    const userId = req.user!.id;

    // Verificar que el usuario es miembro
    const { data: memberData, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', id)
      .eq('user_id', userId)
      .single();

    if (memberError || !memberData) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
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

    res.status(200).json({ organization: { ...data, user_role: memberData.role } });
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
    const { id } = req.params;
    const userId = req.user!.id;
    const updates = req.body || {};

    // Verificar que el usuario es owner o admin
    const { data: memberData, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', id)
      .eq('user_id', userId)
      .single();

    if (memberError || !memberData || !['owner', 'admin'].includes(memberData.role)) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners and admins can update organization' });
      return;
    }

    // Solo permitir campos específicos
    const allowedFields = ['name', 'industry', 'size', 'country', 'timezone', 'settings'];
    const sanitizedUpdates: Record<string, any> = {};
    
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
      res.status(404).json({ error: 'NOT_FOUND', message: 'Organization not found or access denied' });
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
    const { id } = req.params;
    const userId = req.user!.id;

    // Verificar que el usuario es owner
    const { data: memberData, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', id)
      .eq('user_id', userId)
      .single();

    if (memberError || !memberData || memberData.role !== 'owner') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners can delete organization' });
      return;
    }

    const { error } = await supabaseAdmin
      .from('organizations')
      .delete()
      .eq('id', id);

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
    const { id } = req.params;
    const userId = req.user!.id;
    const { from, to } = req.query;

    // Verificar que el usuario es miembro
    const { data: memberData, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', id)
      .eq('user_id', userId)
      .single();

    if (memberError || !memberData) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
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
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Failed to get organization metrics' });
  }
});

/**
 * GET /api/organizations/:id/esg-report
 * Get ESG report for organization
 */
router.get('/:id/esg-report', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const { period } = req.query;

    // Verificar que el usuario es miembro
    const { data: memberData, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', id)
      .eq('user_id', userId)
      .single();

    if (memberError || !memberData) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'You are not a member of this organization' });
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
        res.status(404).json({ error: 'NOT_FOUND', message: 'No ESG report found for this organization' });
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
    const { id } = req.params;
    const userId = req.user!.id;
    const { email, role } = req.body || {};

    // Verificar que el usuario es owner o admin
    const { data: memberData, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', id)
      .eq('user_id', userId)
      .single();

    if (memberError || !memberData || !['owner', 'admin'].includes(memberData.role)) {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners and admins can invite members' });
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
        invited_at: new Date().toISOString()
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
    const { id, userId } = req.params;
    const currentUserId = req.user!.id;
    const { role } = req.body || {};

    // Verificar que el usuario actual es owner
    const { data: memberData, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', id)
      .eq('user_id', currentUserId)
      .single();

    if (memberError || !memberData || memberData.role !== 'owner') {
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
      .eq('user_id', userId)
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
 * DELETE /api/organizations/:id/members/:userId
 * Remove member from organization (solo owner)
 */
router.delete('/:id/members/:userId', async (req: Request, res: Response) => {
  try {
    const { id, userId } = req.params;
    const currentUserId = req.user!.id;

    // Verificar que el usuario actual es owner
    const { data: memberData, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('org_id', id)
      .eq('user_id', currentUserId)
      .single();

    if (memberError || !memberData || memberData.role !== 'owner') {
      res.status(403).json({ error: 'FORBIDDEN', message: 'Only owners can remove members' });
      return;
    }

    const { error } = await supabaseAdmin
      .from('organization_members')
      .delete()
      .eq('org_id', id)
      .eq('user_id', userId);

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

export default router;
