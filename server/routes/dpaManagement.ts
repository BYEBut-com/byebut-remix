/**
 * DPA Management Routes - GDPR Art. 28
 *
 * Purpose:
 * - Admin endpoints for DPA provider management
 * - View, update, and monitor DPA status
 *
 * Requirements: P0 - GDPR Art. 28 (Data Processing Agreements)
 */

import { Router, Request, Response } from 'express';
import {
  getDPAStatus,
  updateDPAStatus,
  listDPAProviders,
  getProvidersNeedingAttention,
} from '../middleware/dpaValidation.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Todo el surface es gestión admin de DPAs GDPR (Art. 28): listar,
// consultar y sobre todo mutar el estado de los acuerdos. Antes estaba
// público — cualquiera podía hacer PUT /providers/:name y cambiar estados.
router.use(requireAuth, requireAdmin);

// ============================================
// GET /api/dpa/providers
// List all DPA providers
// ============================================

router.get('/providers', async (req: Request, res: Response) => {
  try {
    const result = await listDPAProviders();

    if (!result.success) {
      return res.status(500).json(result);
    }

    res.json({
      success: true,
      providers: result.providers,
      count: result.providers.length,
    });
  } catch (error: any) {
    console.error('[DPA] ❌ List providers error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }

  return;
});

// ============================================
// GET /api/dpa/providers/:providerName
// Get DPA status for a specific provider
// ============================================

router.get('/providers/:providerName', async (req: Request, res: Response) => {
  try {
    const providerName = req.params.providerName as string;

    const result = await getDPAStatus(providerName);

    if (!result.success) {
      return res.status(404).json(result);
    }

    res.json({
      success: true,
      provider: providerName,
      status: result.status,
      expiresAt: result.expiresAt,
    });
  } catch (error: any) {
    console.error('[DPA] ❌ Get provider error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }

  return;
});

// ============================================
// PUT /api/dpa/providers/:providerName
// Update DPA status (admin only)
// ============================================

router.put('/providers/:providerName', async (req: Request, res: Response) => {
  try {
    const providerName = req.params.providerName as string;
    const { status, signedAt, expiresAt, version, documentUrl } = req.body;

    if (!status || !['signed', 'expired', 'unsigned', 'pending_renewal'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid status. Must be: signed, expired, unsigned, or pending_renewal',
      });
    }

    const result = await updateDPAStatus(providerName, status, {
      signedAt,
      expiresAt,
      version,
      documentUrl,
    });

    if (!result.success) {
      return res.status(500).json(result);
    }

    res.json({
      success: true,
      message: `DPA status updated for ${providerName}`,
      provider: providerName,
      status,
    });
  } catch (error: any) {
    console.error('[DPA] ❌ Update provider error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }

  return;
});

// ============================================
// GET /api/dpa/alerts
// Get providers needing attention
// ============================================

router.get('/alerts', async (req: Request, res: Response) => {
  try {
    const result = await getProvidersNeedingAttention();

    if (!result.success) {
      return res.status(500).json(result);
    }

    res.json({
      success: true,
      providers: result.providers,
      count: result.providers.length,
      categories: {
        unsigned: result.providers.filter((p) => p.status === 'unsigned').length,
        expired: result.providers.filter((p) => p.status === 'expired').length,
        pending_renewal: result.providers.filter((p) => p.status === 'pending_renewal').length,
      },
    });
  } catch (error: any) {
    console.error('[DPA] ❌ Get alerts error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }

  return;
});

export default router;
