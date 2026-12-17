/**
 * Oracle Flow routes — vista interna del flujo
 * oráculo → predictor → duo → ejecución → feedback → evolución.
 *
 * Superficie de observabilidad interna (IDE / Control Center): expone
 * timelines y stats agregados de los JSONL del swarm. No ejecuta nada.
 */

import * as express from 'express';
import { requireAdmin } from '../middleware/adminAuth.js';
import { requireAdmin as requireAdminRole } from '../middleware/auth.js';
import { getFlowTimeline, getStageStats } from '../services/oracleFlow.js';

const router = express.Router();

// Mismo gate que subagents.ts: GETs exigen rol admin (dev bypass), el resto
// requireAdmin completo. El router ya va montado detrás de
// extractJWT()+authenticateUser() en loader.ts.
router.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return requireAdminRole(req, res, next);
  }
  return requireAdmin(req, res, next);
});

/**
 * GET /api/v1/oracle-flow/timeline?limit=60
 * Eventos normalizados del flujo, más nuevos primero.
 */
router.get('/timeline', (req, res) => {
  const limit = Number.parseInt(String(req.query.limit ?? '60'), 10);
  const { events, sources } = getFlowTimeline(Number.isFinite(limit) ? limit : 60);
  res.json({ success: true, events, sources, generated_at: new Date().toISOString() });
});

/**
 * GET /api/v1/oracle-flow/stages?hours=24
 * Stats por etapa del flujo en la ventana indicada.
 */
router.get('/stages', (req, res) => {
  const hours = Number.parseFloat(String(req.query.hours ?? '24'));
  const safeHours = Number.isFinite(hours) && hours > 0 && hours <= 24 * 30 ? hours : 24;
  res.json({ success: true, ...getStageStats(safeHours) });
});

export default router;
