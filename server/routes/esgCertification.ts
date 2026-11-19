/**
 * ESG Certification Routes
 * ───────────────────────
 * API endpoints for ESG certification with revenue share model
 *
 * Endpoints:
 *  - POST /api/v1/esg-certifications - Create certification
 *  - GET /api/v1/esg-certifications/:id - Get certification
 *  - POST /api/v1/esg-certifications/:id/issue - Issue certificate
 *  - POST /api/v1/esg-certifications/:id/renew - Renew certification
 *  - GET /api/v1/esg-certifications/:id/validate - Validate for audit
 */

import express, { Request, Response } from 'express';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import {
  asyncHandler,
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
} from '../middleware/errorHandler.js';
import logger from '../services/logger.js';
import esgCertificationService from '../services/esgCertificationService.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Auth requerido
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: POST /api/v1/esg-certifications
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const certification = await esgCertificationService.createESGCertification({
      ...req.body,
      customer_id: userId,
    });

    res.status(201).json(certification);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: GET /api/v1/esg-certifications/:id
// ═══════════════════════════════════════════════════════════════════════════════

router.get(
  '/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const certification = await esgCertificationService.getESGCertification(id);
    res.status(200).json(certification);

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 3: POST /api/v1/esg-certifications/:id/issue
// ═════════════════════════════════════════════════════════════════════════════

router.post(
  '/:id/issue',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const { certificate_url } = req.body;

    if (!certificate_url) {
      throw new BadRequestError('certificate_url is required', 'MISSING_CERTIFICATE_URL');
    }

    await esgCertificationService.issueESGCertification(id, certificate_url);
    res.status(200).json({ status: 'issued', certification_id: id });

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 4: POST /api/v1/esg-certifications/:id/renew
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/:id/renew',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const certification = await esgCertificationService.renewESGCertification({
      certification_id: id,
      ...req.body,
    });
    res.status(200).json(certification);

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 5: GET /api/v1/esg-certifications/:id/validate
// ═══════════════════════════════════════════════════════════════════════════════

router.get(
  '/:id/validate',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const validation = await esgCertificationService.validateCertificateForAudit(id);
    res.status(200).json(validation);

    return;
  })
);

export default router;
