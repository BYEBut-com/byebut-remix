import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuthDevBypass, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

const uuidSchema = z.string().uuid();
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsedDate = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === value;
  }, 'Expected a valid ISO date');

const campaignSchema = z
  .object({
    org_id: uuidSchema,
    name: z.string().trim().min(1).max(200),
    budget_usd: z.coerce.number().positive().finite(),
    targeting_config: z
      .record(z.string(), z.unknown())
      .nullish()
      .transform((value) => value ?? {}),
    start_date: dateSchema,
    end_date: dateSchema,
  })
  .refine((campaign) => campaign.end_date >= campaign.start_date, {
    path: ['end_date'],
    message: 'end_date must be on or after start_date',
  });

const creativeSchema = z.object({
  name: z.string().trim().min(1).max(200),
  type: z.enum(['image', 'video']),
  media_url: z.string().trim().min(1),
  cta_url: z.string().nullable().optional(),
  metadata: z
    .record(z.string(), z.unknown())
    .nullish()
    .transform((value) => value ?? {}),
});

router.use(requireAuthDevBypass);

async function findActiveOrganizationMember(userId: string, orgId: string) {
  const { data, error } = await supabaseAdmin
    .from('organization_members')
    .select('role')
    .eq('user_id', userId)
    .eq('org_id', orgId)
    .not('accepted_at', 'is', null)
    .maybeSingle();

  if (error) throw error;
  return data;
}

/**
 * POST /api/v1/ads/campaigns
 * Crea una nueva campaña publicitaria
 */
router.post('/campaigns', async (req: Request, res: Response) => {
  try {
    const input = campaignSchema.safeParse(req.body);
    if (!input.success) {
      return res.status(400).json({ error: 'Invalid campaign data', details: input.error.issues });
    }
    const { org_id, name, budget_usd, targeting_config, start_date, end_date } = input.data;
    const userId = (req as AuthenticatedRequest).user!.id;

    // Verificar que el usuario es owner/admin de la org
    const member = await findActiveOrganizationMember(userId, org_id);

    if (!member || (member.role !== 'owner' && member.role !== 'admin')) {
      return res.status(403).json({ error: 'Only owners and admins can create campaigns' });
    }

    // Crear campaña
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .insert({
        org_id,
        name,
        budget_usd,
        targeting_config: targeting_config || {},
        start_date,
        end_date,
        status: 'draft',
      })
      .select()
      .single();

    if (campaignError) {
      console.error('Ad campaign creation error:', campaignError);
      return res.status(500).json({ error: 'Failed to create campaign' });
      return;
    }

    return res.json(campaign);
  } catch (error) {
    console.error('Ad campaign create error:', error);
    return res.status(500).json({ error: 'Failed to create campaign' });
  }
});

/**
 * GET /api/v1/ads/campaigns
 * Lista las campañas de una organización
 */
router.get('/campaigns', async (req: Request, res: Response) => {
  try {
    const orgIdResult = uuidSchema.safeParse(req.query.org_id);

    if (!orgIdResult.success) {
      return res.status(400).json({ error: 'A valid org_id parameter is required' });
    }
    const org_id = orgIdResult.data;
    const userId = (req as AuthenticatedRequest).user!.id;

    // Verificar que el usuario es miembro de la org
    const member = await findActiveOrganizationMember(userId, org_id);

    if (!member) {
      return res.status(403).json({ error: 'Not a member of this organization' });
    }

    // Listar campañas
    const { data: campaigns, error: campaignsError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('*')
      .eq('org_id', org_id)
      .order('created_at', { ascending: false });

    if (campaignsError) {
      console.error('Ad campaigns list error:', campaignsError);
      return res.status(500).json({ error: 'Failed to list campaigns' });
    }

    return res.json({ campaigns });
  } catch (error) {
    console.error('Ad campaigns list error:', error);
    return res.status(500).json({ error: 'Failed to list campaigns' });
  }
});

/**
 * GET /api/v1/ads/campaigns/:id
 * Obtiene una campaña específica
 */
router.get('/campaigns/:id', async (req: Request, res: Response) => {
  try {
    const idResult = uuidSchema.safeParse(req.params.id);
    if (!idResult.success) {
      return res.status(400).json({ error: 'A valid campaign id is required' });
    }
    const id = idResult.data;
    const userId = (req as AuthenticatedRequest).user!.id;

    // Obtener campaña
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('*')
      .eq('id', id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    // Verificar acceso
    const member = await findActiveOrganizationMember(userId, campaign.org_id);

    if (!member) {
      return res.status(403).json({ error: 'Not a member of this organization' });
    }

    return res.json(campaign);
  } catch (error) {
    console.error('Ad campaign get error:', error);
    return res.status(500).json({ error: 'Failed to get campaign' });
  }
});

/**
 * POST /api/v1/ads/campaigns/:id/creatives
 * Crea un creativo para una campaña
 */
router.post('/campaigns/:id/creatives', async (req: Request, res: Response) => {
  try {
    const campaignIdResult = uuidSchema.safeParse(req.params.id);
    const input = creativeSchema.safeParse(req.body);
    if (!campaignIdResult.success) {
      return res.status(400).json({ error: 'A valid campaign id is required' });
    }
    if (!input.success) {
      return res.status(400).json({ error: 'Invalid creative data', details: input.error.issues });
    }
    const campaign_id = campaignIdResult.data;
    const { name, type, media_url, cta_url, metadata } = input.data;
    const userId = (req as AuthenticatedRequest).user!.id;

    // Verificar acceso a la campaña
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const member = await findActiveOrganizationMember(userId, campaign.org_id);

    if (!member || (member.role !== 'owner' && member.role !== 'admin')) {
      return res.status(403).json({ error: 'Only owners and admins can create creatives' });
    }

    // Crear creativo
    const { data: creative, error: creativeError } = await supabaseAdmin
      .from('ad_creatives')
      .insert({
        campaign_id,
        name,
        type,
        media_url,
        cta_url,
        metadata: metadata || {},
      })
      .select()
      .single();

    if (creativeError) {
      console.error('Ad creative creation error:', creativeError);
      return res.status(500).json({ error: 'Failed to create creative' });
    }

    return res.json(creative);
  } catch (error) {
    console.error('Ad creative create error:', error);
    return res.status(500).json({ error: 'Failed to create creative' });
  }
});

/**
 * GET /api/v1/ads/campaigns/:id/creatives
 * Lista los creativos de una campaña
 */
router.get('/campaigns/:id/creatives', async (req: Request, res: Response) => {
  try {
    const campaignIdResult = uuidSchema.safeParse(req.params.id);
    if (!campaignIdResult.success) {
      return res.status(400).json({ error: 'A valid campaign id is required' });
    }
    const campaign_id = campaignIdResult.data;
    const userId = (req as AuthenticatedRequest).user!.id;

    // Verificar acceso a la campaña
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const member = await findActiveOrganizationMember(userId, campaign.org_id);

    if (!member) {
      return res.status(403).json({ error: 'Not a member of this organization' });
    }

    // Listar creativos
    const { data: creatives, error: creativesError } = await supabaseAdmin
      .from('ad_creatives')
      .select('*')
      .eq('campaign_id', campaign_id)
      .order('created_at', { ascending: false });

    if (creativesError) {
      console.error('Ad creatives list error:', creativesError);
      return res.status(500).json({ error: 'Failed to list creatives' });
    }

    return res.json({ creatives });
  } catch (error) {
    console.error('Ad creatives list error:', error);
    return res.status(500).json({ error: 'Failed to list creatives' });
  }
});

/**
 * GET /api/v1/ads/campaigns/:id/impressions
 * Lista las impresiones de una campaña (proof-of-play)
 */
router.get('/campaigns/:id/impressions', async (req: Request, res: Response) => {
  try {
    const campaignIdResult = uuidSchema.safeParse(req.params.id);
    if (!campaignIdResult.success) {
      return res.status(400).json({ error: 'A valid campaign id is required' });
    }
    const campaign_id = campaignIdResult.data;
    const userId = (req as AuthenticatedRequest).user!.id;

    // Verificar acceso a la campaña
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const member = await findActiveOrganizationMember(userId, campaign.org_id);

    if (!member) {
      return res.status(403).json({ error: 'Not a member of this organization' });
    }

    // Listar impresiones
    const { data: impressions, error: impressionsError } = await supabaseAdmin
      .from('ad_impressions')
      .select('*')
      .eq('campaign_id', campaign_id)
      .order('started_at', { ascending: false })
      .limit(100);

    if (impressionsError) {
      console.error('Ad impressions list error:', impressionsError);
      return res.status(500).json({ error: 'Failed to list impressions' });
    }

    return res.json({ impressions });
  } catch (error) {
    console.error('Ad impressions list error:', error);
    return res.status(500).json({ error: 'Failed to list impressions' });
  }
});

/**
 * POST /api/v1/ads/campaigns/:id/start
 * Inicia una campaña (cambia status a 'live')
 */
router.post('/campaigns/:id/start', async (req: Request, res: Response) => {
  try {
    const campaignIdResult = uuidSchema.safeParse(req.params.id);
    if (!campaignIdResult.success) {
      return res.status(400).json({ error: 'A valid campaign id is required' });
    }
    const campaign_id = campaignIdResult.data;
    const userId = (req as AuthenticatedRequest).user!.id;

    // Verificar acceso y permisos
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id, status')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const member = await findActiveOrganizationMember(userId, campaign.org_id);

    if (!member || (member.role !== 'owner' && member.role !== 'admin')) {
      return res.status(403).json({ error: 'Only owners and admins can start campaigns' });
    }

    if (campaign.status !== 'draft' && campaign.status !== 'paused') {
      return res
        .status(400)
        .json({ error: 'Campaign can only be started from draft or paused status' });
    }

    // Actualizar status a 'live'
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('ad_campaigns')
      .update({ status: 'live' })
      .eq('id', campaign_id)
      .select()
      .single();

    if (updateError) {
      console.error('Ad campaign start error:', updateError);
      return res.status(500).json({ error: 'Failed to start campaign' });
    }

    return res.json(updated);
  } catch (error) {
    console.error('Ad campaign start error:', error);
    return res.status(500).json({ error: 'Failed to start campaign' });
  }
});

/**
 * POST /api/v1/ads/campaigns/:id/pause
 * Pausa una campaña (cambia status a 'paused')
 */
router.post('/campaigns/:id/pause', async (req: Request, res: Response) => {
  try {
    const campaignIdResult = uuidSchema.safeParse(req.params.id);
    if (!campaignIdResult.success) {
      return res.status(400).json({ error: 'A valid campaign id is required' });
    }
    const campaign_id = campaignIdResult.data;
    const userId = (req as AuthenticatedRequest).user!.id;

    // Verificar acceso y permisos
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id, status')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const member = await findActiveOrganizationMember(userId, campaign.org_id);

    if (!member || (member.role !== 'owner' && member.role !== 'admin')) {
      return res.status(403).json({ error: 'only owners and admins can pause campaigns' });
    }

    if (campaign.status !== 'live') {
      return res.status(400).json({ error: 'Campaign can only be paused from live status' });
    }

    // Actualizar status a 'paused'
    const { data: updated, error: updateError } = await supabaseAdmin
      .from('ad_campaigns')
      .update({ status: 'paused' })
      .eq('id', campaign_id)
      .select()
      .single();

    if (updateError) {
      console.error('Ad campaign pause error:', updateError);
      return res.status(500).json({ error: 'Failed to pause campaign' });
    }

    return res.json(updated);
  } catch (error) {
    console.error('Ad campaign pause error:', error);
    return res.status(500).json({ error: 'Failed to pause campaign' });
  }
});

export default router;
