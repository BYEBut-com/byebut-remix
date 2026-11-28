import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../services/logger.js';
import { requireMultiTenant } from '../middleware/extractTenantId.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { buildOrgCarbonReport } from '../services/carbonOrgReport.js';

// === Zod Schemas ===

const CreateOrganizationSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z
    .string()
    .min(1)
    .max(50)
    .regex(/^[a-z0-9-]+$/)
    .optional(),
});

const UpdateOrganizationSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  billing_email: z.string().email().optional(),
});

const InviteMemberSchema = z
  .object({
    user_email: z.string().email().optional(),
    email: z.string().email().optional(),
    role: z.enum(['admin', 'member']).optional(),
  })
  .refine((d) => d.user_email || d.email, {
    message: 'user_email o email requerido',
  });

// === Router ===

const router = Router();

/** Rol del usuario en la org: 'owner' si es owner_id/owner_user_id, si no el de organization_members. */
async function getOrgRole(orgId: string, userId: string): Promise<string | null> {
  const { data: org } = await supabaseAdmin
    .from('organizations')
    .select('owner_id, owner_user_id')
    .eq('id', orgId)
    .maybeSingle();
  if (!org) return null;
  if (org.owner_id === userId || org.owner_user_id === userId) return 'owner';
  const { data: member } = await supabaseAdmin
    .from('organization_members')
    .select('role')
    .eq('org_id', orgId)
    .eq('user_id', userId)
    .not('accepted_at', 'is', null)
    .maybeSingle();
  return member?.role ?? null;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // combining diacritical marks
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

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
    // Organizaciones propias + membresías activas
    const { data: memberships, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('org_id, role')
      .eq('user_id', user.id)
      .not('accepted_at', 'is', null);

    if (memberError) {
      logger.error('GET /organizations: membership query failed', {
        error: memberError.message,
        user_id: user.id,
      });
    }

    const memberIds = new Set((memberships ?? []).map((m: any) => m.org_id));
    const roleByOrg = new Map((memberships ?? []).map((m: any) => [m.org_id, m.role]));

    const { data: owned, error: ownedError } = await supabaseAdmin
      .from('organizations')
      .select('id, name, slug, owner_id, owner_user_id, plan_tier, created_at')
      .or(`owner_id.eq.${user.id},owner_user_id.eq.${user.id}`);

    if (ownedError) {
      logger.error('GET /organizations: owned query failed', {
        error: ownedError.message,
        user_id: user.id,
      });
      return res.status(500).json({ error: 'Failed to fetch organizations' });
    }

    const { data: memberOrgs, error: orgsError } = memberIds.size
      ? await supabaseAdmin
          .from('organizations')
          .select('id, name, slug, owner_id, owner_user_id, plan_tier, created_at')
          .in('id', [...memberIds])
      : { data: [], error: null };

    if (orgsError) {
      logger.error('GET /organizations: member orgs query failed', {
        error: orgsError.message,
        user_id: user.id,
      });
    }

    const merged = new Map<string, any>();
    for (const o of [...(owned ?? []), ...(memberOrgs ?? [])]) {
      if (o?.id) merged.set(o.id, o);
    }

    // Shape consumido por OrgContext (landing-next): tier/role/is_active.
    const organizations = [...merged.values()].map((o: any) => ({
      id: o.id,
      name: o.name,
      slug: o.slug,
      owner_id: o.owner_id ?? o.owner_user_id ?? null,
      tier: o.plan_tier ?? 'free',
      role:
        o.owner_id === user.id || o.owner_user_id === user.id
          ? 'owner'
          : (roleByOrg.get(o.id) ?? 'member'),
      is_active: true,
      created_at: o.created_at,
    }));

    res.json({ data: organizations, organizations });
  } catch (error) {
    logger.error('GET /organizations: Error', error, { user_id: user.id });
    res.status(500).json({ error: 'Failed to fetch organizations' });
  }

  return;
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

    const baseSlug = body.slug ?? `${slugify(body.name)}-${Date.now().toString(36)}`;

    const { data: org, error: orgError } = await supabaseAdmin
      .from('organizations')
      .insert({
        name: body.name,
        slug: baseSlug,
        owner_id: user.id,
        owner_user_id: user.id,
        plan_tier: 'free',
        plan_type: 'free',
        total_members: 1,
      })
      .select('id, name, slug, owner_id, plan_tier, created_at')
      .single();

    if (orgError) {
      logger.error('POST /organizations: insert failed', {
        error: orgError.message,
        user_id: user.id,
      });
      return res.status(400).json({ error: 'Failed to create organization' });
    }

    // El owner queda como miembro aceptado (role enum: member|admin|owner)
    const { error: memberError } = await supabaseAdmin.from('organization_members').insert({
      org_id: org.id,
      user_id: user.id,
      role: 'owner',
      invited_at: new Date().toISOString(),
      accepted_at: new Date().toISOString(),
    });

    if (memberError) {
      logger.error('POST /organizations: owner membership failed', {
        error: memberError.message,
        org_id: org.id,
      });
      await supabaseAdmin.from('organizations').delete().eq('id', org.id);
      return res.status(500).json({ error: 'Failed to create organization membership' });
    }

    res.status(201).json(org);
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

  return;
});

/**
 * GET /api/v1/organizations/:id
 * Get organization details
 */
router.get('/:id', requireMultiTenant, async (req: Request<{ id: string }>, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (!user) {
    logger.warn('GET /organizations/:id: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const role = await getOrgRole(id, user.id);
    if (!role) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { data: org, error } = await supabaseAdmin
      .from('organizations')
      .select(
        'id, name, slug, owner_id, owner_user_id, plan_tier, plan_type, industry, size, country, email, phone, website, billing_email, subscription_status, trial_ends_at, total_members, created_at, updated_at'
      )
      .eq('id', id)
      .maybeSingle();

    if (error) {
      logger.error('GET /organizations/:id: query failed', { error: error.message, org_id: id });
      return res.status(500).json({ error: 'Failed to fetch organization' });
    }
    if (!org) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    res.json({ ...org, role });
  } catch (error) {
    logger.error('GET /organizations/:id: Error', error, { user_id: user.id, org_id: id });
    res.status(500).json({ error: 'Failed to fetch organization' });
  }

  return;
});

// PUT /demo — modo demo del EnterpriseOnboardingWizard (branding step).
// DEBE registrarse ANTES de PUT /:id: si no, Express matchea id='demo' y
// cae en el handler de update real (wiring fix auditoría 2026-11-27).
// No persiste nada — responde `demo: true` para que el front lo etiquete.
router.put('/demo', (_req: Request, res: Response) => {
  res.json({
    demo: true,
    updated: false,
    note: 'Demo mode: nothing was persisted. Create a real organization to save branding.',
  });
});

/**
 * PUT /api/v1/organizations/:id
 * Update organization (owner only)
 */
router.put('/:id', requireMultiTenant, async (req: Request<{ id: string }>, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (!user) {
    logger.warn('PUT /organizations/:id: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const body = UpdateOrganizationSchema.parse(req.body);

    const role = await getOrgRole(id, user.id);
    if (role !== 'owner' && role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) update.name = body.name;
    if (body.billing_email !== undefined) update.billing_email = body.billing_email;

    const { data: org, error } = await supabaseAdmin
      .from('organizations')
      .update(update)
      .eq('id', id)
      .select('id, name, slug, plan_tier, billing_email, updated_at')
      .maybeSingle();

    if (error) {
      logger.error('PUT /organizations/:id: update failed', { error: error.message, org_id: id });
      return res.status(500).json({ error: 'Failed to update organization' });
    }
    if (!org) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    res.json(org);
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

  return;
});

/**
 * DELETE /api/v1/organizations/:id
 * Delete organization (owner only)
 */
router.delete('/:id', requireMultiTenant, async (req: Request<{ id: string }>, res: Response) => {
  const user = (req as any).user;
  const { id } = req.params;

  if (!user) {
    logger.warn('DELETE /organizations/:id: Missing user', { path: req.path });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const role = await getOrgRole(id, user.id);
    if (role !== 'owner') {
      return res.status(403).json({ error: 'Only the owner can delete an organization' });
    }

    // Borrar membresías primero por si no hay cascade
    await supabaseAdmin.from('organization_members').delete().eq('org_id', id);

    const { error } = await supabaseAdmin.from('organizations').delete().eq('id', id);
    if (error) {
      logger.error('DELETE /organizations/:id: delete failed', {
        error: error.message,
        org_id: id,
      });
      return res.status(500).json({ error: 'Failed to delete organization' });
    }

    res.status(204).send();
  } catch (error) {
    logger.error('DELETE /organizations/:id: Error', error, { user_id: user.id, org_id: id });
    res.status(500).json({ error: 'Failed to delete organization' });
  }

  return;
});

/**
 * GET /api/v1/organizations/:id/members
 * List organization members
 */
router.get(
  '/:id/members',
  requireMultiTenant,
  async (req: Request<{ id: string }>, res: Response) => {
    const user = (req as any).user;
    const { id } = req.params;

    if (!user) {
      logger.warn('GET /organizations/:id/members: Missing user', { path: req.path });
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const role = await getOrgRole(id, user.id);
      if (!role) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const { data: members, error } = await supabaseAdmin
        .from('organization_members')
        .select('org_id, user_id, role, invited_at, accepted_at')
        .eq('org_id', id)
        .order('accepted_at', { ascending: true });

      if (error) {
        logger.error('GET /organizations/:id/members: query failed', {
          error: error.message,
          org_id: id,
        });
        return res.status(500).json({ error: 'Failed to fetch organization members' });
      }

      // Enriquecer con email vía Auth admin (una sola llamada) — el dashboard
      // muestra user_email y usa `id` (= user_id) para DELETE/PATCH.
      const { data: usersPage } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      const emailById = new Map((usersPage?.users ?? []).map((u) => [u.id, u.email ?? null]));
      const enriched = (members ?? []).map((m: any) => ({
        ...m,
        id: m.user_id,
        user_email: emailById.get(m.user_id) ?? null,
      }));

      // Shape esperado por org-admin/page.tsx y EnterpriseDashboard:
      // { members: [...], pending_invites: [...] } (no hay tabla de invites).
      res.json({ members: enriched, pending_invites: [] });
    } catch (error) {
      logger.error('GET /organizations/:id/members: Error', error, {
        user_id: user.id,
        org_id: id,
      });
      res.status(500).json({ error: 'Failed to fetch organization members' });
    }

    return;
  }
);

/**
 * POST /api/v1/organizations/:id/members
 * Invite member to organization
 */
router.post(
  '/:id/members',
  requireMultiTenant,
  async (req: Request<{ id: string }>, res: Response) => {
    const user = (req as any).user;
    const { id } = req.params;

    if (!user) {
      logger.warn('POST /organizations/:id/members: Missing user', { path: req.path });
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const body = InviteMemberSchema.parse(req.body);
      const role = body.role || 'member';
      const inviteEmail = body.user_email ?? body.email!;

      const callerRole = await getOrgRole(id, user.id);
      if (callerRole !== 'owner' && callerRole !== 'admin') {
        return res.status(403).json({ error: 'Only admins can add members' });
      }

      // Resolver email → user_id via Supabase Auth admin
      const { data: usersPage } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      const target = usersPage?.users?.find(
        (u) => u.email?.toLowerCase() === inviteEmail.toLowerCase()
      );
      if (!target) {
        return res.status(404).json({
          error: 'User not found',
          message: 'No registered user with that email',
        });
      }

      const now = new Date().toISOString();
      const { data: member, error } = await supabaseAdmin
        .from('organization_members')
        .upsert(
          {
            org_id: id,
            user_id: target.id,
            role,
            invited_at: now,
            accepted_at: now,
          },
          { onConflict: 'org_id,user_id' }
        )
        .select('org_id, user_id, role, invited_at, accepted_at')
        .single();

      if (error) {
        logger.error('POST /organizations/:id/members: insert failed', {
          error: error.message,
          org_id: id,
        });
        return res.status(500).json({ error: 'Failed to add member' });
      }

      res.status(201).json({ member, email: inviteEmail });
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

    return;
  }
);

const UpdateMemberRoleSchema = z.object({
  role: z.enum(['admin', 'member', 'viewer']),
});

// PATCH y PUT /:id/members/:userId — cambio de rol.
// api.ts usa PUT, org-admin/page.tsx usa PATCH: se aceptan ambos.
const updateMemberRole = async (req: Request<{ id: string; userId: string }>, res: Response) => {
  const user = (req as any).user;
  const { id, userId } = req.params;

  if (!user) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const body = UpdateMemberRoleSchema.parse(req.body);

    const callerRole = await getOrgRole(id, user.id);
    if (callerRole !== 'owner' && callerRole !== 'admin') {
      return res.status(403).json({ error: 'Only admins can change roles' });
    }

    // El owner no puede ser degradado por esta vía
    const { data: org } = await supabaseAdmin
      .from('organizations')
      .select('owner_id, owner_user_id')
      .eq('id', id)
      .maybeSingle();
    if (org && (org.owner_id === userId || org.owner_user_id === userId)) {
      return res.status(400).json({ error: 'Cannot change the organization owner role' });
    }

    const { data: member, error } = await supabaseAdmin
      .from('organization_members')
      .update({ role: body.role })
      .eq('org_id', id)
      .eq('user_id', userId)
      .select('org_id, user_id, role, invited_at, accepted_at')
      .single();

    if (error || !member) {
      logger.error('PATCH /organizations/:id/members/:userId: update failed', {
        error: error?.message,
        org_id: id,
        user_id: userId,
      });
      return res.status(404).json({ error: 'Member not found' });
    }

    res.json({ member });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'validation_error', issues: error.issues });
    }
    logger.error('PATCH /organizations/:id/members/:userId: Error', error, {
      org_id: id,
      user_id: userId,
    });
    res.status(500).json({ error: 'Failed to update member role' });
  }

  return;
};

router.patch('/:id/members/:userId', requireMultiTenant, updateMemberRole);
router.put('/:id/members/:userId', requireMultiTenant, updateMemberRole);

/**
 * DELETE /api/v1/organizations/:id/members/:userId
 * Remove member from organization
 */
router.delete(
  '/:id/members/:userId',
  requireMultiTenant,
  async (req: Request<{ id: string; userId: string }>, res: Response) => {
    const user = (req as any).user;
    const { id, userId } = req.params;

    if (!user) {
      logger.warn('DELETE /organizations/:id/members/:userId: Missing user', { path: req.path });
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const callerRole = await getOrgRole(id, user.id);
      if (callerRole !== 'owner' && callerRole !== 'admin') {
        return res.status(403).json({ error: 'Only admins can remove members' });
      }

      // Nadie puede remover al owner por esta vía
      const { data: org } = await supabaseAdmin
        .from('organizations')
        .select('owner_id, owner_user_id')
        .eq('id', id)
        .maybeSingle();
      if (org && (org.owner_id === userId || org.owner_user_id === userId)) {
        return res.status(400).json({ error: 'Cannot remove the organization owner' });
      }

      const { error } = await supabaseAdmin
        .from('organization_members')
        .delete()
        .eq('org_id', id)
        .eq('user_id', userId);

      if (error) {
        logger.error('DELETE /organizations/:id/members/:userId: delete failed', {
          error: error.message,
          org_id: id,
        });
        return res.status(500).json({ error: 'Failed to remove member' });
      }

      res.status(204).send();
    } catch (error) {
      logger.error('DELETE /organizations/:id/members/:userId: Error', error, {
        user_id: user.id,
        org_id: id,
        removed_user_id: userId,
      });
      res.status(500).json({ error: 'Failed to remove member' });
    }

    return;
  }
);

/**
 * GET /api/v1/organizations/:id/metrics?from=YYYY-MM-DD&to=YYYY-MM-DD
 * Serie diaria REAL de organization_metrics (co2_kg, screen_time_hours,
 * burnout_risk_score, focus_score, active_devices). La tabla existe en el
 * schema (ghost_tables_restore) — si nadie escribe todavía, devuelve [].
 * Consumido por organizationsApi.getMetrics / useOrganization.getOrganizationMetrics.
 */
router.get(
  '/:id/metrics',
  requireMultiTenant,
  async (req: Request<{ id: string }>, res: Response) => {
    const user = (req as any).user;
    const { id } = req.params;

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const role = await getOrgRole(id, user.id);
      if (!role) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const { from, to } = req.query as { from?: string; to?: string };
      let query = supabaseAdmin
        .from('organization_metrics')
        .select(
          'id, org_id, date, co2_kg, screen_time_hours, burnout_risk_score, focus_score, active_devices, created_at'
        )
        .eq('org_id', id)
        .order('date', { ascending: true })
        .limit(400);

      if (from) query = query.gte('date', from);
      if (to) query = query.lte('date', to);

      const { data: metrics, error } = await query;
      if (error) {
        logger.error('GET /organizations/:id/metrics: query failed', {
          error: error.message,
          org_id: id,
        });
        return res.status(500).json({ error: 'Failed to fetch organization metrics' });
      }

      res.json({ metrics: metrics ?? [] });
    } catch (error) {
      logger.error('GET /organizations/:id/metrics: Error', error, {
        user_id: user.id,
        org_id: id,
      });
      res.status(500).json({ error: 'Failed to fetch organization metrics' });
    }

    return;
  }
);

/**
 * GET /api/v1/organizations/:id/esg-report?period=YYYY | YYYY-Qn | last365
 * Reporte ESG de la organización. Primero busca un reporte persistido en
 * `esg_reports` (period_start/period_end); si no hay, lo construye EN VIVO
 * con buildOrgCarbonReport (mismo motor que GET /api/v1/carbon/org/:id/report)
 * y lo persiste best-effort para auditoría. `period` default: último año.
 * Consumido por organizationsApi.getEsgReport / useOrganization.getEsgReport.
 */
router.get(
  '/:id/esg-report',
  requireMultiTenant,
  async (req: Request<{ id: string }>, res: Response) => {
    const user = (req as any).user;
    const { id } = req.params;

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    try {
      const role = await getOrgRole(id, user.id);
      if (!role) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      // Resolver ventana temporal desde `period`.
      const periodParam = String(req.query.period ?? '').trim();
      const now = new Date();
      let start: Date;
      let end = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
      );
      const yearMatch = /^(\d{4})$/.exec(periodParam);
      const quarterMatch = /^(\d{4})-Q([1-4])$/.exec(periodParam);
      if (yearMatch) {
        start = new Date(Date.UTC(Number(yearMatch[1]), 0, 1));
        end = new Date(Date.UTC(Number(yearMatch[1]), 11, 31, 23, 59, 59, 999));
      } else if (quarterMatch) {
        const y = Number(quarterMatch[1]);
        const q = Number(quarterMatch[2]);
        start = new Date(Date.UTC(y, (q - 1) * 3, 1));
        end = new Date(Date.UTC(y, q * 3, 0, 23, 59, 59, 999));
      } else {
        // Default / 'last365': último año móvil.
        start = new Date(end.getTime() - 365 * 864e5);
        start.setUTCHours(0, 0, 0, 0);
      }

      // 1) Reporte persistido que cubra exactamente esta ventana.
      const { data: stored } = await supabaseAdmin
        .from('esg_reports')
        .select('*')
        .eq('org_id', id)
        .eq('period_start', start.toISOString().slice(0, 10))
        .eq('period_end', end.toISOString().slice(0, 10))
        .order('generated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (stored) {
        return res.json({ report: stored });
      }

      // 2) Construcción en vivo con el motor de reportes de carbono org.
      const report = (await buildOrgCarbonReport(
        id,
        start.toISOString(),
        end.toISOString()
      )) as Record<string, any>;

      // total_co2_kg para la fila esg_reports = suma de scopes gross (t→kg).
      const gross = (report.scopes_gross_tCO2e ?? {}) as Record<string, any>;
      const totalCo2Kg =
        (Number(gross.scope_1?.value ?? 0) +
          Number(gross.scope_2?.location_based_tCO2e ?? 0) +
          Number(gross.scope_3?.value ?? 0)) *
        1000;

      // Persistencia best-effort: deja rastro auditable del reporte entregado.
      const { data: inserted } = await supabaseAdmin
        .from('esg_reports')
        .insert({
          org_id: id,
          period_start: start.toISOString().slice(0, 10),
          period_end: end.toISOString().slice(0, 10),
          total_co2_kg: totalCo2Kg,
          report_json: report,
        })
        .select('*')
        .maybeSingle();

      res.json({
        report: inserted ?? {
          org_id: id,
          period_start: start.toISOString().slice(0, 10),
          period_end: end.toISOString().slice(0, 10),
          report_json: report,
          generated_at: new Date().toISOString(),
          persisted: false,
        },
      });
    } catch (error) {
      logger.error('GET /organizations/:id/esg-report: Error', error, {
        user_id: user.id,
        org_id: id,
      });
      res.status(500).json({ error: 'Failed to build ESG report' });
    }

    return;
  }
);

// GET /:id/billing — billing a nivel organización NO existe todavía
// (subscriptions son user-scoped). Respuesta honesta: 200 con billing:null
// para que el dashboard muestre empty-state en vez de error (wiring fix 2026-11-13).
router.get(
  '/:id/billing',
  requireMultiTenant,
  async (req: Request<{ id: string }>, res: Response) => {
    res.json({
      organization_id: req.params.id,
      billing: null,
      implemented: false,
      note: 'Org-level billing is not implemented; subscriptions are user-scoped (/api/v1/subscriptions)',
    });
  }
);

// ─── Demo endpoints (EnterpriseOnboardingWizard modo demo) ──────────────────
// Datos de demostración explícitos — NO persisten nada. Responden `demo: true`
// para que el frontend pueda etiquetarlos (wiring fix 2026-11-13).

// GET /demo/bulk-import/template — template CSV para importación demo
router.get('/demo/bulk-import/template', (_req: Request, res: Response) => {
  const csv = [
    'email,role,department',
    'demo.user1@example.com,member,Engineering',
    'demo.user2@example.com,admin,Sales',
  ].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="bulk-import-template.csv"');
  res.send(csv);
});

// POST /demo/bulk-import — acepta el archivo pero no persiste (modo demo)
router.post('/demo/bulk-import', (_req: Request, res: Response) => {
  res.json({
    success: true,
    demo: true,
    imported: 0,
    note: 'Demo mode: nothing was persisted. Create a real organization to import members.',
  });
});

// GET /demo/sso/config — configuración SSO de ejemplo para el wizard demo
router.get('/demo/sso/config', (_req: Request, res: Response) => {
  res.json({
    demo: true,
    provider: 'saml',
    entry_point: 'https://idp.example.com/sso/saml',
    issuer: 'https://byebut.example.com/sp',
    certificate: null,
    note: 'Demo configuration — replace with your real IdP metadata.',
  });
});

// POST /demo/sso/config — el wizard demo envía la config SAML/OIDC elegida.
// No persiste nada (modo demo) — devuelve eco + demo:true (wiring fix 2026-11-27).
router.post('/demo/sso/config', (req: Request, res: Response) => {
  res.json({
    success: true,
    demo: true,
    configured: false,
    received: {
      enabled: req.body?.enabled ?? null,
      provider: req.body?.provider ?? null,
    },
    note: 'Demo mode: SSO configuration was not persisted. Configure SSO on a real organization.',
  });
});

export default router;
