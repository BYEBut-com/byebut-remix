/**
 * Minor Data Protection Routes - COPPA/GDPR Compliance
 *
 * Purpose:
 * - Endpoints for minor data deletion requests
 * - Retention policy management
 * - Parent/guardian deletion request handling
 * - Compliance status monitoring
 *
 * Requirements: P0 - COPPA/GDPR Data Protection for Minors
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  requestMinorDataDeletion,
  getMinorDeletionStatus,
  cancelMinorDeletion,
  setMinorRetentionPolicy,
  getMinorsWithRetentionPolicies,
  processPermanentMinorDeletions,
} from '../services/minorDataDeletionService.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import type { AuditLogEntry } from '../services/auditLogger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';

const router = express.Router();

// ============================================
// MINOR DATA DELETION ROUTES
// ============================================

/**
 * POST /api/minor-protection/deletion/request
 * Request deletion of minor data
 * Requires: Authentication
 * Body: { requestedBy, requesterEmail?, requesterRelation?, reason, reasonDetails?, legalReference?, immediate? }
 */
router.post(
  '/deletion/request',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const {
      requestedBy = 'user',
      requesterEmail,
      requesterRelation,
      reason,
      reasonDetails,
      legalReference,
      immediate = false,
    } = req.body;

    // Validate required fields
    if (!reason) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'reason is required',
      });
    }

    // Validate requester type
    const validRequesters = ['user', 'parent', 'legal_guardian', 'admin', 'legal_authority'];
    if (!validRequesters.includes(requestedBy)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `Invalid requestedBy. Valid: ${validRequesters.join(', ')}`,
      });
    }

    // Validate reason type
    const validReasons = [
      'parent_request',
      'user_request',
      'legal_requirement',
      'compliance_violation',
      'age_threshold_reached',
      'other',
    ];
    if (!validReasons.includes(reason)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `Invalid reason. Valid: ${validReasons.join(', ')}`,
      });
    }

    // Additional validation for parent/guardian requests
    if ((requestedBy === 'parent' || requestedBy === 'legal_guardian') && !requesterEmail) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'requesterEmail is required for parent/guardian requests',
      });
    }

    // Additional validation for legal authority requests
    if (requestedBy === 'legal_authority' && !legalReference) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'legalReference is required for legal authority requests',
      });
    }

    const result = await requestMinorDataDeletion(
      {
        userId,
        requestedBy,
        requesterEmail,
        requesterRelation,
        reason,
        reasonDetails,
        legalReference,
        immediate,
      },
      extractIp(req) ?? undefined,
      req.headers['user-agent'] ?? undefined
    );

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(201).json({
      message: 'Minor data deletion request created',
      ...result,
      success: true,
    });

    return;
  })
);

/**
 * POST /api/minor-protection/deletion/request/:userId
 * Parent/guardian requests deletion for a minor child
 * Public endpoint (for authenticated parents)
 * Body: { requesterEmail, requesterRelation, reason, reasonDetails? }
 */
router.post(
  '/deletion/request/:userId',
  asyncHandler(async (req: Request, res: Response) => {
    const { userId } = req.params as { userId: string };
    const { requesterEmail, requesterRelation = 'parent', reason, reasonDetails } = req.body;

    // Validate required fields
    if (!requesterEmail || !reason) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'requesterEmail and reason are required',
      });
    }

    // Verify parent-child relationship would go here
    // For now, we'll log it and proceed
    console.log(`[MinorProtection] Parent deletion request for ${userId} from ${requesterEmail}`);

    const result = await requestMinorDataDeletion(
      {
        userId,
        requestedBy: 'parent',
        requesterEmail,
        requesterRelation,
        reason,
        reasonDetails,
      },
      extractIp(req) ?? undefined,
      req.headers['user-agent'] ?? undefined
    );

    if (!result.success) {
      return res.status(400).json(result);
    }

    // Log parent request
    await auditLog(supabaseAdmin, {
      eventType: 'parent_requested_minor_deletion',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? undefined,
      success: true,
      additionalMetadata: {
        targetUserId: userId,
        requesterEmail,
        requesterRelation,
        reason,
        compliance: 'COPPA - Parent requested deletion of child data',
      },
    } satisfies AuditLogEntry);

    res.status(201).json({
      message: 'Parent deletion request created',
      ...result,
      success: true,
    });

    return;
  })
);

/**
 * GET /api/minor-protection/deletion/status
 * Get deletion status for current user
 * Requires: Authentication
 */
router.get(
  '/deletion/status',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const result = await getMinorDeletionStatus(userId);

    if (!result.success) {
      return res.status(404).json(result);
    }

    res.status(200).json({
      success: true,
      userId,
      ...result.status,
    });

    return;
  })
);

/**
 * POST /api/minor-protection/deletion/cancel
 * Cancel minor data deletion (during grace period)
 * Requires: Authentication
 * Body: { reason? }
 */
router.post(
  '/deletion/cancel',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { reason } = req.body;

    const result = await cancelMinorDeletion(userId, userId, reason);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(200).json({
      success: true,
      message: 'Minor data deletion cancelled successfully',
    });

    return;
  })
);

// ============================================
// RETENTION POLICY ROUTES
// ============================================

/**
 * POST /api/minor-protection/retention/set
 * Set retention policy for minor data
 * Requires: Authentication
 * Body: { policy, retentionUntil?, reason? }
 */
router.post(
  '/retention/set',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { policy, retentionUntil, reason } = req.body;

    // Validate policy
    const validPolicies = ['standard', 'minor_extended', 'parent_controlled', 'legal_hold'];
    if (!policy || !validPolicies.includes(policy)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `Invalid policy. Valid: ${validPolicies.join(', ')}`,
      });
    }

    const result = await setMinorRetentionPolicy(userId, {
      policy,
      retentionUntil,
      reason,
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.status(200).json({
      success: true,
      message: 'Retention policy updated successfully',
    });

    return;
  })
);

/**
 * GET /api/minor-protection/retention/policies
 * Get all minors with active retention policies (admin only)
 * Requires: Admin authentication
 */
router.get(
  '/retention/policies',
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await getMinorsWithRetentionPolicies();

    if (!result.success) {
      return res.status(500).json(result);
    }

    res.status(200).json({
      success: true,
      minors: result.minors,
      count: result.minors?.length || 0,
    });

    return;
  })
);

// ============================================
// ADMIN ROUTES
// ============================================

/**
 * POST /api/minor-protection/admin/process-deletions
 * Process permanent deletions for minors past retention period
 * Requires: Admin authentication
 */
router.post(
  '/admin/process-deletions',
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const result = await processPermanentMinorDeletions();

    if (!result.success) {
      return res.status(500).json(result);
    }

    // Log admin action
    await auditLog(supabaseAdmin, {
      eventType: 'admin_processed_minor_deletions',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        processedCount: result.processedCount,
        compliance: 'COPPA/GDPR - Batch processing of minor data deletions',
      },
    } satisfies AuditLogEntry);

    res.status(200).json({
      success: true,
      message: `Processed ${result.processedCount} permanent deletions`,
      processedCount: result.processedCount,
    });

    return;
  })
);

/**
 * GET /api/minor-protection/admin/compliance-status
 * Get overall compliance status for minor data protection
 * Requires: Admin authentication
 */
router.get(
  '/admin/compliance-status',
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    // Get minors with retention policies
    const retentionResult = await getMinorsWithRetentionPolicies();

    // Get total minors count
    const { data: totalMinors, error: countError } = await supabaseAdmin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('is_minor', true);

    // Get soft deleted minors
    const { data: softDeletedMinors, error: softDeleteError } = await supabaseAdmin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('is_minor', true)
      .eq('soft_deleted', true);

    res.status(200).json({
      success: true,
      compliance: {
        totalMinors: totalMinors || 0,
        softDeletedMinors: softDeletedMinors || 0,
        activeRetentionPolicies: retentionResult.minors?.length || 0,
        policiesRequiringAction:
          retentionResult.minors?.filter((m: any) => m.actionRequired !== 'none').length || 0,
        minorsWithPolicies: retentionResult.minors || [],
      },
      timestamp: new Date().toISOString(),
    });
  })
);

export default router;
