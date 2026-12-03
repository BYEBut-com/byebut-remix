/**
 * Market Data Routes — proxy autenticado a rust-prediction-sidecar (:8087).
 *
 * Capa de producto sobre /api/v1/market-data/* del sidecar: observaciones
 * de mercado Uruguay (índices oficiales + listings ML UY + ingest
 * client_push), tasador de comparables y certificados sha256.
 * Diseño: docs/DATA_PRODUCTS_MARKET_DATA_DESIGN_2026-12-02.md.
 *
 * Montado en /api/v1/market-data por routes/loader.ts. Todo requiere sesión
 * (requireAuth) — el consumidor actual es el dashboard marketplace.
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import logger from '../services/logger.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const RUST_PREDICTION_SIDECAR_URL =
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

const ALLOWED_PREFIXES = [
  '/health',
  '/sources',
  '/series',
  '/observe',
  '/tasacion',
  '/tasaciones/',
  '/refresh',
];

async function proxyToSidecar(path: string, req: Request, res: Response) {
  try {
    const url = `${RUST_PREDICTION_SIDECAR_URL}${path}`;
    const response = await axios({
      method: req.method as 'GET' | 'POST',
      url,
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.SIDECAR_API_KEY && {
          'x-sidecar-key': process.env.SIDECAR_API_KEY,
        }),
      },
      data: req.method !== 'GET' ? req.body : undefined,
      params: req.query,
      timeout: 15000,
    });
    res.status(response.status).json(response.data);
  } catch (error: any) {
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      logger.error('Failed to proxy to market-data sidecar', {
        error: error.message,
        path,
      });
      res.status(502).json({ error: 'Market data service unavailable' });
    }
  }
}

// Prefijo whitelisteado — evita proxy abierto a rutas arbitrarias del sidecar.
function isAllowed(subpath: string): boolean {
  return ALLOWED_PREFIXES.some((p) => subpath === p || subpath.startsWith(p));
}

router.use(requireAuth);

router.all('/:path(*)', async (req: Request, res: Response) => {
  const sub = `/${req.params.path ?? ''}`;
  if (!isAllowed(sub)) {
    res.status(404).json({ error: 'Unknown market-data route' });
    return;
  }
  await proxyToSidecar(`/api/v1/market-data${sub}`, req, res);
});

export default router;
