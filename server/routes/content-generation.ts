/**
 * Content Generation Pipeline
 *
 * Flow:
 * 1. MarketAgent brief (segment, campaign_goal) via :8084 subagents/execute
 * 2. Generate copy variants (Ollama + canonical RAG + segment context)
 * 3. Call Neural Media Studio for visual (image/video)
 * 4. Quality check (Flesch-Kincaid readability, image sharpness)
 * 5. Return complete AssetPackage { copy, media, schedule, targets[] }
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import logger from '../services/logger.js';
import { agentVcHeaders } from '../services/agentVc.js';
import { resolveAutonomousSidecarUrl } from '../services/activeSidecar.js';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

const RUST_PREDICTION_SIDECAR_URL =
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://localhost:8087';
const RUST_MEDIA_SIDECAR_URL = process.env.RUST_MEDIA_SIDECAR_URL || 'http://localhost:8083';
// Blue-green: resolver por llamada — el slot activo puede ser :9084.
const RUST_AUTONOMOUS_SIDECAR_URL = () => resolveAutonomousSidecarUrl();

const SIDECAR_KEY_HEADERS = (): Record<string, string> => ({
  ...(process.env.SIDECAR_API_KEY ? { 'x-sidecar-key': process.env.SIDECAR_API_KEY } : {}),
  ...agentVcHeaders(),
});

interface ContentGenerationRequest {
  segment: string;
  campaign_goal: string;
  platforms: string[];
  content_type?: 'text' | 'image' | 'video' | 'carousel';
}

interface CopyVariant {
  tone: string;
  text: string;
  readability_score?: number;
  // true cuando el LLM falló y se usó copy genérico — no evaluado por readability.
  is_fallback?: boolean;
}

interface MediaAsset {
  platform: string;
  url: string;
  format: string;
  width: number;
  height: number;
  size_bytes: number;
  quality_score?: number;
}

interface AssetPackage {
  campaign_id: string;
  segment: string;
  brief: any;
  copy_variants: CopyVariant[];
  media_assets: MediaAsset[];
  recommended_schedule_time: string;
  quality_check_passed: boolean;
  execution_ms: number;
}

/**
 * Calculate Flesch-Kincaid Grade Level readability score
 */
function calculateReadabilityScore(text: string): number {
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length || 1;
  const words = text.split(/\s+/).length;
  const syllables = (text.match(/[aeiou]/gi) || []).length;

  // Flesch-Kincaid: 0.39*(W/S) + 11.8*(Y/W) - 15.59
  // Where W=words, S=sentences, Y=syllables
  const score = 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59;
  return Math.max(0, Math.min(100, score)); // Clamp 0-100
}

/**
 * POST /api/v1/marketing/campaigns/generate
 * End-to-end content generation
 */
router.post('/campaigns/generate', async (req: Request, res: Response) => {
  const correlationId = uuidv4();
  const startTime = Date.now();

  try {
    const { segment, campaign_goal, platforms, content_type } =
      req.body as ContentGenerationRequest;

    if (!segment || !platforms || platforms.length === 0) {
      return res.status(400).json({
        error: 'Missing required fields: segment, platforms[]',
        correlation_id: correlationId,
      });
    }

    // Step 1: Fetch MarketAgent brief.
    // MarketAgent vive en rust-autonomous-sidecar :8084 (PanelRagAgent:
    // Ollama + RAG canónico). /api/v1/market/brief en :8087 nunca existió
    // upstream — siempre caía al fallback. Se ejecuta vía subagents/execute.
    let brief;
    try {
      const briefRes = await axios.post(
        `${RUST_AUTONOMOUS_SIDECAR_URL()}/api/v1/subagents/execute`,
        {
          agent_name: 'MarketAgent',
          task_type: 'market_analysis',
          parameters: {
            segment,
            campaign_goal: campaign_goal || 'general_awareness',
            output_format: 'brief',
            query: `Marketing brief for segment "${segment}", campaign goal "${campaign_goal || 'general_awareness'}".`,
          },
        },
        { timeout: 30_000, headers: SIDECAR_KEY_HEADERS() }
      );
      const result = briefRes.data?.result;
      // MarketAgent devuelve { market_analysis_markdown: "..." } (markdown).
      // Si el resultado es JSON lo parseamos; si es texto/markdown usamos
      // la primera línea con contenido como topic.
      const markdown: string | undefined =
        typeof result === 'string'
          ? result
          : typeof result?.market_analysis_markdown === 'string'
            ? result.market_analysis_markdown
            : undefined;
      let topic: string | undefined;
      let tone: string | undefined;
      let cta: string | undefined;
      if (markdown) {
        try {
          const parsed = JSON.parse(markdown);
          topic = parsed?.brief?.topic ?? parsed?.topic;
          tone = parsed?.brief?.tone ?? parsed?.tone;
          cta = parsed?.brief?.cta ?? parsed?.cta;
        } catch {
          const firstLine = markdown
            .split('\n')
            .map((l) => l.replace(/^#+\s*/, '').trim())
            .find((l) => l.length > 0);
          topic = firstLine?.slice(0, 200);
        }
      } else if (result && typeof result === 'object') {
        topic = result?.brief?.topic ?? result?.topic;
        tone = result?.brief?.tone ?? result?.tone;
        cta = result?.brief?.cta ?? result?.cta;
      }
      brief = {
        segment,
        topic: topic ?? campaign_goal ?? segment,
        tone: tone ?? 'casual',
        cta: cta ?? 'signup',
      };
    } catch (error) {
      logger.error('[Content Generation] Brief fetch failed', {
        correlation_id: correlationId,
        error: (error as any).message,
      });
      brief = {
        segment,
        topic: campaign_goal,
        tone: 'casual',
        cta: 'signup',
      };
    }

    // Step 2: Generate copy variants via Ollama + RAG
    const copyVariants: CopyVariant[] = [];
    const tones = ['casual', 'professional', 'inspiring'];

    for (const tone of tones) {
      const prompt = `
Generá un copy de marketing para ${segment} con:
- Tema: ${brief.topic}
- Tono: ${tone}
- CTA: ${brief.cta}
- Formato: máx 280 caracteres
- Incluí referral link: https://byebut.com/?ref=CAMPAIGN_${segment.toUpperCase()}

Copy (sin explicaciones, solo el texto):`;

      try {
        // Llamar a Ollama via local inference o rust-prediction-sidecar
        const copyRes = await axios.post(
          `${RUST_PREDICTION_SIDECAR_URL}/api/v1/predictions/ollama-inference`,
          {
            prompt,
            model: 'byebut-mistral',
            max_tokens: 512,
          },
          { timeout: 15_000 }
        );

        const copyText = (copyRes.data.text || '').trim();
        const readability = calculateReadabilityScore(copyText);

        copyVariants.push({
          tone,
          text: copyText,
          readability_score: readability,
        });
      } catch (error) {
        logger.warn('[Content Generation] Copy generation failed for tone', {
          tone,
          error: (error as any).message,
        });
        // Fallback: copy genérico — marcado como fallback, sin score de
        // readability inventado (no pasó por el evaluador).
        copyVariants.push({
          tone,
          text: `Join ByeBut and ${brief.cta}. ${brief.topic}. Get started: https://byebut.com/?ref=CAMPAIGN_${segment.toUpperCase()}`,
          is_fallback: true,
        });
      }
    }

    // Step 3: Generate visuals via Neural Media Studio
    const mediaAssets: MediaAsset[] = [];

    for (const platform of platforms) {
      const aspectRatio = getAspectRatioForPlatform(platform, content_type);

      try {
        const mediaRes = await axios.post(
          `${RUST_MEDIA_SIDECAR_URL}/api/v1/media/generate-image`,
          {
            prompt: `${segment} - ${brief.topic}. Style: ${brief.tone || 'modern'}`,
            style: 'vibrant',
            aspect_ratio: aspectRatio,
            quality: 'high',
          },
          { timeout: 30_000 }
        );

        mediaAssets.push({
          platform,
          url: mediaRes.data.url,
          format: content_type || 'image',
          width: mediaRes.data.width,
          height: mediaRes.data.height,
          size_bytes: mediaRes.data.size_bytes || 0,
          // Sin score del sidecar → no inventar uno (quality check lo trata como no evaluado).
          ...(typeof mediaRes.data.quality_score === 'number'
            ? { quality_score: mediaRes.data.quality_score }
            : {}),
        });
      } catch (error) {
        logger.warn('[Content Generation] Media generation failed for platform', {
          platform,
          error: (error as any).message,
        });
      }
    }

    // Step 4: Quality check
    const allReadabilityOk = copyVariants.every((cv) => (cv.readability_score || 0) >= 40);
    const allMediaOk = mediaAssets.every((m) => (m.quality_score || 0) >= 0.7);
    const qualityCheckPassed = allReadabilityOk && (mediaAssets.length === 0 || allMediaOk);

    // Step 5: Suggest schedule time (avoid peak spam hours)
    const scheduledTime = new Date();
    scheduledTime.setHours(14); // 2 PM UTC (stagger from midnight)
    // mock-audit:ok math_random — aleatoriedad cosmética verificada 2026-12-08: animación/jitter/simulación etiquetada; no afecta dinero, auth ni resultados
    scheduledTime.setMinutes(Math.floor(Math.random() * 60)); // Random minute to avoid patterns

    const assetPackage: AssetPackage = {
      campaign_id: uuidv4(),
      segment,
      brief,
      copy_variants: copyVariants,
      media_assets: mediaAssets,
      recommended_schedule_time: scheduledTime.toISOString(),
      quality_check_passed: qualityCheckPassed,
      execution_ms: Date.now() - startTime,
    };

    logger.info('[Content Generation] Campaign generated', {
      correlation_id: correlationId,
      campaign_id: assetPackage.campaign_id,
      segment,
      execution_ms: assetPackage.execution_ms,
    });

    res.status(200).json({
      success: true,
      data: assetPackage,
      correlation_id: correlationId,
    });
  } catch (error) {
    logger.error('[Content Generation] Unhandled error', {
      correlation_id: correlationId,
      error: (error as any).message,
    });

    res.status(500).json({
      error: 'Content generation failed',
      correlation_id: correlationId,
    });
  }

  return;
});

function getAspectRatioForPlatform(platform: string, contentType?: string): string {
  switch (platform) {
    case 'instagram':
    case 'facebook':
      return contentType === 'story' ? '9:16' : '1:1';
    case 'tiktok':
    case 'youtube':
      return '9:16';
    case 'linkedin':
      return '1.91:1';
    case 'x':
      return '16:9';
    default:
      return '1:1';
  }
}

export default router;
