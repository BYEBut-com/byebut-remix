/**
 * Asset Tracker Routes
 * Sistema unificado de tracking de activos con gamificación
 *
 * Endpoints:
 * - GET /api/v1/assets - Listar activos
 * - GET /api/v1/assets/:id - Detalle de activo
 * - POST /api/v1/assets - Crear activo
 * - PUT /api/v1/assets/:id - Actualizar activo
 * - POST /api/v1/assets/:id/recalculate - Recalcular completitud
 * - GET /api/v1/assets/scorecard - Scorecard agregado
 * - GET /api/v1/assets/gamification/leaderboard - Leaderboard
 * - POST /api/v1/assets/:id/complete-milestone - Completar milestone
 * - POST /api/v1/assets/:id/resolve-gap - Resolver gap
 */

import express from 'express';
import type { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { calculateAssetCompleteness } from '../services/assetSyncService.js';

const router = express.Router();
router.use(requireAuth);

type AssetType = 'vertical' | 'product' | 'sidecar' | 'component';
type AssetStatus = 'proposed' | 'in_progress' | 'beta' | 'rc' | 'ga' | 'deprecated';
type AssetStage = 'idea' | 'prototype' | 'mvp' | 'production' | 'scaling';
type PricingTier = 'free' | 'freemium' | 'paid' | 'enterprise';
type GapSeverity = 'critical' | 'high' | 'medium' | 'low';
type GapStatus = 'open' | 'in_progress' | 'resolved' | 'deferred';
type MilestoneStatus = 'pending' | 'in_progress' | 'completed' | 'blocked' | 'cancelled';

interface AssetInventory {
  id: string;
  asset_type: AssetType;
  asset_key: string;
  name: string;
  description?: string;
  category?: string;
  dev_completeness_pct: number;
  prod_completeness_pct: number;
  agent_maturity_pct: number;
  monetization_pct: number;
  status: AssetStatus;
  stage?: AssetStage;
  pricing_tier?: PricingTier;
  mrr_usd?: number;
  revenue_verified: boolean;
  related_agents: any[];
  agent_success_rate?: number;
  agent_avg_latency_ms?: number;
  portfolio_opportunity_id?: string;
  docs_url?: string;
  repo_path?: string;
  xp_points: number;
  level: number;
  badges: string[];
  created_at: string;
  updated_at: string;
}

interface AssetGap {
  id: string;
  asset_id: string;
  category?: string;
  gap_description: string;
  severity: GapSeverity;
  estimated_effort_hours?: number;
  estimated_cost_usd?: number;
  status: GapStatus;
  resolution_notes?: string;
  created_at: string;
  resolved_at?: string;
}

interface AssetMilestone {
  id: string;
  asset_id: string;
  title: string;
  description?: string;
  category?: string;
  target_date?: string;
  completed_at?: string;
  status: MilestoneStatus;
  evidence_url?: string;
  created_at: string;
}

// GET /api/v1/assets - Listar activos con filtros
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const { type, category, status, stage } = req.query;

    let query = supabaseAdmin.from('asset_inventory').select('*');

    if (type) {
      query = query.eq('asset_type', type);
    }
    if (category) {
      query = query.eq('category', category);
    }
    if (status) {
      query = query.eq('status', status);
    }
    if (stage) {
      query = query.eq('stage', stage);
    }

    const { data, error } = await query.order('updated_at', { ascending: false });

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    // Calcular overall_score en tiempo real
    const assetsWithScore = (data as AssetInventory[]).map((asset) => ({
      ...asset,
      overall_score_pct: Math.round(
        (asset.dev_completeness_pct +
          asset.prod_completeness_pct +
          asset.agent_maturity_pct +
          asset.monetization_pct) / 4
      ),
    }));

    res.json({ assets: assetsWithScore });
  })
);

// GET /api/v1/assets/:id - Detalle de activo con milestones y gaps
router.get(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    // Obtener activo
    const { data: asset, error: assetError } = await supabaseAdmin
      .from('asset_inventory')
      .select('*')
      .eq('id', id)
      .single();

    if (assetError || !asset) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }

    // Obtener milestones
    const { data: milestones } = await supabaseAdmin
      .from('asset_milestones')
      .select('*')
      .eq('asset_id', id)
      .order('target_date', { ascending: true, nullsFirst: true });

    // Obtener gaps
    const { data: gaps } = await supabaseAdmin
      .from('asset_gaps')
      .select('*')
      .eq('asset_id', id)
      .order('severity', { ascending: false });

    const assetWithScore = {
      ...asset,
      overall_score_pct: Math.round(
        (asset.dev_completeness_pct +
          asset.prod_completeness_pct +
          asset.agent_maturity_pct +
          asset.monetization_pct) / 4
      ),
      milestones: milestones || [],
      gaps: gaps || [],
    };

    res.json(assetWithScore);
  })
);

// POST /api/v1/assets - Crear nuevo activo
router.post(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const {
      asset_type,
      asset_key,
      name,
      description,
      category,
      portfolio_opportunity_id,
      docs_url,
      repo_path,
    } = req.body;

    if (!asset_type || !asset_key || !name) {
      res.status(400).json({ error: 'asset_type, asset_key, and name are required' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('asset_inventory')
      .insert({
        asset_type,
        asset_key,
        name,
        description,
        category,
        portfolio_opportunity_id,
        docs_url,
        repo_path,
        status: 'proposed',
        stage: 'idea',
        xp_points: 0,
        level: 1,
        badges: [],
      })
      .select()
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.status(201).json(data);
  })
);

// PUT /api/v1/assets/:id - Actualizar activo
router.put(
  '/:id',
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const updates = req.body;

    const { data, error } = await supabaseAdmin
      .from('asset_inventory')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      res.status(404).json({ error: 'Asset not found or update failed' });
      return;
    }

    res.json(data);
  })
);

// POST /api/v1/assets/:id/recalculate - Recalcular completitud
router.post(
  '/:id/recalculate',
  asyncHandler(async (req: Request, res: Response) => {
    const id = String(req.params.id);

    try {
      const recalculated = await calculateAssetCompleteness(id) as any;

      const { data, error } = await supabaseAdmin
        .from('asset_inventory')
        .update(recalculated as any)
        .eq('id', id)
        .select()
        .single();

      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }

      res.json({
        ...data,
        overall_score_pct: Math.round(
          (data.dev_completeness_pct +
            data.prod_completeness_pct +
            data.agent_maturity_pct +
            data.monetization_pct) / 4
        ),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  })
);

// GET /api/v1/assets/scorecard - Scorecard agregado por categoría
router.get(
  '/scorecard',
  asyncHandler(async (_req: Request, res: Response) => {
    const { data: assets } = await supabaseAdmin.from('asset_inventory').select('*');

    if (!assets) {
      res.json({ scorecard: [] });
      return;
    }

    // Agrupar por categoría
    const byCategory = assets.reduce((acc: any, asset: AssetInventory) => {
      const cat = asset.category || 'uncategorized';
      if (!acc[cat]) {
        acc[cat] = {
          category: cat,
          count: 0,
          avg_dev: 0,
          avg_prod: 0,
          avg_agents: 0,
          avg_monetization: 0,
          avg_overall: 0,
          ga_count: 0,
          revenue_verified_count: 0,
        };
      }
      acc[cat].count++;
      acc[cat].avg_dev += asset.dev_completeness_pct;
      acc[cat].avg_prod += asset.prod_completeness_pct;
      acc[cat].avg_agents += asset.agent_maturity_pct;
      acc[cat].avg_monetization += asset.monetization_pct;
      if (asset.status === 'ga') acc[cat].ga_count++;
      if (asset.revenue_verified) acc[cat].revenue_verified_count++;
      return acc;
    }, {});

    const scorecard = Object.values(byCategory).map((cat: any) => ({
      ...cat,
      avg_dev: Math.round(cat.avg_dev / cat.count),
      avg_prod: Math.round(cat.avg_prod / cat.count),
      avg_agents: Math.round(cat.avg_agents / cat.count),
      avg_monetization: Math.round(cat.avg_monetization / cat.count),
      avg_overall: Math.round(
        (cat.avg_dev + cat.avg_prod + cat.avg_agents + cat.avg_monetization) / (cat.count * 4)
      ),
    }));

    res.json({ scorecard });
  })
);

// GET /api/v1/assets/gaps - Listar todos los gaps
router.get(
  '/gaps',
  asyncHandler(async (_req: Request, res: Response) => {
    const { data: gaps, error } = await supabaseAdmin
      .from('asset_gaps')
      .select('*, asset_inventory(name, asset_key, asset_type)')
      .order('severity', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ gaps: gaps || [] });
  })
);

// GET /api/v1/assets/milestones - Listar todos los milestones
router.get(
  '/milestones',
  asyncHandler(async (_req: Request, res: Response) => {
    const { data: milestones, error } = await supabaseAdmin
      .from('asset_milestones')
      .select('*, asset_inventory(name, asset_key, asset_type)')
      .order('target_date', { ascending: true, nullsFirst: true });

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ milestones: milestones || [] });
  })
);

// GET /api/v1/assets/gamification/leaderboard - Leaderboard por XP/level
router.get(
  '/gamification/leaderboard',
  asyncHandler(async (_req: Request, res: Response) => {
    const { data: assets } = await supabaseAdmin
      .from('asset_inventory')
      .select('*')
      .order('xp_points', { ascending: false })
      .limit(20);

    if (!assets) {
      res.json({ leaderboard: [] });
      return;
    }

    const leaderboard = assets.map((asset: AssetInventory, index: number) => ({
      rank: index + 1,
      ...asset,
      overall_score_pct: Math.round(
        (asset.dev_completeness_pct +
          asset.prod_completeness_pct +
          asset.agent_maturity_pct +
          asset.monetization_pct) / 4
      ),
    }));

    res.json({ leaderboard });
  })
);

// POST /api/v1/assets/:id/complete-milestone - Completar milestone (+XP)
router.post(
  '/:id/complete-milestone',
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { milestone_id, evidence_url } = req.body;

    if (!milestone_id) {
      res.status(400).json({ error: 'milestone_id is required' });
      return;
    }

    // Actualizar milestone
    const { error: milestoneError } = await supabaseAdmin
      .from('asset_milestones')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        evidence_url,
      })
      .eq('id', milestone_id)
      .eq('asset_id', id);

    if (milestoneError) {
      res.status(500).json({ error: milestoneError.message });
      return;
    }

    // Otorgar XP (50 XP por milestone)
    const XP_PER_MILESTONE = 50;
    const { data: asset } = await supabaseAdmin
      .from('asset_inventory')
      .select('xp_points, level, badges')
      .eq('id', id)
      .single() as any;

    if (!asset) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }

    const currentBadges = Array.isArray(asset.badges) ? asset.badges : [];
    const newXP = asset.xp_points + XP_PER_MILESTONE;
    const newLevel = Math.floor(newXP / 100) + 1;
    const newBadges = currentBadges.includes('first-milestone')
      ? currentBadges
      : [...currentBadges, 'first-milestone'];

    const { data: updatedAsset, error: updateError } = await supabaseAdmin
      .from('asset_inventory')
      .update({
        xp_points: newXP,
        level: newLevel,
        badges: newBadges,
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      res.status(500).json({ error: updateError.message });
      return;
    }

    res.json({
      asset: updatedAsset,
      xp_gained: XP_PER_MILESTONE,
      level_up: newLevel > asset.level,
    });
  })
);

// POST /api/v1/assets/:id/resolve-gap - Resolver gap (+XP)
router.post(
  '/:id/resolve-gap',
  asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { gap_id, resolution_notes } = req.body;

    if (!gap_id) {
      res.status(400).json({ error: 'gap_id is required' });
      return;
    }

    // Actualizar gap
    const { error: gapError } = await supabaseAdmin
      .from('asset_gaps')
      .update({
        status: 'resolved',
        resolution_notes,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', gap_id)
      .eq('asset_id', id);

    if (gapError) {
      res.status(500).json({ error: gapError.message });
      return;
    }

    // Otorgar XP (100 XP por gap resuelto)
    const XP_PER_GAP = 100;
    const { data: asset } = await supabaseAdmin
      .from('asset_inventory')
      .select('xp_points, level, badges')
      .eq('id', id)
      .single() as any;

    if (!asset) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }

    const newXP = asset.xp_points + XP_PER_GAP;
    const newLevel = Math.floor(newXP / 100) + 1;
    const newBadges = asset.badges.includes('gap-solver')
      ? asset.badges
      : [...asset.badges, 'gap-solver'];

    const { data: updatedAsset, error: updateError } = await supabaseAdmin
      .from('asset_inventory')
      .update({
        xp_points: newXP,
        level: newLevel,
        badges: newBadges,
      })
      .eq('id', id)
      .select()
      .single();

    if (updateError) {
      res.status(500).json({ error: updateError.message });
      return;
    }

    res.json({
      asset: updatedAsset,
      xp_gained: XP_PER_GAP,
      level_up: newLevel > asset.level,
    });
  })
);

export default router;
