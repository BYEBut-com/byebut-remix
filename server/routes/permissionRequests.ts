/**
 * Permission Requests Routes
 *
 * Endpoints for managing permission requests (FASE 6 - Family Communication)
 *
 * Endpoints:
 *   GET    /api/permission-requests         - List permission requests
 *   POST   /api/permission-requests         - Create permission request
 *   PUT    /api/permission-requests/:id     - Respond to request (approve/deny)
 *   DELETE /api/permission-requests/:id     - Cancel request
 */

import express, { Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, validateParams, rules } from '../middleware/validation.js';
import { auditLog, extractIp } from '../services/auditLogger.js';

const router = express.Router();

router.use(requireAuth);

/**
 * GET /api/permission-requests
 * List permission requests for current user
 */
router.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    try {
      const { data: requests, error } = await supabaseAdmin
        .from('permission_requests')
        .select('*')
        .eq('parent_user_id', userId)
        .order('created_at', { ascending: false });

      if (error) {
        return res.status(400).json({ error: 'FETCH_FAILED', message: error.message });
      }

      res.status(200).json({
        requests: requests || [],
      });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to fetch permission requests' });
    }

    return;
  })
);

/**
 * POST /api/permission-requests
 * Create permission request
 */
router.post(
  '/',
  validateBody([
    rules.string('request_type', true, 1, 50),
    rules.string('reason', true, 1, 255),
    rules.number('requested_duration_minutes', false, 1, 1440),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const {
      requesting_child_id,
      request_type,
      reason,
      requested_duration_minutes,
      proposed_start_time,
      proposed_end_time,
    } = req.body;

    try {
      const { data: request, error } = await supabaseAdmin
        .from('permission_requests')
        .insert({
          family_id: userId, // Using userId as family_id for now
          requesting_child_id,
          request_type,
          reason,
          requested_duration_minutes,
          proposed_start_time,
          proposed_end_time,
          status: 'pending',
          expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(), // 15 min default
        })
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'CREATE_FAILED', message: error.message });
      }

      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'permission_request_created',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { request_type },
      });

      res.status(201).json({
        message: 'Permission request created successfully',
        request,
      });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to create permission request' });
    }

    return;
  })
);

/**
 * PUT /api/permission-requests/:id
 * Respond to permission request (approve/deny)
 */
router.put(
  '/:id',
  validateParams([rules.uuid('id')]),
  validateBody([
    rules.enum('status', ['approved', 'denied'], true),
    rules.string('response_reason', false, 1, 255),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { id } = req.params as Record<string, string>;
    const { status, response_reason, approved_duration_minutes } = req.body;

    try {
      const { data: request, error } = await supabaseAdmin
        .from('permission_requests')
        .update({
          status,
          responded_by: userId,
          responded_at: new Date().toISOString(),
          response_reason,
          approved_duration_minutes,
        })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return res.status(400).json({ error: 'UPDATE_FAILED', message: error.message });
      }

      await auditLog(supabaseAdmin, {
        userId,
        eventType: 'permission_request_responded',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: { requestId: id, status },
      });

      res.status(200).json({
        message: `Permission request ${status} successfully`,
        request,
      });
    } catch (error) {
      res
        .status(500)
        .json({ error: 'INTERNAL_ERROR', message: 'Failed to respond to permission request' });
    }

    return;
  })
);

export default router;
