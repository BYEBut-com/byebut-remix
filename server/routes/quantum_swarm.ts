/**
 * Quantum Swarm Copilot Routes
 * Proxies to Rust sidecar /api/v1/quantum endpoints
 */
import { Router, type Request, type Response } from 'express';
import axios, { AxiosError } from 'axios';
import { z } from 'zod';
import crypto from 'crypto';
import { asyncHandler } from '../middleware/errorHandler.js';
import { optionalAuth } from '../middleware/auth.js';
import { logger } from '../services/logger.js';
import { RUST_SIDECAR_URL, SIDECAR_API_PATHS, SIDECAR_TIMEOUTS } from '../config/sidecar.js';

const DEFAULT_TIMEOUT_MS = SIDECAR_TIMEOUTS.DEFAULT * 3; // 30s for quantum operations
const SCAN_TIMEOUT_MS = SIDECAR_TIMEOUTS.SCAN;

const router = Router();
router.use(optionalAuth);

// Zod schemas
const SwarmDiscoverSchema = z.object({
  codebase_root: z.string().min(1),
});

const SharkScanSchema = z.object({
  target_path: z.string().min(1),
  file_extensions: z.array(z.string()).default([]),
});

const MultiverseForkSchema = z.object({
  parent_id: z.string().optional(),
  branch_name: z.string().min(1),
  resonance_features: z.array(z.number()).optional(),
});

const MultiverseCollapseSchema = z.object({
  candidate_branch_ids: z.array(z.string()).min(1),
});

// Helper para forward de error
function handleProxyError(err: unknown, res: Response, requestId: string, endpoint: string) {
  if (err instanceof AxiosError) {
    if (err.code === 'ECONNABORTED' || err.code === 'ETIMEDOUT') {
      logger.warn('QUANTUM_SIDECAR_TIMEOUT', { request_id: requestId, endpoint });
      return res.status(504).json({
        error: 'QUANTUM_SIDECAR_TIMEOUT',
        message: 'Rust sidecar timeout',
        request_id: requestId,
      });
    }
    if (err.response) {
      return res.status(err.response.status).json({ ...err.response.data, request_id: requestId });
    }
    logger.error('QUANTUM_SIDECAR_UNAVAILABLE', { request_id: requestId, endpoint });
    return res.status(502).json({
      error: 'QUANTUM_SIDECAR_UNAVAILABLE',
      message: 'Rust sidecar unreachable',
      request_id: requestId,
    });
  }
  logger.error('QUANTUM_INTERNAL_ERROR', { request_id: requestId, endpoint, error: String(err) });
  return res.status(500).json({ error: 'INTERNAL_ERROR', request_id: requestId });
}

// POST /swarm/discover
router.post(
  '/swarm/discover',
  asyncHandler(async (req: Request, res: Response) => {
    const requestId = (req.headers['x-request-id'] as string) ?? crypto.randomUUID();
    const parsed = SwarmDiscoverSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    try {
      const response = await axios.post(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.QUANTUM}/swarm/discover`,
        parsed.data,
        { timeout: DEFAULT_TIMEOUT_MS }
      );
      return res.status(response.status).json(response.data);
    } catch (err) {
      return handleProxyError(err, res, requestId, '/quantum/swarm/discover');
    }
  })
);

// POST /shark/scan
router.post(
  '/shark/scan',
  asyncHandler(async (req: Request, res: Response) => {
    const requestId = (req.headers['x-request-id'] as string) ?? crypto.randomUUID();
    const parsed = SharkScanSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    try {
      const response = await axios.post(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.QUANTUM}/shark/scan`,
        parsed.data,
        { timeout: SCAN_TIMEOUT_MS }
      );
      return res.status(response.status).json(response.data);
    } catch (err) {
      return handleProxyError(err, res, requestId, '/quantum/shark/scan');
    }
  })
);

// POST /multiverse/fork
router.post(
  '/multiverse/fork',
  asyncHandler(async (req: Request, res: Response) => {
    const requestId = (req.headers['x-request-id'] as string) ?? crypto.randomUUID();
    const parsed = MultiverseForkSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    try {
      const response = await axios.post(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.QUANTUM}/multiverse/fork`,
        parsed.data,
        { timeout: DEFAULT_TIMEOUT_MS }
      );
      return res.status(response.status).json(response.data);
    } catch (err) {
      return handleProxyError(err, res, requestId, '/quantum/multiverse/fork');
    }
  })
);

// POST /multiverse/collapse
router.post(
  '/multiverse/collapse',
  asyncHandler(async (req: Request, res: Response) => {
    const requestId = (req.headers['x-request-id'] as string) ?? crypto.randomUUID();
    const parsed = MultiverseCollapseSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues });
    try {
      const response = await axios.post(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.QUANTUM}/multiverse/collapse`,
        parsed.data,
        { timeout: DEFAULT_TIMEOUT_MS }
      );
      return res.status(response.status).json(response.data);
    } catch (err) {
      return handleProxyError(err, res, requestId, '/quantum/multiverse/collapse');
    }
  })
);

// GET /mitochondrial/health
router.get(
  '/mitochondrial/health',
  asyncHandler(async (req: Request, res: Response) => {
    const requestId = (req.headers['x-request-id'] as string) ?? crypto.randomUUID();
    try {
      const response = await axios.get(
        `${RUST_SIDECAR_URL}${SIDECAR_API_PATHS.QUANTUM}/mitochondrial/health`,
        {
          timeout: DEFAULT_TIMEOUT_MS,
        }
      );
      return res.status(response.status).json(response.data);
    } catch (err) {
      return handleProxyError(err, res, requestId, '/quantum/mitochondrial/health');
    }
  })
);

// Health check endpoint for this router
router.get('/health', async (_req: Request, res: Response) => {
  res.json({
    service: 'quantum-swarm-proxy',
    status: 'operational',
    sidecar_url: RUST_SIDECAR_URL,
    note: 'Quantum Swarm endpoints are experimental and may not be implemented on the sidecar',
  });
});

export default router;
