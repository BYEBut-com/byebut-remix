/**
 * UI Optimization Routes - Proxy autenticado al rust-sidecar (:8080)
 *
 * El sidecar exige `x-sidecar-key` (server-side) y el browser no puede
 * llamar a :8080 directo (CORS + key). Este router expone solo las rutas
 * que consume /admin/internal/ui-optimization, con requireAdmin.
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { requireAdmin } from '../middleware/auth.js';
import { RUST_SIDECAR_URL_CLEAN } from '../config/sidecar.js';

const router = Router();

router.use(requireAdmin);

const BASE = `${RUST_SIDECAR_URL_CLEAN}/api/ui-optimization`;

function sidecarHeaders() {
  return {
    'Content-Type': 'application/json',
    ...(process.env.SIDECAR_API_KEY && { 'x-sidecar-key': process.env.SIDECAR_API_KEY }),
  };
}

async function proxy(path: string, req: Request, res: Response, method: 'GET' | 'POST') {
  try {
    const response = await axios({
      method,
      url: `${BASE}${path}`,
      headers: sidecarHeaders(),
      data: method === 'POST' ? req.body : undefined,
      timeout: 30000,
    });
    res.status(response.status).json(response.data);
  } catch (error: any) {
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      res.status(502).json({
        success: false,
        error: 'UI optimization sidecar no disponible',
        code: 'SIDECAR_OFFLINE',
      });
    }
  }
}

// GET /api/v1/ui-optimization/status
router.get('/status', (req, res) => proxy('/status', req, res, 'GET'));

// POST /api/v1/ui-optimization/predict
router.post('/predict', (req, res) => proxy('/predict', req, res, 'POST'));

// POST /api/v1/ui-optimization/execute — mutación destructiva (auto_apply):
// requireAdmin ya aplicado a todo el router.
router.post('/execute', (req, res) => proxy('/execute', req, res, 'POST'));

export default router;
