/**
 * FactCheck Verify Proxy — superficie pública same-origin de la FactCheck API.
 *
 * Proxea las rutas de VERIFICACIÓN del rust-prediction-sidecar (:8087) para
 * que el landing (/factcheck) y clientes B2B llamen same-origin sin exponer
 * el puerto del sidecar. El sidecar exime /api/v1/factcheck* del guard
 * SIDECAR_API_KEY y valida las keys de producto propias (x-api-key /
 * Authorization: Bearer) — este proxy las reenvía tal cual.
 *
 * NO cubre /api/v1/factcheck/billing/* — esas rutas las sirve
 * factcheckBillingRouter (checkout/webhook/plans) montado aparte en loader.ts.
 * Este router solo define paths exactos: /billing/* cae al siguiente router.
 *
 * Env: RUST_PREDICTION_SIDECAR_URL (default http://127.0.0.1:8087)
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { logger } from '../services/logger.js';

const router = Router();

const SIDECAR_URL = (process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087').replace(
  /\/+$/,
  ''
);

const VERIFY_TIMEOUT_MS = 60_000;

function upstreamHeaders(req: Request): Record<string, string> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const apiKey = req.headers['x-api-key'];
  if (typeof apiKey === 'string' && apiKey) headers['x-api-key'] = apiKey;
  const auth = req.headers['authorization'];
  if (typeof auth === 'string' && auth) headers['authorization'] = auth;
  return headers;
}

async function proxyVerify(req: Request, res: Response): Promise<void> {
  try {
    const upstream = await axios.request({
      method: req.method,
      url: `${SIDECAR_URL}${req.originalUrl}`,
      data: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
      headers: upstreamHeaders(req),
      timeout: VERIFY_TIMEOUT_MS,
      validateStatus: () => true,
    });
    res.status(upstream.status);
    const contentType = upstream.headers['content-type'];
    if (typeof contentType === 'string') res.setHeader('content-type', contentType);
    res.send(upstream.data);
  } catch (error) {
    logger.error('factcheck verify proxy: upstream error', {
      error: (error as Error).message,
      path: req.originalUrl,
    });
    res.status(502).json({
      error: 'factcheck_upstream',
      detail: (error as Error).message,
    });
  }
}

router.post('/', proxyVerify);
router.post('/batch', proxyVerify);
router.get('/', proxyVerify);
router.get('/health', proxyVerify);
router.get('/usage', proxyVerify);

export default router;
