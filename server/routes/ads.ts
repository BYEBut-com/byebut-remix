import { Router, Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuthDevBypass, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

/**
 * POST /api/v1/ads/campaigns
 * Crea una nueva campaña publicitaria
 */
router.post('/campaigns', async (req: Request, res: Response) => {
  try {
    const { org_id, name, budget_usd, targeting_config, start_date, end_date } = req.body;
    const user = (req as any).user;

    // Validar campos requeridos
    if (!org_id || !name || !budget_usd || !start_date || !end_date) {
      return res.status(400).json({ 
        error: 'Missing required fields: org_id, name, budget_usd, start_date, end_date' 
      });
      return;
    }

    // Verificar que el usuario es owner/admin de la org
    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('org_id', org_id)
      .eq('accepted_at', null)
      .single();

    if (memberError || !member || (member.role !== 'owner' && member.role !== 'admin')) {
      return res.status(403).json({ error: 'Only owners and admins can create campaigns' });
      return;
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
    res.status(500).json({ error: 'Failed to create campaign' });
  }
});

/**
 * GET /api/v1/ads/campaigns
 * Lista las campañas de una organización
 */
router.get('/campaigns', async (req: Request, res: Response) => {
  try {
    const { org_id } = req.query;
    const user = (req as any).user;

    if (!org_id) {
      return res.status(400).json({ error: 'Missing org_id parameter' });
    }

    // Verificar que el usuario es miembro de la org
    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('org_id', org_id)
      .eq('accepted_at', null)
      .single();

    if (memberError || !member) {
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

    res.json({ campaigns });
  } catch (error) {
    console.error('Ad campaigns list error:', error);
    res.status(500).json({ error: 'Failed to list campaigns' });
  }
});

/**
 * GET /api/v1/ads/campaigns/:id
 * Obtiene una campaña específica
 */
router.get('/campaigns/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const user = (req as any).user;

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
    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('org_id', campaign.org_id)
      .eq('accepted_at', null)
      .single();

    if (memberError || !member) {
      return res.status(403).json({ error: 'Not a member of this organization' });
    }

    return res.json(campaign);
  } catch (error) {
    console.error('Ad campaign get error:', error);
    res.status(500).json({ error: 'Failed to get campaign' });
  }
});

/**
 * POST /api/v1/ads/campaigns/:id/creatives
 * Crea un creativo para una campaña
 */
router.post('/campaigns/:id/creatives', async (req: Request, res: Response) => {
  try {
    const { id: campaign_id } = req.params;
    const { name, type, media_url, cta_url, metadata } = req.body;
    const user = (req as any).user;

    // Validar campos requeridos
    if (!name || !type || !media_url) {
      return res.status(400).json({ 
        error: 'Missing required fields: name, type, media_url' 
      });
    }

    // Validar tipo
    if (!['image', 'video'].includes(type)) {
      return res.status(400).json({ error: 'Type must be "image" or "video"' });
    }

    // Verificar acceso a la campaña
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('org_id', campaign.org_id)
      .eq('accepted_at', null)
      .single();

    if (memberError || !member || (member.role !== 'owner' && member.role !== 'admin')) {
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
    res.status(500).json({ error: 'Failed to create creative' });
  }
});

/**
 * GET /api/v1/ads/campaigns/:id/creatives
 * Lista los creativos de una campaña
 */
router.get('/campaigns/:id/creatives', async (req: Request, res: Response) => {
  try {
    const { id: campaign_id } = req.params;
    const user = (req as any).user;

    // Verificar acceso a la campaña
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('org_id', campaign.org_id)
      .eq('accepted_at', null)
      .single();

    if (memberError || !member) {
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
    res.status(500).json({ error: 'Failed to list creatives' });
  }
});

/**
 * GET /api/v1/ads/campaigns/:id/impressions
 * Lista las impresiones de una campaña (proof-of-play)
 */
router.get('/campaigns/:id/impressions', async (req: Request, res: Response) => {
  try {
    const { id: campaign_id } = req.params;
    const user = (req as any).user;

    // Verificar acceso a la campaña
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('org_id', campaign.org_id)
      .eq('accepted_at', null)
      .single();

    if (memberError || !member) {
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
    res.status(500).json({ error: 'Failed to list impressions' });
  }
});

/**
 * POST /api/v1/ads/campaigns/:id/start
 * Inicia una campaña (cambia status a 'live')
 */
router.post('/campaigns/:id/start', async (req: Request, res: Response) => {
  try {
    const { id: campaign_id } = req.params;
    const user = (req as any).user;

    // Verificar acceso y permisos
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id, status')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('org_id', campaign.org_id)
      .eq('accepted_at', null)
      .single();

    if (memberError || !member || (member.role !== 'owner' && member.role !== 'admin')) {
      return res.status(403).json({ error: 'Only owners and admins can start campaigns' });
    }

    if (campaign.status !== 'draft' && campaign.status !== 'paused') {
      return res.status(400).json({ error: 'Campaign can only be started from draft or paused status' });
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
    res.status(500).json({ error: 'Failed to start campaign' });
  }
});

/**
 * POST /api/v1/ads/campaigns/:id/pause
 * Pausa una campaña (cambia status a 'paused')
 */
router.post('/campaigns/:id/pause', async (req: Request, res: Response) => {
  try {
    const { id: campaign_id } = req.params;
    const user = (req as any).user;

    // Verificar acceso y permisos
    const { data: campaign, error: campaignError } = await supabaseAdmin
      .from('ad_campaigns')
      .select('org_id, status')
      .eq('id', campaign_id)
      .single();

    if (campaignError || !campaign) {
      return res.status(404).json({ error: 'Campaign not found' });
    }

    const { data: member, error: memberError } = await supabaseAdmin
      .from('organization_members')
      .select('role')
      .eq('user_id', user.id)
      .eq('org_id', campaign.org_id)
      .eq('accepted_at', null)
      .single();

    if (memberError || !member || (member.role !== 'owner' && member.role !== 'admin')) {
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
    res.status(500).json({ error: 'Failed to pause campaign' });
  }
});

export default router;
