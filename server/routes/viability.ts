/**
 * Viability Oracle Routes — proxy autenticado al viability oracle del
 * prediction sidecar (:8087 /api/v1/viability/*).
 *
 * El viability oracle es el oráculo universal de viabilidad: cualquier
 * DomainType (ingeniería, construcción, materiales, salud, legal, etc.).
 * Loop: POST /assess (corre el ensemble y crea el pending) → POST /outcomes
 * (el humano/agente reporta el actual → el predictor aprende por dominio).
 *
 * Montado en /api/v1/viability (auth requerida — mismo patrón que
 * groundTruth.ts / business oracle).
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import logger from '../services/logger.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const RUST_PREDICTION_SIDECAR_URL =
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

// Multi-tenant: ?project=<id> o header x-project-id (default "default").
function projectFromReq(req: Request): string {
  const raw = (req.query.project as string) || (req.headers['x-project-id'] as string) || 'default';
  const s = String(raw)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'default';
}

// Sub-paths conocidos del viability oracle en :8087. El proxy es
// allowlist — nunca se forwardea un path arbitrario.
const ALLOWED = new Set(['assess', 'predictions', 'outcomes', 'status']);

function proxyViability(sub: string, req: Request, res: Response, method = 'GET') {
  if (!ALLOWED.has(sub)) {
    return res.status(404).json({ error: `viability sub-path desconocido: ${sub}` });
  }
  const project = projectFromReq(req);
  const path = `/api/v1/viability/${sub}`;
  const data =
    method !== 'GET'
      ? {
          ...(req.body && typeof req.body === 'object' ? req.body : {}),
          project_id: (req.body as any)?.project_id ?? project,
        }
      : undefined;
  const params =
    method === 'GET'
      ? {
          ...(req.query as Record<string, any>),
          project_id: (req.query as any)?.project_id ?? project,
        }
      : req.query;
  return axios({
    method: method as any,
    url: `${RUST_PREDICTION_SIDECAR_URL}${path}`,
    headers: {
      'Content-Type': 'application/json',
      ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
    },
    data,
    params,
    timeout: 30000,
  })
    .then((response) => res.status(response.status).json(response.data))
    .catch((error: any) => {
      if (error.response) {
        res.status(error.response.status).json(error.response.data);
      } else {
        logger.error('[viability] proxy failed', { error: error.message, path });
        res.status(502).json({ error: 'prediction sidecar unavailable' });
      }
    });
}

for (const sub of ALLOWED) {
  router.all(`/${sub}`, (req, res) => {
    const method = req.method === 'GET' ? 'GET' : 'POST';
    proxyViability(sub, req, res, method);
  });
}

export default router;
