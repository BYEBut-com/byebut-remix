/**
 * PNL (Procedural Neural Lite) — Proxy Express de rutas
 *
 * Proxía /api/v1/pnl/* hacia rust-pnl-sidecar (:8095), siguiendo el contrato
 * de docs/PROCEDURAL_NEURAL_LITE_SPEC.md:
 *   - GET  /health         → GET  /health
 *   - GET  /live           → GET  /live
 *   - GET  /ready          → GET  /ready
 *   - POST /stt/transcribe → POST /stt/transcribe
 *   - POST /pnl/svg-layers → POST /pnl/svg-layers
 *   - POST /pnl/render     → POST /pnl/render
 *   - POST /pnl/scene      → POST /pnl/scene
 *
 * Fail-closed honesto: si :8095 no está corriendo todavía, devuelve 503
 * `{ ok: false, error: 'engine_unavailable' }` sin inventar outputs.
 */

import { Router, type Request, type Response } from 'express';
import axios from 'axios';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import { getCorrelationId } from '../services/requestContext.js';
import logger from '../services/logger.js';

const router = Router();

const PNL_SIDECAR_BASE_URL = (process.env.RUST_PNL_SIDECAR_URL || 'http://127.0.0.1:8095').replace(
  /\/+$/,
  ''
);

function buildSidecarHeaders(): Record<string, string> {
  const key = (process.env.PNL_SIDECAR_KEY || process.env.SIDECAR_API_KEY || '').trim();
  const correlationId = getCorrelationId();
  return {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...(key ? { 'x-sidecar-key': key } : {}),
    ...(correlationId ? { 'x-correlation-id': correlationId, 'x-request-id': correlationId } : {}),
  };
}

async function proxyToPnlSidecar(
  req: Request,
  res: Response,
  method: 'GET' | 'POST',
  upstreamPath: string,
  timeoutMs = 30000
): Promise<void> {
  const targetUrl = `${PNL_SIDECAR_BASE_URL}/${upstreamPath.replace(/^\/+/, '')}`;
  try {
    const upstream = await axios.request({
      url: targetUrl,
      method,
      headers: buildSidecarHeaders(),
      data: method === 'GET' ? undefined : req.body,
      timeout: timeoutMs,
      validateStatus: () => true,
    });

    res.status(upstream.status).json(upstream.data);
  } catch (err) {
    const code = axios.isAxiosError(err) ? err.code : undefined;
    const message = err instanceof Error ? err.message : String(err);
    const isOffline = code === 'ECONNREFUSED' || code === 'ETIMEDOUT' || code === 'ECONNABORTED';

    logger.warn(`[pnl-proxy] ${method} ${targetUrl} failed: ${message}`);
    res.status(isOffline ? 503 : 502).json({
      ok: false,
      error: isOffline ? 'engine_unavailable' : 'pnl_sidecar_error',
      message: isOffline
        ? 'El motor PNL (:8095) no está disponible en este entorno.'
        : `Error al comunicarse con el sidecar PNL: ${message}`,
    });
  }
}

router.get('/health', (req, res) => proxyToPnlSidecar(req, res, 'GET', 'health', 4000));
router.get('/live', (req, res) => proxyToPnlSidecar(req, res, 'GET', 'live', 4000));
router.get('/ready', (req, res) => proxyToPnlSidecar(req, res, 'GET', 'ready', 4000));

router.post('/stt/transcribe', extractJWT(), authenticateUser(), (req, res) =>
  proxyToPnlSidecar(req, res, 'POST', 'stt/transcribe', 60000)
);

router.post('/pnl/svg-layers', extractJWT(), authenticateUser(), (req, res) =>
  proxyToPnlSidecar(req, res, 'POST', 'pnl/svg-layers', 45000)
);

router.post('/pnl/render', extractJWT(), authenticateUser(), (req, res) =>
  proxyToPnlSidecar(req, res, 'POST', 'pnl/render', 120000)
);

router.post('/pnl/scene', extractJWT(), authenticateUser(), (req, res) =>
  proxyToPnlSidecar(req, res, 'POST', 'pnl/scene', 45000)
);

export default router;
