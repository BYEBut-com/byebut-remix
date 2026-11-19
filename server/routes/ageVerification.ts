/**
 * Age Verification Routes
 *
 * Endpoints for age verification and parental consent management
 * COPPA & GDPR Compliance
 */

import express, { Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  updateUserBirthDate,
  getAgeVerificationStatus,
  getRestrictedFeatures,
} from '../middleware/ageVerification.js';
import {
  createConsentRequest,
  verifyConsentToken,
  revokeConsent,
  getUserConsentStatus,
  hasValidParentalConsent,
  needsConsentRenewal,
} from '../services/parentalConsent.js';
import {
  auditLog,
  extractIp,
  logAgeVerification,
  logParentalConsent,
} from '../services/auditLogger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import type { AuditLogEntry } from '../services/auditLogger.js';

const router = express.Router();

/**
 * POST /api/age-verification/birth-date
 * Update user's birth date
 * Requires: Authentication
 */
router.post(
  '/birth-date',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { birthDate } = req.body;

    if (!birthDate) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'birthDate is required (ISO 8601 format)',
      });
    }

    const birthDateObj = new Date(birthDate);
    if (isNaN(birthDateObj.getTime())) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid birth date format',
      });
    }

    const result = await updateUserBirthDate(userId, birthDateObj);

    if (!result.success) {
      return res.status(500).json({
        error: 'UPDATE_FAILED',
        message: result.error,
      });
    }

    // Log age verification
    await logAgeVerification(supabaseAdmin, {
      userId,
      success: true,
      age: new Date().getFullYear() - birthDateObj.getFullYear(),
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
    });

    // Get verification status
    const verificationStatus = await getAgeVerificationStatus(userId);

    res.status(200).json({
      success: true,
      message: 'Birth date updated successfully',
      verification: verificationStatus,
    });

    return;
  })
);

/**
 * GET /api/age-verification/status
 * Get current age verification status
 * Requires: Authentication
 */
router.get(
  '/status',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const verificationStatus = await getAgeVerificationStatus(userId);

    res.status(200).json({
      userId,
      verification: verificationStatus,
    });
  })
);

/**
 * GET /api/age-verification/restricted-features
 * Get list of restricted features for current user
 * Requires: Authentication
 */
router.get(
  '/restricted-features',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const restrictedFeatures = await getRestrictedFeatures(userId);

    res.status(200).json({
      userId,
      restrictedFeatures,
    });
  })
);

/**
 * POST /api/parental-consent/request
 * Create a parental consent request
 * Requires: Authentication
 */
router.post(
  '/parental-consent/request',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { parentEmail, parentName, consentMethod } = req.body;

    if (!parentEmail || !parentName || !consentMethod) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'parentEmail, parentName, and consentMethod are required',
      });
    }

    const validMethods = [
      'digital_signature',
      'email_verification',
      'phone_verification',
      'identity_verification',
    ];
    if (!validMethods.includes(consentMethod)) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: `Invalid consentMethod. Valid: ${validMethods.join(', ')}`,
      });
    }

    const result = await createConsentRequest({
      user_id: userId,
      parent_email: parentEmail,
      parent_name: parentName,
      consent_method: consentMethod as any,
      metadata: {
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'],
      },
    });

    if (!result.success) {
      return res.status(500).json({
        error: 'CONSENT_REQUEST_FAILED',
        message: result.error,
      });
    }

    // Log consent request
    await logParentalConsent(supabaseAdmin, {
      userId,
      consentType: 'required',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        consentId: result.consent?.id,
      },
    });

    res.status(201).json({
      success: true,
      message: 'Parental consent request created',
      consent: result.consent,
    });

    return;
  })
);

/**
 * POST /api/parental-consent/verify
 * Verify parental consent with token
 * Public endpoint (called by parent)
 */
router.post(
  '/parental-consent/verify',
  asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Verification token is required',
      });
    }

    const result = await verifyConsentToken(
      token,
      extractIp(req) ?? undefined,
      req.headers['user-agent'] ?? undefined
    );

    if (!result.success) {
      return res.status(400).json({
        error: 'VERIFICATION_FAILED',
        message: result.error,
      });
    }

    // Log consent granted
    if (result.consent) {
      await logParentalConsent(supabaseAdmin, {
        userId: result.consent.user_id,
        consentType: 'granted',
        ipAddress: extractIp(req),
        userAgent: req.headers['user-agent'] ?? null,
        success: true,
        additionalMetadata: {
          consentId: result.consent.id,
        },
      });
    }

    res.status(200).json({
      success: true,
      message: 'Parental consent verified successfully',
      consent: result.consent,
    });

    return;
  })
);

/**
 * GET /api/parental-consent/status
 * Get parental consent status for current user
 * Requires: Authentication
 */
router.get(
  '/parental-consent/status',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;

    const result = await getUserConsentStatus(userId);

    if (!result.success) {
      return res.status(500).json({
        error: 'CONSENT_STATUS_FAILED',
        message: result.error,
      });
    }

    const hasValidConsent = await hasValidParentalConsent(userId);
    const needsRenewal = await needsConsentRenewal(userId);

    res.status(200).json({
      userId,
      consent: result.consent,
      hasValidConsent,
      needsRenewal,
    });

    return;
  })
);

/**
 * POST /api/parental-consent/revoke
 * Revoke parental consent
 * Requires: Authentication
 */
router.post(
  '/parental-consent/revoke',
  requireAuth,
  asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!.id;
    const { consentId, reason } = req.body;

    if (!consentId || !reason) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'consentId and reason are required',
      });
    }

    const result = await revokeConsent(consentId, reason);

    if (!result.success) {
      return res.status(500).json({
        error: 'REVOKE_FAILED',
        message: result.error,
      });
    }

    // Log consent revocation
    await logParentalConsent(supabaseAdmin, {
      userId,
      consentType: 'revoked',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        consentId,
        reason,
      },
    });

    res.status(200).json({
      success: true,
      message: 'Parental consent revoked successfully',
    });

    return;
  })
);

export default router;
