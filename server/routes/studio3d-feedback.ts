/**
 * Studio 3D Feedback Routes
 *
 * Endpoints para feedback in-app:
 * - POST /api/v1/feedback/studio-3d — submit feedback
 * - GET  /api/v1/feedback/studio-3d — list feedback (admin)
 *
 * Tipos de feedback:
 * - bug: reporte de error
 * - feature_request: solicitud de feature
 * - general: feedback general
 */

import express, { Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../services/logger.js';
import { pool } from '../services/dbPool.js';
import { requireAdmin } from '../middleware/auth.js';

const router = express.Router();

/**
 * Schema de feedback
 */
const FeedbackSchema = z.object({
  feedback_type: z.enum(['bug', 'feature_request', 'general']),
  description: z.string().min(10).max(2000),
  email: z.string().email().optional().nullable(),
  rating: z.number().min(1).max(5).optional().nullable(),
  screenshot_url: z.string().url().optional().nullable(),
  user_id: z.string().uuid().optional().nullable(),
  session_id: z.string().uuid().optional().nullable(),
  metadata: z
    .object({
      browser: z.string().optional(),
      viewport_width: z.number().optional(),
      viewport_height: z.number().optional(),
    })
    .optional(),
});

type Feedback = z.infer<typeof FeedbackSchema>;

/**
 * Crea tabla de feedback si no existe
 */
async function ensureFeedbackTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS studio_3d_feedback (
        id BIGSERIAL PRIMARY KEY,
        feedback_type VARCHAR(50) NOT NULL,
        description TEXT NOT NULL,
        email VARCHAR(255),
        rating SMALLINT,
        screenshot_url TEXT,
        user_id UUID,
        session_id UUID,
        metadata JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        status VARCHAR(50) DEFAULT 'new',
        INDEX idx_feedback_type (feedback_type),
        INDEX idx_created_at (created_at),
        INDEX idx_user_id (user_id)
      )
    `);
  } catch (error: any) {
    if (!error.message.includes('already exists')) {
      logger.error('FEEDBACK_TABLE_CREATE_FAILED', { error: error.message });
    }
  }
}

/**
 * POST /api/v1/feedback/studio-3d
 * Submit feedback
 */
router.post('/studio-3d', async (req: Request, res: Response) => {
  try {
    const feedback = FeedbackSchema.parse(req.body);
    await ensureFeedbackTable();

    const result = await pool.query(
      `
      INSERT INTO studio_3d_feedback (
        feedback_type, description, email, rating, screenshot_url,
        user_id, session_id, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, created_at
      `,
      [
        feedback.feedback_type,
        feedback.description,
        feedback.email || null,
        feedback.rating || null,
        feedback.screenshot_url || null,
        feedback.user_id || null,
        feedback.session_id || null,
        JSON.stringify(feedback.metadata || {}),
      ]
    );

    const feedbackId = result.rows[0].id;
    logger.info('FEEDBACK_SUBMITTED', {
      feedback_id: feedbackId,
      type: feedback.feedback_type,
      user_id: feedback.user_id,
    });

    // TODO: Enviar notificación a Slack/email si es bug crítico
    if (feedback.feedback_type === 'bug' && feedback.email) {
      logger.info('CRITICAL_BUG_FEEDBACK', {
        feedback_id: feedbackId,
        email: feedback.email,
      });
    }

    res.status(201).json({
      id: feedbackId,
      created_at: result.rows[0].created_at,
      status: 'received',
    });
  } catch (error: any) {
    logger.error('FEEDBACK_SUBMISSION_FAILED', {
      error: error.message,
      status: error.status || 500,
    });
    res.status(error.status || 500).json({ error: 'Failed to submit feedback' });
  }
});

/**
 * GET /api/v1/feedback/studio-3d
 * List feedback (admin only)
 */
router.get('/studio-3d', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { type, status, limit = 50, offset = 0 } = req.query;

    let query = 'SELECT * FROM studio_3d_feedback WHERE 1=1';
    const params: any[] = [];

    if (type) {
      query += ` AND feedback_type = $${params.length + 1}`;
      params.push(type);
    }

    if (status) {
      query += ` AND status = $${params.length + 1}`;
      params.push(status);
    }

    query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(parseInt(limit as string), parseInt(offset as string));

    const result = await pool.query(query, params);

    // Count total
    const countQuery = 'SELECT COUNT(*) as total FROM studio_3d_feedback WHERE 1=1';
    const countResult = await pool.query(countQuery);

    res.json({
      feedback: result.rows,
      total: parseInt(countResult.rows[0].total),
      limit: parseInt(limit as string),
      offset: parseInt(offset as string),
    });
  } catch (error: any) {
    logger.error('FEEDBACK_LIST_FAILED', { error: error.message });
    res.status(500).json({ error: 'Failed to fetch feedback' });
  }
});

export const studio3dFeedbackRouter = router;
