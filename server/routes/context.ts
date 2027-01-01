/**
 * Context API — configuración de dashboard por segmento + insights IA.
 *
 * Antes `/api/context/*` no existía: useUserContext y AIInsightsPanel recibían
 * 404 en todos sus llamados. Este router implementa los dos endpoints que el
 * frontend consume de verdad:
 *
 *   GET  /api/context/dashboard/:contextType → dashboard_config por segmento
 *        (se alimenta de SEGMENT_METADATA, la fuente de verdad de segmentos)
 *   POST /api/context/rag-query → respuesta de bienestar digital vía Ollama
 *        local (qwen2.5:1.5b-instruct). No hay RAG real todavía: `documents`
 *        vuelve vacío y `insights` trae la respuesta del LLM — honesto.
 *
 * Montado en loader.ts: apiV1Router.use('/context', extractJWT, authenticateUser, ...)
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import { ALL_SEGMENTS, SEGMENT_METADATA, type Segment } from '../config/segments.js';
import { logger } from '../services/logger.js';

const router = Router();
router.use(extractJWT(), authenticateUser());

const OLLAMA_URL = process.env.BYEMIND_URL || process.env.OLLAMA_URL || 'http://localhost:11434';
const CONTEXT_LLM_MODEL =
  process.env.CONTEXT_LLM_MODEL || process.env.STUDIO_LLM_MODEL || 'qwen2.5:1.5b-instruct';
const CONTEXT_LLM_TIMEOUT_MS = Number(process.env.CONTEXT_LLM_TIMEOUT_MS || 90_000);

// ─── GET /dashboard/:contextType ─────────────────────────────────────────────
// El frontend manda tanto 'Family'/'School'/'Enterprise' (singular capitalizado,
// de useUserContext) como slugs de segmento ('families', 'monitoring', etc).

const CONTEXT_ALIASES: Record<string, Segment> = {
  family: 'families',
  families: 'families',
  school: 'schools',
  schools: 'schools',
  enterprise: 'enterprise',
  business: 'enterprise',
  corporate: 'enterprise',
  government: 'government',
  gov: 'government',
  healthcare: 'healthcare',
  health: 'healthcare',
  casino: 'casino',
  retail: 'retail',
  office: 'office',
  'video-studio': 'video-studio',
  video: 'video-studio',
  'tech-startups': 'tech-startups',
  startup: 'tech-startups',
  tech: 'tech-startups',
  web3: 'web3',
  esg: 'esg',
  monitoring: 'enterprise',
};

function resolveSegment(contextType: string): Segment | null {
  const key = contextType.trim().toLowerCase();
  if ((ALL_SEGMENTS as readonly string[]).includes(key)) return key as Segment;
  return CONTEXT_ALIASES[key] ?? null;
}

// Features/KPIs por vertical — listas curadas, no inventadas por request.
const SEGMENT_FEATURES: Record<Segment, { features: string[]; kpis: string[]; theme: string }> = {
  families: {
    features: ['parental_controls', 'screen_time_limits', 'bedtime_rules', 'wellness_reports'],
    kpis: ['screen_time_reduction', 'sleep_quality', 'family_xp'],
    theme: 'family-warm',
  },
  enterprise: {
    features: [
      'byod_management',
      'productivity_analytics',
      'compliance_reports',
      'carbon_tracking',
    ],
    kpis: ['productivity_index', 'energy_saved_kwh', 'co2_avoided_kg'],
    theme: 'enterprise-dark',
  },
  schools: {
    features: [
      'classroom_management',
      'digital_citizenship',
      'teacher_dashboard',
      'parent_updates',
    ],
    kpis: ['engagement_score', 'screen_time_compliance', 'learning_outcomes'],
    theme: 'education-blue',
  },
  government: {
    features: ['citizen_wellness', 'public_sector_compliance', 'esg_reporting', 'audit_trail'],
    kpis: ['population_wellness', 'esg_score', 'compliance_rate'],
    theme: 'government-navy',
  },
  healthcare: {
    features: ['patient_monitoring', 'telehealth', 'clinical_wellness', 'hipaa_compliance'],
    kpis: ['patient_engagement', 'treatment_adherence', 'outcome_metrics'],
    theme: 'healthcare-teal',
  },
  casino: {
    features: ['responsible_gaming', 'self_exclusion', 'spending_limits', 'wellness_checkins'],
    kpis: ['safe_play_score', 'intervention_rate', 'harm_prevention'],
    theme: 'responsible-gaming',
  },
  retail: {
    features: ['customer_analytics', 'loyalty_program', 'inventory_wellness', 'esg_tracking'],
    kpis: ['customer_satisfaction', 'sustainability_score', 'conversion_rate'],
    theme: 'retail-vibrant',
  },
  office: {
    features: ['workspace_analytics', 'meeting_efficiency', 'energy_management', 'team_wellness'],
    kpis: ['focus_time', 'meeting_load', 'energy_efficiency'],
    theme: 'office-modern',
  },
  'video-studio': {
    features: ['render_queue', 'asset_library', 'ai_generation', 'timeline_editing'],
    kpis: ['renders_completed', 'queue_depth', 'generation_success_rate'],
    theme: 'studio-dark',
  },
  'tech-startups': {
    features: ['rapid_prototyping', 'ai_agents', 'api_first', 'usage_based'],
    kpis: ['mrr', 'activation_rate', 'api_calls'],
    theme: 'startup-neon',
  },
  web3: {
    features: ['wallet_connect', 'token_gating', 'nft_badges', 'onchain_reputation'],
    kpis: ['wallets_connected', 'tokens_staked', 'community_growth'],
    theme: 'web3-purple',
  },
  esg: {
    features: ['carbon_accounting', 'esg_certificates', 'merkle_proofs', 'compliance_reports'],
    kpis: ['co2_avoided_kg', 'esg_score', 'certificates_issued'],
    theme: 'esg-green',
  },
};

router.get('/dashboard/:contextType', (req: Request, res: Response) => {
  const segment = resolveSegment(String(req.params.contextType));
  if (!segment) {
    return res.status(404).json({ error: 'UNKNOWN_CONTEXT', message: 'Contexto no reconocido' });
  }

  const meta = SEGMENT_METADATA[segment];
  const extra = SEGMENT_FEATURES[segment];

  return res.json({
    context_type: segment,
    context_name: meta.label,
    available_features: extra.features,
    pricing_model: {
      model_type: meta.pricingModel,
      pricing_config_ref: meta.pricingConfigRef,
    },
    kpi_categories: extra.kpis,
    theme: extra.theme,
    monetization_strategy: meta.monetizationStrategy,
  });
});

// ─── POST /rag-query ─────────────────────────────────────────────────────────

const RagQuerySchema = z.object({
  query: z.string().trim().min(3).max(2000),
  context_type: z.string().max(60).optional(),
  max_results: z.number().int().min(1).max(10).optional().default(3),
});

const CONTEXT_SYSTEM_PROMPTS: Record<string, string> = {
  enterprise:
    'Sos un asesor de bienestar digital y productividad para entornos corporativos. Respondé en español rioplatense, concreto y accionable, en 2-4 párrafos cortos.',
  school:
    'Sos un asesor de bienestar digital para escuelas y aulas. Respondé en español rioplatense, concreto y accionable, en 2-4 párrafos cortos.',
  government:
    'Sos un asesor de políticas públicas de bienestar digital. Respondé en español rioplatense, concreto y accionable, en 2-4 párrafos cortos.',
};

router.post('/rag-query', async (req: Request, res: Response) => {
  const parsed = RagQuerySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: 'Query inválida' });
  }
  const { query, context_type } = parsed.data;
  const segment = context_type ? resolveSegment(context_type) : null;
  const systemPrompt =
    (segment && CONTEXT_SYSTEM_PROMPTS[segment]) || CONTEXT_SYSTEM_PROMPTS.enterprise;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONTEXT_LLM_TIMEOUT_MS);
  try {
    const ollamaRes = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: CONTEXT_LLM_MODEL,
        prompt: `${systemPrompt}\n\nPregunta del usuario: ${query}`,
        stream: false,
        options: { temperature: 0.4, num_predict: 600 },
      }),
      signal: controller.signal,
    });

    if (!ollamaRes.ok) {
      logger.warn('[context] ollama no disponible', { status: ollamaRes.status });
      return res.status(503).json({
        success: false,
        message: 'El asistente no está disponible en este momento',
      });
    }

    const data = (await ollamaRes.json()) as { response?: string };
    const answer = (data.response || '').trim();
    if (!answer) {
      return res.status(503).json({ success: false, message: 'Respuesta vacía del asistente' });
    }

    return res.json({
      query,
      context: answer,
      documents: [],
      insights: answer,
      source: 'ollama',
      model: CONTEXT_LLM_MODEL,
    });
  } catch (err) {
    logger.warn('[context] rag-query falló', { error: String(err) });
    return res.status(503).json({
      success: false,
      message: 'El asistente no está disponible en este momento',
    });
  } finally {
    clearTimeout(timer);
  }
});

export default router;
