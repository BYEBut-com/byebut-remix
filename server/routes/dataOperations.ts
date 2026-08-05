/**
 * Data Operations Routes - GDPR Art. 17 & 20
 * 
 * Purpose:
 * - Data export endpoints (Art. 20)
 * - Deletion request endpoints (Art. 17)
 * 
 * Requirements: P0 - GDPR compliance
 */

import { Router, Request, Response } from 'express';
import { requireDPACompliance } from '../middleware/dpaValidation.js';
import {
  createExportRequest,
  getExportProgress,
  getExportDownloadUrl,
} from '../services/dataExportService.js';
import {
  createDeletionRequest,
  cancelDeletionRequest,
  getDeletionRequestStatus,
} from '../services/deletionService.js';

const router = Router();

// ============================================
// DATA EXPORT ROUTES (GDPR Art. 20)
// ============================================

/**
 * POST /api/data/export
 * Create data export request
 */
router.post(
  '/export',
  requireDPACompliance('Supabase'),
  requireDPACompliance('Cloudflare R2'),
  async (req: Request, res: Response) => {
    try {
      const { userId, format = 'json', includeAuditLogs = true } = req.body;

      if (!userId) {
        return res.status(400).json({
          success: false,
          error: 'User ID is required',
        });
      }

      if (!['json', 'csv'].includes(format)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid format. Must be "json" or "csv"',
        });
      }

      const result = await createExportRequest({
        userId,
        format,
        includeAuditLogs,
      });

      if (!result.success) {
        return res.status(500).json(result);
      }

      res.json({
        success: true,
        exportId: result.exportId,
        message: 'Export request created successfully',
      });
    } catch (error: any) {
      console.error('[DataOperations] ❌ Export error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }
);

/**
 * GET /api/data/export/:exportId/progress
 * Get export progress
 */
router.get('/export/:exportId/progress', async (req: Request, res: Response) => {
  try {
    const exportId = req.params.exportId as string;

    const progress = await getExportProgress(exportId);

    if (!progress) {
      return res.status(404).json({
        success: false,
        error: 'Export not found',
      });
    }

    res.json({
      success: true,
      ...progress,
    });
  } catch (error: any) {
    console.error('[DataOperations] ❌ Progress error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

/**
 * GET /api/data/export/:exportId/download
 * Get export download URL
 */
router.get('/export/:exportId/download', async (req: Request, res: Response) => {
  try {
    const exportId = req.params.exportId as string;

    const downloadUrl = await getExportDownloadUrl(exportId);

    if (!downloadUrl) {
      return res.status(404).json({
        success: false,
        error: 'Export not found or not ready',
      });
    }

    res.json({
      success: true,
      downloadUrl,
      expiresInMinutes: 5,
    });
  } catch (error: any) {
    console.error('[DataOperations] ❌ Download error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

// ============================================
// DELETION REQUEST ROUTES (GDPR Art. 17)
// ============================================

/**
 * POST /api/data/deletion/request
 * Create deletion request
 */
router.post(
  '/deletion/request',
  requireDPACompliance('Supabase'),
  async (req: Request, res: Response) => {
    try {
      const { userId, gracePeriodDays = 7, requestedBy = 'user' } = req.body;

      if (!userId) {
        return res.status(400).json({
          success: false,
          error: 'User ID is required',
        });
      }

      if (gracePeriodDays < 1 || gracePeriodDays > 90) {
        return res.status(400).json({
          success: false,
          error: 'Grace period must be between 1 and 90 days',
        });
      }

      const result = await createDeletionRequest({
        userId,
        gracePeriodDays,
        requestedBy,
      });

      if (!result.success) {
        return res.status(400).json(result);
      }

      res.json({
        success: true,
        requestId: result.requestId,
        gracePeriodEndsAt: result.gracePeriodEndsAt,
        message: `Deletion request created. You have ${gracePeriodDays} days to cancel.`,
      });
    } catch (error: any) {
      console.error('[DataOperations] ❌ Deletion request error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }
  }
);

/**
 * POST /api/data/deletion/:requestId/cancel
 * Cancel deletion request
 */
router.post('/deletion/:requestId/cancel', async (req: Request, res: Response) => {
  try {
    const requestId = req.params.requestId as string;
    const { userId, reason } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'User ID is required',
      });
    }

    const result = await cancelDeletionRequest(requestId, userId, reason);

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      success: true,
      message: 'Deletion request cancelled successfully',
    });
  } catch (error: any) {
    console.error('[DataOperations] ❌ Cancel deletion error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

/**
 * GET /api/data/deletion/:requestId/status
 * Get deletion request status
 */
router.get('/deletion/:requestId/status', async (req: Request, res: Response) => {
  try {
    const requestId = req.params.requestId as string;

    const result = await getDeletionRequestStatus(requestId);

    if (!result.success) {
      return res.status(404).json(result);
    }

    res.json({
      success: true,
      status: result.status,
      gracePeriodEndsAt: result.gracePeriodEndsAt,
      canCancel: result.canCancel,
    });
  } catch (error: any) {
    console.error('[DataOperations] ❌ Deletion status error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

export default router;
