/**
 * Metrology Routes — proxy to rust-prediction-sidecar (:8087)
 *
 * Capa de certificación digital de calibración (módulo interno).
 * Superficie completa del sidecar bajo /api/v1/metrology/*:
 *   instruments, events, certificates, verify, revoke.
 *
 * Auth: extractJWT + authenticateUser — herramienta interna
 * (/admin/internal/metrology en landing-next). El sidecar :8087 sigue
 * protegido por x-sidecar-key que solo Express posee.
 *
 * Excepción pública (fase 3): GET /verify/:hash — la página
 * /verify/[hash] de la landing y los QR de los certificados la usan sin
 * login. Read-only: el hash ES la prueba; el payload ya es público en
 * el anclaje L1. Mismo criterio que /blockchain-l1/anchor/*.
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import logger from '../services/logger.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const RUST_PREDICTION_SIDECAR_URL =
  process.env.RUST_PREDICTION_SIDECAR_URL || 'http://127.0.0.1:8087';

const METHODS = new Set(['GET', 'POST', 'PUT', 'DELETE']);

async function proxyToSidecar(
  path: string,
  req: Request,
  res: Response,
  method: string,
  timeoutMs: number = 20000
) {
  try {
    const url = `${RUST_PREDICTION_SIDECAR_URL}${path}`;
    const response = await axios({
      method: method as any,
      url,
      headers: {
        'Content-Type': 'application/json',
        ...(req.headers.authorization && { Authorization: req.headers.authorization }),
        ...(process.env.SIDECAR_API_KEY && {
          'x-sidecar-key': process.env.SIDECAR_API_KEY,
        }),
      },
      data: method !== 'GET' && method !== 'DELETE' ? req.body : undefined,
      timeout: timeoutMs,
    });
    res.status(response.status).json(response.data);
  } catch (error: any) {
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      logger.error('Failed to proxy to metrology sidecar', {
        error: error.message,
        path,
      });
      res.status(502).json({ error: 'Metrology sidecar unavailable' });
    }
  }
}

// ── Verificación pública (sin auth) ─────────────────────────────────────
// GET /api/v1/metrology/verify/:hash — debe registrarse ANTES de
// requireAuth: el hash canónico es la prueba pública del certificado.
router.get('/verify/:hash', async (req: Request, res: Response) => {
  const hash = String(req.params.hash ?? '');
  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  return proxyToSidecar(
    `/api/v1/metrology/verify/${encodeURIComponent(hash)}${qs}`,
    req,
    res,
    'GET',
    30000
  );
});

router.use(requireAuth);

// Catch-all proxy: /api/v1/metrology/* → :8087/api/v1/metrology/*
// (Express 4: /* captura el splat en req.params[0])
router.all('/*', async (req: Request, res: Response) => {
  const method = req.method.toUpperCase();
  if (!METHODS.has(method)) {
    return res.status(405).json({ error: 'method_not_allowed' });
  }
  const splat = (req.params as unknown as string[])[0] ?? '';
  // Preservar query string (verify?x=, certificates?instrument_id=...)
  const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  return proxyToSidecar(`/api/v1/metrology/${splat}${qs}`, req, res, method);
});

export default router;
