/**
 * Threat Mesh routes — red P2P de alertas de seguridad.
 *
 *   POST /api/v1/threats/alert   — emitir alerta (admin)
 *   POST /api/v1/threats/gossip  — ingestión peer-to-peer (mesh key)
 *   GET  /api/v1/threats         — listar alertas activas (admin)
 *   GET  /api/v1/threats/status  — estado de la malla (admin)
 *
 * Se monta ANTES del panicModeMiddleware: la inteligencia de amenazas
 * debe seguir propagándose aunque el sistema esté congelado.
 */

import express, { Request, Response } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  emitAlert,
  ingestAlert,
  listAlerts,
  meshStatus,
  checkMeshKey,
  type ThreatKind,
  type ThreatSeverity,
} from '../services/threatMesh.js';

const router = express.Router();

const KINDS = new Set<ThreatKind>([
  'malware_hash',
  'ip',
  'domain',
  'dependency_cve',
  'vulnerability',
  'anomaly',
  'other',
]);
const SEVERITIES = new Set<ThreatSeverity>(['low', 'medium', 'high', 'critical']);

// ── gossip peer-to-peer (sin JWT — la confianza es el mesh key) ─────
router.post(
  '/gossip',
  asyncHandler(async (req: Request, res: Response) => {
    if (!checkMeshKey(req.headers['x-threat-mesh-key'] as string | undefined)) {
      return res.status(401).json({ error: 'invalid_mesh_key' });
    }
    const result = await ingestAlert(req.body, true);
    return res.status(result.accepted ? 200 : 409).json(result);
  })
);

// ── emisión manual/admin ────────────────────────────────────────────
router.post(
  '/alert',
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const { kind, indicator, severity, detail, source_agent } = req.body ?? {};
    if (typeof indicator !== 'string' || !indicator.trim()) {
      return res.status(400).json({ error: 'indicator required' });
    }
    if (!KINDS.has(kind)) {
      return res.status(400).json({ error: `kind must be one of ${[...KINDS].join(',')}` });
    }
    if (!SEVERITIES.has(severity)) {
      return res
        .status(400)
        .json({ error: `severity must be one of ${[...SEVERITIES].join(',')}` });
    }
    const result = await emitAlert({
      kind,
      indicator: indicator.trim(),
      severity,
      detail: typeof detail === 'string' ? detail : undefined,
      source_agent: typeof source_agent === 'string' ? source_agent : undefined,
    });
    return res.status(result.accepted ? 201 : 409).json(result);
  })
);

// ── lectura (admin) ─────────────────────────────────────────────────
router.get(
  '/',
  requireAdmin,
  asyncHandler(async (req: Request, res: Response) => {
    const limit = Math.min(parseInt(String(req.query.limit || '100'), 10) || 100, 500);
    const alerts = await listAlerts(limit);
    return res.json({ count: alerts.length, alerts });
  })
);

router.get(
  '/status',
  requireAdmin,
  asyncHandler(async (_req: Request, res: Response) => {
    return res.json({ mesh: meshStatus() });
  })
);

export default router;
