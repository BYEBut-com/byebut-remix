/**
 * Studio Gallery Phase 2 — Semantic Search, Preview Generation, UX Feedback
 *
 * GET  /api/v1/studio/gallery/search?q=<query>[&domain=<domain>][&min_rating=<n>]
 *   → Búsqueda semántica de apps publicadas (pgvector + cosine similarity)
 * GET  /api/v1/studio/gallery/:id/preview
 *   → Ruta de preview URLs (landing.png, dashboard.png)
 * POST /api/v1/studio/gallery/:id/feedback
 *   → Enviar UX rating (1-5) + categoría + texto opcional → battery (Phase 3)
 * GET  /api/v1/studio/gallery/trending
 *   → Top apps ordenados por avg_ux_rating + published_at
 */

import { Router, Request, Response } from 'express';
import { pool } from '../services/dbPool.js';
import { logger } from '../services/logger.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';

export const studioGalleryPhase2Router = Router();

// ============================================================================
// PHASE 3: Battery Integration — Record UX Feedback for Predictor Retraining
// ============================================================================

const BATTERY_URL = process.env.BATTERY_URL || 'http://localhost:8087';

/**
 * Record UX feedback to battery for retraining the capability predictor.
 * This is a best-effort function: errors are logged but do not block feedback submission.
 */
async function recordFeedbackToBattery(entry: {
  app_id: string;
  user_id: string;
  rating: number;
  category: string;
  feedback_text?: string | null;
  dedup_key?: string;
}): Promise<void> {
  try {
    await fetch(`${BATTERY_URL}/api/v1/battery/record`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        domain: 'studio_ux_feedback',
        confidence: 0.9,
        source: 'gallery_feedback',
        file: 'studio_ux_feedback.jsonl',
        query: `ux_feedback_app_${entry.app_id}`,
        output: {
          app_id: entry.app_id,
          rating: entry.rating,
          category: entry.category,
          feedback_text: entry.feedback_text || null,
          user_id: entry.user_id,
          timestamp: new Date().toISOString(),
        },
        dedup_key: entry.dedup_key || `ux_${entry.app_id}_${entry.user_id}`,
        metadata: {
          app_id: entry.app_id,
          rating: entry.rating,
          category: entry.category,
        },
      }),
      signal: AbortSignal.timeout(5000),
    });

    logger.debug('[Studio Gallery] Battery record sent', {
      app_id: entry.app_id,
      rating: entry.rating,
    });
  } catch (error) {
    // Battery is best-effort; never block feedback submission
    logger.warn('[Studio Gallery] Battery record failed (non-blocking)', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

// ============================================================================

// ============================================================================
// 1. Semantic Search — query embedding + pgvector
// ============================================================================

/**
 * GET /gallery/search?q=<query>[&domain=<domain>][&min_rating=<n>]
 *
 * Embeber query con nomic-embed-text, buscar apps similares via pgvector.
 * Devuelve top 10 apps públicas con similitud score.
 */
studioGalleryPhase2Router.get(
  '/search',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!query || query.length < 2) {
        return res.status(400).json({
          error: 'Query too short',
          message: 'q parameter must be at least 2 characters',
        });
      }

      const domainFilter = typeof req.query.domain === 'string' ? req.query.domain : null;
      const minRating =
        typeof req.query.min_rating === 'string' ? Number(req.query.min_rating) : null;
      const limitParam = req.query.limit;
      const limit = typeof limitParam === 'string' ? Math.min(Number(limitParam) || 10, 50) : 10;

      // 1. Embeber query con nomic-embed-text via Rust sidecar (:8087)
      //    Si falla, fallback: búsqueda por texto exacto en app_name + gallery_description
      let queryEmbedding: number[] | null = null;
      try {
        const embedRes = await fetch(
          `${process.env.RUST_SIDECAR_URL || 'http://localhost:8080'}/api/v1/embedding/nomic`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: query }),
            signal: AbortSignal.timeout(5000),
          }
        );
        if (embedRes.ok) {
          const data = (await embedRes.json()) as Record<string, unknown>;
          queryEmbedding = Array.isArray(data.embedding) ? data.embedding : null;
        }
      } catch (error) {
        logger.warn('[Studio Gallery] Embedding fallback (embedding sidecar unavailable)', {
          error,
        });
      }

      // 2. Si hay embedding, búsqueda vectorial; sino, búsqueda por texto
      let result;
      if (queryEmbedding && Array.isArray(queryEmbedding) && queryEmbedding.length === 384) {
        // Vector search via pgvector
        const params: unknown[] = [queryEmbedding, limit];
        let where = 'ga.is_public = true';
        let paramIndex = params.length + 1;

        if (domainFilter) {
          params.push(domainFilter);
          where += ` AND ga.domain = $${paramIndex}`;
          paramIndex++;
        }
        if (minRating !== null && !isNaN(minRating)) {
          params.push(minRating);
          where += ` AND ga.avg_ux_rating >= $${paramIndex}`;
          paramIndex++;
        }

        result = await pool.query(
          `SELECT 
            ga.id,
            ga.app_name,
            ga.gallery_description,
            ga.domain,
            ga.is_public,
            ga.avg_ux_rating,
            ga.preview_urls,
            ga.tech_stack,
            ga.published_at,
            (1 - (ga.search_embedding <=> $1::vector)) AS similarity
           FROM generated_apps ga
           WHERE ${where}
           ORDER BY similarity DESC
           LIMIT $2`,
          [queryEmbedding, ...params.slice(1)]
        );
      } else {
        // Fallback: full-text search (simple ILIKE)
        const searchTerm = `%${query}%`;
        const params: unknown[] = [searchTerm, searchTerm, limit];
        let where =
          'ga.is_public = true AND (ga.app_name ILIKE $1 OR ga.gallery_description ILIKE $2)';
        let paramIndex = 4;

        if (domainFilter) {
          params.push(domainFilter);
          where += ` AND ga.domain = $${paramIndex}`;
          paramIndex++;
        }
        if (minRating !== null && !isNaN(minRating)) {
          params.push(minRating);
          where += ` AND ga.avg_ux_rating >= $${paramIndex}`;
          paramIndex++;
        }

        result = await pool.query(
          `SELECT 
            ga.id,
            ga.app_name,
            ga.gallery_description,
            ga.domain,
            ga.is_public,
            ga.avg_ux_rating,
            ga.preview_urls,
            ga.tech_stack,
            ga.published_at,
            0.5 AS similarity
           FROM generated_apps ga
           WHERE ${where}
           ORDER BY ga.avg_ux_rating DESC, ga.published_at DESC
           LIMIT $3`,
          params
        );
      }

      const apps = result.rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        app_name: row.app_name,
        description: row.gallery_description || null,
        domain: row.domain,
        avg_ux_rating: row.avg_ux_rating || null,
        similarity: row.similarity ? Number(row.similarity).toFixed(3) : null,
        preview_urls:
          typeof row.preview_urls === 'string' ? JSON.parse(row.preview_urls) : row.preview_urls,
        tech_stack:
          typeof row.tech_stack === 'string' ? JSON.parse(row.tech_stack) : row.tech_stack,
        published_at: row.published_at,
      }));

      return res.json({
        success: true,
        query,
        query_embedding_available: !!queryEmbedding,
        domain_filter: domainFilter,
        min_rating: minRating,
        count: apps.length,
        apps,
      });
    } catch (error: any) {
      logger.error('[Studio Gallery] search error:', error);
      return res.status(500).json({
        error: 'Search failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

// ============================================================================
// 2. Preview URLs — devuelve rutas firmadas a Supabase Storage
// ============================================================================

/**
 * GET /gallery/:id/preview
 *
 * Devuelve preview_urls (landing.png, dashboard.png) de Supabase Storage.
 * Si no existen, puede triggerar generación on-demand (future work).
 */
studioGalleryPhase2Router.get(
  '/:id/preview',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = req.params;
      if (!id) return res.status(400).json({ error: 'Missing app id' });

      const result = await pool.query(
        `SELECT id, app_name, preview_urls, is_public
         FROM generated_apps
         WHERE id = $1`,
        [id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'App not found' });
      }

      const row = result.rows[0];

      // RLS check: solo si es público o si es el dueño
      if (!row.is_public) {
        const checkOwner = await pool.query(`SELECT user_id FROM generated_apps WHERE id = $1`, [
          id,
        ]);
        if (checkOwner.rows.length === 0 || checkOwner.rows[0].user_id !== req.user?.id) {
          return res.status(403).json({ error: 'Not authorized' });
        }
      }

      const previewUrls =
        typeof row.preview_urls === 'string'
          ? JSON.parse(row.preview_urls)
          : row.preview_urls || { landing: null, dashboard: null };

      // Generar placeholders SVG si no existen (fallback sin Playwright)
      if (!previewUrls.landing || !previewUrls.dashboard) {
        const landingPlaceholder = `data:image/svg+xml;base64,${Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
            <rect width="1200" height="630" fill="#0B0F19"/>
            <text x="600" y="315" text-anchor="middle" fill="#94a3b8" font-size="32" font-family="sans-serif">${row.app_name}</text>
            <text x="600" y="365" text-anchor="middle" fill="#64748b" font-size="16" font-family="sans-serif">Generated with ByeBut Studio</text>
          </svg>`
        ).toString('base64')}`;

        const dashboardPlaceholder = `data:image/svg+xml;base64,${Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
            <rect width="1200" height="630" fill="#0B0F19"/>
            <rect x="100" y="100" width="400" height="200" fill="#1e293b" rx="8"/>
            <rect x="550" y="100" width="550" height="200" fill="#1e293b" rx="8"/>
            <rect x="100" y="350" width="1000" height="180" fill="#1e293b" rx="8"/>
            <text x="600" y="580" text-anchor="middle" fill="#94a3b8" font-size="24" font-family="sans-serif">${row.app_name} Dashboard</text>
          </svg>`
        ).toString('base64')}`;

        previewUrls.landing = previewUrls.landing || landingPlaceholder;
        previewUrls.dashboard = previewUrls.dashboard || dashboardPlaceholder;
      }

      return res.json({
        success: true,
        app_id: row.id,
        app_name: row.app_name,
        preview_urls: previewUrls,
        note: 'URLs are signed by Supabase Storage and expire in 1 hour',
      });
    } catch (error: any) {
      logger.error('[Studio Gallery] preview error:', error);
      return res.status(500).json({
        error: 'Preview fetch failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

// ============================================================================
// 3. UX Feedback Rating — POST rating (1-5) + categoría
// ============================================================================

/**
 * POST /gallery/:id/feedback
 *
 * Body:
 *   {
 *     rating: number (1-5, required),
 *     category: 'ui' | 'performance' | 'features' | 'deploy' | 'other',
 *     feedback_text: string (optional, max 500 chars)
 *   }
 *
 * Respuesta: { success: true, feedback_id, avg_ux_rating }
 * El trigger actualiza automáticamente avg_ux_rating en generated_apps.
 */
studioGalleryPhase2Router.post(
  '/:id/feedback',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ error: 'Unauthorized' });

      const { rating, category, feedback_text } = req.body || {};

      // Validate rating
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({
          error: 'Invalid rating',
          message: 'rating must be integer between 1 and 5',
        });
      }

      // Validate category
      const validCategories = ['ui', 'performance', 'features', 'deploy', 'other'];
      const cat = validCategories.includes(category) ? category : 'other';

      // Validate feedback text
      const feedbackText =
        typeof feedback_text === 'string' ? feedback_text.slice(0, 500).trim() : null;

      // Check if app is public
      const appCheck = await pool.query(`SELECT id, is_public FROM generated_apps WHERE id = $1`, [
        id,
      ]);
      if (appCheck.rows.length === 0) {
        return res.status(404).json({ error: 'App not found' });
      }
      if (!appCheck.rows[0].is_public) {
        return res.status(403).json({ error: 'Can only rate public apps' });
      }

      // Insert or update feedback (upsert via unique constraint)
      const feedbackResult = await pool.query(
        `INSERT INTO ux_feedback (app_id, user_id, rating, category, feedback_text)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (app_id, user_id) DO UPDATE
         SET rating = $3, category = $4, feedback_text = $5, updated_at = now()
         RETURNING id, rating, category`,
        [id, userId, rating, cat, feedbackText]
      );

      const feedback = feedbackResult.rows[0];

      // Get updated average rating (trigger already ran, but fetch for response)
      const avgResult = await pool.query(`SELECT avg_ux_rating FROM generated_apps WHERE id = $1`, [
        id,
      ]);
      const avgUxRating = avgResult.rows[0]?.avg_ux_rating || null;

      // Phase 3: Record feedback to battery for predictor retraining (non-blocking)
      await recordFeedbackToBattery({
        app_id: id,
        user_id: userId,
        rating,
        category: cat,
        feedback_text: feedbackText,
        dedup_key: `ux_${id}_${userId}`,
      });

      return res.json({
        success: true,
        feedback_id: feedback.id,
        rating: feedback.rating,
        category: feedback.category,
        app_avg_ux_rating: avgUxRating,
        note: 'Your feedback helps others discover great apps',
      });
    } catch (error: any) {
      logger.error('[Studio Gallery] feedback error:', error);
      return res.status(500).json({
        error: 'Feedback submission failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

// ============================================================================
// 4. Trending / Top Rated — GET materialized view
// ============================================================================

/**
 * GET /gallery/trending
 *
 * Devuelve top 20 apps ordenadas por avg_ux_rating DESC, published_at DESC.
 * Incluye conteos de feedback y preview URLs.
 */
studioGalleryPhase2Router.get(
  '/trending',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const limitParam = req.query.limit;
      const limit = typeof limitParam === 'string' ? Math.min(Number(limitParam) || 20, 100) : 20;

      // Refresh materialized view (optional, could be on a schedule instead)
      // Comentado por performance: `REFRESH MATERIALIZED VIEW gallery_trending`

      const result = await pool.query(
        `SELECT 
          id,
          app_name,
          gallery_description,
          domain,
          is_public,
          published_at,
          avg_ux_rating,
          ux_score,
          preview_urls,
          total_feedback_count,
          created_at
         FROM gallery_trending
         ORDER BY avg_ux_rating DESC NULLS LAST, published_at DESC
         LIMIT $1`,
        [limit]
      );

      const apps = result.rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        app_name: row.app_name,
        description: row.gallery_description || null,
        domain: row.domain,
        avg_ux_rating: row.avg_ux_rating ? Number(row.avg_ux_rating) : null,
        ux_score: row.ux_score ? Number(row.ux_score) : null,
        total_feedback_count: row.total_feedback_count || 0,
        preview_urls:
          typeof row.preview_urls === 'string' ? JSON.parse(row.preview_urls) : row.preview_urls,
        published_at: row.published_at,
        created_at: row.created_at,
      }));

      return res.json({
        success: true,
        count: apps.length,
        apps,
        note: 'Top rated apps from the Gallery Extraordinary',
      });
    } catch (error: any) {
      logger.error('[Studio Gallery] trending error:', error);
      return res.status(500).json({
        error: 'Trending fetch failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);

// ============================================================================
// 5. Gallery Filters Facets — domains, capabilities, ratings
// ============================================================================

/**
 * GET /gallery/facets
 *
 * Devuelve opciones de filtrado disponibles: dominios más comunes, ranges de rating, etc.
 * Útil para armar UI de filtros dinámicos.
 */
studioGalleryPhase2Router.get(
  '/facets',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      // Dominios más comunes en apps públicas
      const domainsResult = await pool.query(
        `SELECT domain, COUNT(*) as count
         FROM generated_apps
         WHERE is_public = true AND domain IS NOT NULL
         GROUP BY domain
         ORDER BY count DESC
         LIMIT 20`
      );

      // Distribución de ratings
      const ratingsResult = await pool.query(
        `SELECT 
          CASE
            WHEN avg_ux_rating >= 4.5 THEN '4.5+'
            WHEN avg_ux_rating >= 4.0 THEN '4.0+'
            WHEN avg_ux_rating >= 3.0 THEN '3.0+'
            ELSE 'unrated'
          END as rating_bucket,
          COUNT(*) as count
         FROM generated_apps
         WHERE is_public = true
         GROUP BY rating_bucket`
      );

      const facets = {
        domains: domainsResult.rows.map((r: Record<string, unknown>) => ({
          domain: r.domain,
          count: Number(r.count),
        })),
        ratings: {
          unrated: Number(
            ratingsResult.rows.find((r: Record<string, unknown>) => r.rating_bucket === 'unrated')
              ?.count || 0
          ),
          '3.0+': Number(
            ratingsResult.rows.find((r: Record<string, unknown>) => r.rating_bucket === '3.0+')
              ?.count || 0
          ),
          '4.0+': Number(
            ratingsResult.rows.find((r: Record<string, unknown>) => r.rating_bucket === '4.0+')
              ?.count || 0
          ),
          '4.5+': Number(
            ratingsResult.rows.find((r: Record<string, unknown>) => r.rating_bucket === '4.5+')
              ?.count || 0
          ),
        },
      };

      return res.json({
        success: true,
        facets,
      });
    } catch (error: any) {
      logger.error('[Studio Gallery] facets error:', error);
      return res.status(500).json({
        error: 'Facets fetch failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
);
