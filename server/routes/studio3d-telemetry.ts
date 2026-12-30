/**
 * Studio 3D Telemetry Routes
 *
 * Endpoints para recolectar telemetría anónima de Studio 3D:
 * - POST /api/v1/telemetry/studio-3d — eventos de sesión
 * - GET  /api/v1/telemetry/studio-3d/status — estado de colección
 *
 * Privacidad:
 * - Eventos sin user_id si anónimo
 * - Batch send cada 60s o al cerrar sesión
 * - Storage local para offline
 */

import express, { Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../services/logger.js';
import { pool } from '../services/dbPool.js';

const router = express.Router();

/**
 * Schema de evento de telemetría
 */
const TelemetryEventSchema = z.object({
  session_id: z.string().uuid(),
  event_type: z.enum([
    'studio_3d_session_start',
    'studio_3d_prompt_submitted',
    'studio_3d_model_generated',
    'studio_3d_export',
    'studio_3d_tool_used',
    'studio_3d_command_executed',
    'studio_3d_error',
  ]),
  user_id: z.string().uuid().nullable().optional(),
  timestamp: z.string().datetime(),
  metadata: z
    .object({
      browser: z.string().optional(),
      user_agent: z.string().optional(),
      screen_resolution: z.string().optional(),
      viewport_width: z.number().optional(),
      viewport_height: z.number().optional(),
      duration_ms: z.number().optional(), // para session_end
      success: z.boolean().optional(), // para model_generated
      format: z.string().optional(), // para export
      file_size_kb: z.number().optional(), // para export
      tool_name: z.string().optional(), // para tool_used
      command: z.string().optional(), // para command_executed
      error_type: z.string().optional(), // para error
      error_message: z.string().optional(), // para error
    })
    .optional(),
});

type TelemetryEvent = z.infer<typeof TelemetryEventSchema>;

/**
 * Crea tabla de telemetría si no existe
 */
async function ensureTelemetryTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS studio_3d_telemetry (
        id BIGSERIAL PRIMARY KEY,
        session_id UUID NOT NULL,
        event_type VARCHAR(50) NOT NULL,
        user_id UUID,
        timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
        metadata JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        INDEX idx_session_id (session_id),
        INDEX idx_event_type (event_type),
        INDEX idx_created_at (created_at)
      )
    `);
  } catch (error: any) {
    if (!error.message.includes('already exists')) {
      logger.error('TELEMETRY_TABLE_CREATE_FAILED', { error: error.message });
    }
  }
}

/**
 * POST /api/v1/telemetry/studio-3d
 * Recibe batch de eventos de telemetría
 */
router.post('/studio-3d', async (req: Request, res: Response) => {
  try {
    const events = z.array(TelemetryEventSchema).parse(req.body);

    if (!events.length) {
      return res.status(400).json({ error: 'No events provided' });
    }

    await ensureTelemetryTable();

    const values: any[] = [];
    let placeholderIndex = 1;
    const placeholders = events
      .map(() => {
        const idx = placeholderIndex;
        placeholderIndex += 5;
        return `($${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4})`;
      })
      .join(', ');

    // Flatten events para SQL
    events.forEach((event) => {
      values.push(
        event.session_id,
        event.event_type,
        event.user_id || null,
        event.timestamp,
        JSON.stringify(event.metadata || {})
      );
    });

    await pool.query(
      `
      INSERT INTO studio_3d_telemetry (session_id, event_type, user_id, timestamp, metadata)
      VALUES ${placeholders}
      `,
      values
    );

    logger.info('TELEMETRY_EVENTS_RECORDED', {
      event_count: events.length,
      session_id: events[0]?.session_id,
    });

    res.status(202).json({ accepted: events.length });
  } catch (error: any) {
    logger.error('TELEMETRY_SUBMISSION_FAILED', {
      error: error.message,
      status: error.status || 500,
    });
    res.status(error.status || 500).json({ error: 'Failed to record telemetry' });
  }
});

/**
 * GET /api/v1/telemetry/studio-3d/status
 * Estado de la colección (admin only)
 */
router.get('/studio-3d/status', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        COUNT(*) as total_events,
        COUNT(DISTINCT session_id) as total_sessions,
        COUNT(DISTINCT user_id) as logged_in_users,
        COUNT(CASE WHEN created_at > NOW() - INTERVAL '24 hours' THEN 1 END) as events_24h,
        MIN(created_at) as first_event,
        MAX(created_at) as last_event
      FROM studio_3d_telemetry
    `);

    const stats = result.rows[0];
    res.json({
      total_events: parseInt(stats.total_events),
      total_sessions: parseInt(stats.total_sessions),
      logged_in_users: parseInt(stats.logged_in_users),
      events_24h: parseInt(stats.events_24h),
      first_event: stats.first_event,
      last_event: stats.last_event,
    });
  } catch (error: any) {
    logger.error('TELEMETRY_STATUS_FAILED', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch telemetry status' });
  }
});

export const studio3dTelemetryRouter = router;
