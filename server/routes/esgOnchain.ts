/**
 * ESG On-Chain Routes — proxy to rust-sidecar `/api/v1/esg-onchain/*`
 *
 * Wires the previously orphaned blockchain modules to the API surface:
 *  - EsgOnchain: ESG report hashes + Merkle proofs + compliance scores
 *  - CarbonCreditsEngine: mint / transfer / retire / query carbon credits (StateDb)
 *  - ImpactVerificationEngine: BlockImpactProof verification + verifier reputations
 *  - ZkProvingSystem: circuits + stats (proof endpoints return "simulated": true)
 *
 * All routes require authentication (ESG/impact data is tenant-scoped).
 */

import { Router, Request, Response } from 'express';
import axios from 'axios';
import { extractJWT, authenticateUser } from '../middleware/auth.js';
import { asyncHandler, BadRequestError } from '../middleware/errorHandler.js';
import { userRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();
router.use(extractJWT(), authenticateUser());

const SIDECAR_URL = process.env.RUST_SIDECAR_URL || 'http://127.0.0.1:8080';
const BASE = `${SIDECAR_URL}/api/v1/esg-onchain`;

function param(req: Request, name: string): string {
  const value = (req.params as Record<string, string | string[] | undefined>)[name];
  return Array.isArray(value) ? String(value[0]) : String(value ?? '');
}

async function proxy(req: Request, res: Response, method: 'get' | 'post', path: string, body?: unknown) {
  try {
    const response =
      method === 'get'
        ? await axios.get(`${BASE}${path}`, { timeout: 15000 })
        : await axios.post(`${BASE}${path}`, body, { timeout: 15000 });
    return res.status(response.status).json(response.data);
  } catch (error: any) {
    const status = error.response?.status || 502;
    return res.status(status).json({
      error: 'esg_onchain_upstream_error',
      message: error.response?.data?.message || error.message,
      upstream: error.response?.data,
    });
  }
}

// ─── ESG Reports ────────────────────────────────────────────────────────

/** POST /api/v1/esg-onchain/report — publish an ESG report on-chain (SHA-256 hash). */
router.post(
  '/report',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const report = req.body?.report ?? req.body;
    if (!report) throw new BadRequestError('ESG report payload is required');
    await proxy(req, res, 'post', '/report', report);
  })
);

/** GET /api/v1/esg-onchain/reports/:entityId — list on-chain reports for an entity. */
router.get(
  '/reports/:entityId',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'get', `/reports/${encodeURIComponent(param(req, 'entityId'))}`);
  })
);

/** GET /api/v1/esg-onchain/compliance/:entityId/:standard — compliance score (gri305|sasb|tcfd|esrs|consolidated). */
router.get(
  '/compliance/:entityId/:standard',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(
      req,
      res,
      'get',
      `/compliance/${encodeURIComponent(param(req, 'entityId'))}/${encodeURIComponent(param(req, 'standard'))}`
    );
  })
);

/** GET /api/v1/esg-onchain/merkle-proof/:reportId — Merkle proof for an ESG report. */
router.get(
  '/merkle-proof/:reportId',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'get', `/merkle-proof/${encodeURIComponent(param(req, 'reportId'))}`);
  })
);

// ─── Carbon Credits ─────────────────────────────────────────────────────

/** POST /api/v1/esg-onchain/carbon/mint — mint a carbon credit. */
router.post(
  '/carbon/mint',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { standard, amount_tonnes, project_id, verifier_id, owner_address } = req.body || {};
    if (!standard || amount_tonnes == null || !project_id || !verifier_id || !owner_address) {
      throw new BadRequestError(
        'standard, amount_tonnes, project_id, verifier_id and owner_address are required'
      );
    }
    await proxy(req, res, 'post', '/carbon/mint', {
      standard,
      amount_tonnes,
      project_id,
      verifier_id,
      owner_address,
    });
  })
);

/** POST /api/v1/esg-onchain/carbon/transfer — transfer a credit between addresses. */
router.post(
  '/carbon/transfer',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { credit_id, from_address, to_address } = req.body || {};
    if (!credit_id || !from_address || !to_address) {
      throw new BadRequestError('credit_id, from_address and to_address are required');
    }
    await proxy(req, res, 'post', '/carbon/transfer', { credit_id, from_address, to_address });
  })
);

/** POST /api/v1/esg-onchain/carbon/retire — retire (offset) a carbon credit. */
router.post(
  '/carbon/retire',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { credit_id, owner_address, reason } = req.body || {};
    if (!credit_id || !owner_address || !reason) {
      throw new BadRequestError('credit_id, owner_address and reason are required');
    }
    await proxy(req, res, 'post', '/carbon/retire', { credit_id, owner_address, reason });
  })
);

/** GET /api/v1/esg-onchain/carbon/credit/:creditId */
router.get(
  '/carbon/credit/:creditId',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'get', `/carbon/credit/${encodeURIComponent(param(req, 'creditId'))}`);
  })
);

/** GET /api/v1/esg-onchain/carbon/owner/:ownerAddress */
router.get(
  '/carbon/owner/:ownerAddress',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'get', `/carbon/owner/${encodeURIComponent(param(req, 'ownerAddress'))}`);
  })
);

/** GET /api/v1/esg-onchain/carbon/standard/:standard — total valid tonnes CO2e. */
router.get(
  '/carbon/standard/:standard',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'get', `/carbon/standard/${encodeURIComponent(param(req, 'standard'))}`);
  })
);

// ─── Impact Verification ────────────────────────────────────────────────

/** POST /api/v1/esg-onchain/impact/verify — verify a BlockImpactProof. */
router.post(
  '/impact/verify',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { proof, verifier_id } = req.body || {};
    if (!proof || !verifier_id) {
      throw new BadRequestError('proof and verifier_id are required');
    }
    await proxy(req, res, 'post', '/impact/verify', { proof, verifier_id });
  })
);

/** GET /api/v1/esg-onchain/impact/verifiers — verifier reputations. */
router.get(
  '/impact/verifiers',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'get', '/impact/verifiers');
  })
);

// ─── ZK (proof endpoints are SIMULATED upstream) ────────────────────────

/** GET /api/v1/esg-onchain/zk/stats */
router.get(
  '/zk/stats',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'get', '/zk/stats');
  })
);

/** GET /api/v1/esg-onchain/zk/circuits */
router.get(
  '/zk/circuits',
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'get', '/zk/circuits');
  })
);

/** POST /api/v1/esg-onchain/zk/circuits — register a ZK circuit. */
router.post(
  '/zk/circuits',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    if (!req.body) throw new BadRequestError('ZkCircuit payload is required');
    await proxy(req, res, 'post', '/zk/circuits', req.body);
  })
);

/** POST /api/v1/esg-onchain/zk/prove/snark — [SIMULATED] proof generation. */
router.post(
  '/zk/prove/snark',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    const { circuit_id, transition } = req.body || {};
    if (!circuit_id || !transition) {
      throw new BadRequestError('circuit_id and transition are required');
    }
    await proxy(req, res, 'post', '/zk/prove/snark', { circuit_id, transition });
  })
);

/** POST /api/v1/esg-onchain/zk/verify/:proofId — [SIMULATED] proof verification. */
router.post(
  '/zk/verify/:proofId',
  userRateLimiter,
  asyncHandler(async (req: Request, res: Response) => {
    await proxy(req, res, 'post', `/zk/verify/${encodeURIComponent(param(req, 'proofId'))}`);
  })
);

export default router;
