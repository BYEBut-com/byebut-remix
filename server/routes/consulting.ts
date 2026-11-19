/**
 * Consulting Routes
 * ─────────────────
 * API endpoints for professional services (implementation, optimization, ESG, training)
 *
 * Endpoints:
 *  - POST /api/v1/consulting/projects - Create project
 *  - GET /api/v1/consulting/projects/:id - Get project
 *  - POST /api/v1/consulting/projects/:id/start - Start project
 *  - POST /api/v1/consulting/projects/:id/track-hours - Track hours
 *  - POST /api/v1/consulting/projects/:id/complete - Complete project
 *  - POST /api/v1/consulting/projects/:id/invoice - Generate invoice
 *  - POST /api/v1/consulting/retainer - Create retainer schedule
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
import consultingService from '../services/consultingService.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = express.Router();

// ═══════════════════════════════════════════════════════════════════════════════
// MIDDLEWARE: Auth requerido
// ═══════════════════════════════════════════════════════════════════════════════

router.use(extractJWT(), authenticateUser());

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 1: POST /api/v1/consulting/projects
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/projects',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const project = await consultingService.createConsultingProject({
      ...req.body,
      customer_id: userId,
    });

    res.status(201).json(project);
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 2: GET /api/v1/consulting/projects/:id
// ═══════════════════════════════════════════════════════════════════════════════

router.get(
  '/projects/:id',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const project = await consultingService.getConsultingProject(id);
    res.status(200).json(project);

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 3: POST /api/v1/consulting/projects/:id/start
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/projects/:id/start',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    await consultingService.startConsultingProject(id);
    res.status(200).json({ status: 'started', project_id: id });

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 4: POST /api/v1/consulting/projects/:id/track-hours
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/projects/:id/track-hours',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const project = await consultingService.trackHoursDelivered({
      project_id: id,
      ...req.body,
    });
    res.status(200).json(project);

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 5: POST /api/v1/consulting/projects/:id/complete
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/projects/:id/complete',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const project = await consultingService.completeConsultingProject({
      project_id: id,
      ...req.body,
    });
    res.status(200).json(project);

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 6: POST /api/v1/consulting/projects/:id/invoice
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/projects/:id/invoice',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!id) {
      return res.status(400).json({ error: 'Missing route parameter' });
    }
    const invoiceInfo = await consultingService.generateProjectInvoice(id);
    res.status(200).json(invoiceInfo);

    return;
  })
);

// ═══════════════════════════════════════════════════════════════════════════════
// ENDPOINT 7: POST /api/v1/consulting/retainer
// ═══════════════════════════════════════════════════════════════════════════════

router.post(
  '/retainer',
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      throw new UnauthorizedError('No user authenticated', 'MISSING_USER_ID');
    }

    const { hours_per_month, monthly_fee_usd } = req.body;

    const project = await consultingService.manageRetainerSchedule(
      userId,
      hours_per_month,
      monthly_fee_usd
    );

    res.status(201).json(project);
  })
);

export default router;
