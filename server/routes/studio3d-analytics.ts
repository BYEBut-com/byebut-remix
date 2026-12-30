/**
 * Studio 3D Analytics Routes (Admin Only)
 *
 * Dashboard para ver métricas de uso:
 * - GET /admin/internal/studio-3d/analytics/summary — resumen general
 * - GET /admin/internal/studio-3d/analytics/sessions — sesiones por día
 * - GET /admin/internal/studio-3d/analytics/prompts — prompts por sesión
 * - GET /admin/internal/studio-3d/analytics/exports — exports por formato
 * - GET /admin/internal/studio-3d/analytics/tools — herramientas más usadas
 * - GET /admin/internal/studio-3d/analytics/errors — errores más comunes
 */

import express, { Request, Response } from 'express';
import { logger } from '../services/logger.js';
import { pool } from '../services/dbPool.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router({ mergeParams: true });

/**
 * GET /admin/internal/studio-3d/analytics/summary
 * Resumen general de métricas
 */
router.get('/summary', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { from_date, to_date } = req.query;

    let dateFilter = '';
    const params: any[] = [];

    if (from_date || to_date) {
      dateFilter = ' WHERE ';
      if (from_date) {
        dateFilter += `created_at >= $${params.length + 1}`;
        params.push(from_date);
      }
      if (to_date) {
        if (params.length > 0) dateFilter += ' AND ';
        dateFilter += `created_at <= $${params.length + 1}`;
        params.push(to_date);
      }
    }

    const query = `
      SELECT
        COUNT(DISTINCT session_id) as total_sessions,
        COUNT(DISTINCT user_id) as logged_in_users,
        COUNT(*) as total_events,
        COUNT(CASE WHEN event_type = 'studio_3d_model_generated' THEN 1 END) as models_generated,
        COUNT(CASE WHEN event_type = 'studio_3d_export' THEN 1 END) as total_exports,
        COUNT(CASE WHEN event_type = 'studio_3d_error' THEN 1 END) as error_count,
        ROUND(
          100.0 * COUNT(CASE WHEN event_type = 'studio_3d_model_generated' AND metadata->>'success' = 'true' THEN 1 END) /
          NULLIF(COUNT(CASE WHEN event_type = 'studio_3d_model_generated' THEN 1 END), 0),
          2
        ) as generation_success_rate
      FROM studio_3d_telemetry
      ${dateFilter}
    `;

    const result = await pool.query(query, params);
    res.json(result.rows[0]);
  } catch (error: any) {
    logger.error('ANALYTICS_SUMMARY_FAILED', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch analytics summary' });
  }
});

/**
 * GET /admin/internal/studio-3d/analytics/sessions
 * Sesiones por día
 */
router.get('/sessions', requireAdmin, async (req: Request, res: Response) => {
  try {
    const query = `
      SELECT
        DATE(created_at) as date,
        COUNT(DISTINCT session_id) as sessions,
        COUNT(DISTINCT user_id) as logged_in_users,
        COUNT(CASE WHEN user_id IS NULL THEN 1 END) as anonymous_sessions,
        COUNT(*) as total_events
      FROM studio_3d_telemetry
      WHERE created_at > NOW() - INTERVAL '30 days'
      GROUP BY DATE(created_at)
      ORDER BY date DESC
    `;

    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error: any) {
    logger.error('ANALYTICS_SESSIONS_FAILED', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch sessions data' });
  }
});

/**
 * GET /admin/internal/studio-3d/analytics/prompts
 * Estadísticas de prompts
 */
router.get('/prompts', requireAdmin, async (req: Request, res: Response) => {
  try {
    const query = `
      SELECT
        COUNT(*) as total_prompts,
        COUNT(DISTINCT session_id) as sessions_with_prompts,
        ROUND(AVG(prompts_per_session), 2) as avg_prompts_per_session,
        MAX(prompts_per_session) as max_prompts_in_session
      FROM (
        SELECT session_id, COUNT(*) as prompts_per_session
        FROM studio_3d_telemetry
        WHERE event_type = 'studio_3d_prompt_submitted'
          AND created_at > NOW() - INTERVAL '30 days'
        GROUP BY session_id
      ) subq
    `;

    const result = await pool.query(query);
    res.json(result.rows[0]);
  } catch (error: any) {
    logger.error('ANALYTICS_PROMPTS_FAILED', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch prompts data' });
  }
});

/**
 * GET /admin/internal/studio-3d/analytics/exports
 * Exports por formato
 */
router.get('/exports', requireAdmin, async (req: Request, res: Response) => {
  try {
    const query = `
      SELECT
        metadata->>'format' as format,
        COUNT(*) as count,
        ROUND(AVG(CAST(metadata->>'file_size_kb' AS NUMERIC)), 2) as avg_file_size_kb,
        MIN(CAST(metadata->>'file_size_kb' AS NUMERIC)) as min_file_size_kb,
        MAX(CAST(metadata->>'file_size_kb' AS NUMERIC)) as max_file_size_kb
      FROM studio_3d_telemetry
      WHERE event_type = 'studio_3d_export'
        AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY format
      ORDER BY count DESC
    `;

    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error: any) {
    logger.error('ANALYTICS_EXPORTS_FAILED', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch exports data' });
  }
});

/**
 * GET /admin/internal/studio-3d/analytics/tools
 * Herramientas más usadas
 */
router.get('/tools', requireAdmin, async (req: Request, res: Response) => {
  try {
    const query = `
      SELECT
        metadata->>'tool_name' as tool_name,
        COUNT(*) as usage_count,
        COUNT(DISTINCT session_id) as sessions_using_tool,
        ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM studio_3d_telemetry WHERE event_type = 'studio_3d_tool_used' AND created_at > NOW() - INTERVAL '30 days'), 2) as usage_percentage
      FROM studio_3d_telemetry
      WHERE event_type = 'studio_3d_tool_used'
        AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY tool_name
      ORDER BY usage_count DESC
    `;

    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error: any) {
    logger.error('ANALYTICS_TOOLS_FAILED', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch tools data' });
  }
});

/**
 * GET /admin/internal/studio-3d/analytics/errors
 * Errores más comunes
 */
router.get('/errors', requireAdmin, async (req: Request, res: Response) => {
  try {
    const query = `
      SELECT
        metadata->>'error_type' as error_type,
        metadata->>'error_message' as error_message,
        COUNT(*) as error_count,
        COUNT(DISTINCT session_id) as affected_sessions,
        MAX(created_at) as last_occurrence
      FROM studio_3d_telemetry
      WHERE event_type = 'studio_3d_error'
        AND created_at > NOW() - INTERVAL '30 days'
      GROUP BY error_type, error_message
      ORDER BY error_count DESC
      LIMIT 20
    `;

    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error: any) {
    logger.error('ANALYTICS_ERRORS_FAILED', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch errors data' });
  }
});

export const studio3dAnalyticsRouter = router;
