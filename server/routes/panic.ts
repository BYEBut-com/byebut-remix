/**
 * Panic Mode admin routes — control del interruptor global de emergencia.
 *
 * Montado en /api/admin/panic. Todos los endpoints requieren rol admin.
 */

import express, { Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { auditLog, extractIp } from '../services/auditLogger.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { getPanicModeState, setPanicMode } from '../middleware/panicMode.js';
import { stampToCalendars } from '../services/otsAnchor.js';

const router = express.Router();
router.use(requireAdmin);

router.get(
  '/status',
  asyncHandler(async (_req: Request, res: Response) => {
    const state = await getPanicModeState();
    res.json({ panic_mode: state });
  })
);

router.post(
  '/enable',
  asyncHandler(async (req: Request, res: Response) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const actor = req.user?.email ?? req.user?.id ?? 'unknown';
    const state = await setPanicMode(true, actor, reason);

    // Sello temporal externo (OpenTimestamps → Bitcoin): prueba de que el
    // evento existió en este momento aunque toda la infra local sea
    // comprometida después. Best-effort, no bloquea la respuesta.
    const stampPayload = JSON.stringify({
      event: 'panic_mode_enable',
      actor,
      reason: reason ?? null,
      at: state.activatedAt,
    });
    void stampToCalendars(stampPayload).catch(() => undefined);

    await auditLog(supabaseAdmin, {
      userId: req.user?.id ?? null,
      eventType: 'unauthorized_access', // reutilizamos tipo existente; metadata aclara
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        route: 'panic_mode_enable',
        reason,
        actor,
      },
    });

    res.json({ panic_mode: state });
  })
);

router.post(
  '/disable',
  asyncHandler(async (req: Request, res: Response) => {
    const actor = req.user?.email ?? req.user?.id ?? 'unknown';
    const state = await setPanicMode(false, actor);

    const stampPayload = JSON.stringify({
      event: 'panic_mode_disable',
      actor,
      at: state.deactivatedAt ?? new Date().toISOString(),
    });
    void stampToCalendars(stampPayload).catch(() => undefined);

    await auditLog(supabaseAdmin, {
      userId: req.user?.id ?? null,
      eventType: 'unauthorized_access',
      ipAddress: extractIp(req),
      userAgent: req.headers['user-agent'] ?? null,
      success: true,
      additionalMetadata: {
        route: 'panic_mode_disable',
        actor,
      },
    });

    res.json({ panic_mode: state });
  })
);

export default router;
