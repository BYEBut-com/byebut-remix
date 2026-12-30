/**
 * UY Public Indicators Proxy — superficie pública same-origin de
 * GET /api/v1/uy/indicators del rust-prediction-sidecar (:8087).
 *
 * El sidecar sirve datos públicos de datosuruguay.com (CC-BY-4.0) y ya es
 * exento del guard SIDECAR_API_KEY — este proxy solo evita exponer el
 * puerto del sidecar y unifica la entrada same-origin /api/v1/*.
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

const PROXY_TIMEOUT_MS = 30_000;

async function proxyGet(req: Request, res: Response): Promise<void> {
  try {
    const upstream = await axios.request({
      method: 'GET',
      url: `${SIDECAR_URL}${req.originalUrl}`,
      timeout: PROXY_TIMEOUT_MS,
      validateStatus: () => true,
    });
    res.status(upstream.status);
    const contentType = upstream.headers['content-type'];
    if (typeof contentType === 'string') res.setHeader('content-type', contentType);
    res.send(upstream.data);
  } catch (error) {
    logger.error('uy indicators proxy: upstream error', {
      error: (error as Error).message,
      path: req.originalUrl,
    });
    res.status(502).json({
      error: 'uy_indicators_upstream',
      detail: (error as Error).message,
    });
  }
}

router.get('/indicators', proxyGet);

export default router;
