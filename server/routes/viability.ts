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
import crypto from 'node:crypto';
import logger from '../services/logger.js';
import { requireAuth } from '../middleware/auth.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { spendBYE, getSpendItem } from '../services/byeSpend.js';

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

// Primer consumidor del catálogo $BYE: POST /assess = 1 oracle_prediction.
// Kill-switch: BYE_VIABILITY_SPEND=off desactiva el cobro (default ON).
const VIABILITY_SPEND_ENABLED = process.env.BYE_VIABILITY_SPEND !== 'off';
const ORACLE_PREDICTION_ITEM = 'oracle_prediction';

function proxyViability(sub: string, req: Request, res: Response, method = 'GET') {
  if (!ALLOWED.has(sub)) {
    return res.status(404).json({ error: `viability sub-path desconocido: ${sub}` });
  }
  const project = projectFromReq(req);
  const path = `/api/v1/viability/${sub}`;
  const isBillableAssess = sub === 'assess' && method === 'POST' && VIABILITY_SPEND_ENABLED;
  const billable = isBillableAssess ? ((req as AuthenticatedRequest).user?.id ?? null) : null;
  const data =
    method !== 'GET'
      ? {
          ...(req.body && typeof req.body === 'object' ? req.body : {}),
          project_id: (req.body as any)?.project_id ?? project,
        }
      : undefined;
  // reference_id es metadata de billing, no va al sidecar.
  const clientReferenceId =
    isBillableAssess && typeof (req.body as any)?.reference_id === 'string'
      ? String((req.body as any).reference_id).slice(0, 128)
      : null;
  if (data) {
    delete (data as Record<string, unknown>).reference_id;
  }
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
    .then(async (response) => {
      // Solo se cobra una respuesta exitosa del oráculo.
      if (!isBillableAssess || response.status < 200 || response.status >= 300) {
        return res.status(response.status).json(response.data);
      }
      if (!billable) {
        // requireAuth garantiza user.id — defensa por si el middleware cambia.
        return res.status(401).json({ error: 'authentication required for billed assess' });
      }
      const referenceId = clientReferenceId ?? `viability-assess:${crypto.randomUUID()}`;
      try {
        const spend = await spendBYE(billable, {
          item_id: ORACLE_PREDICTION_ITEM,
          quantity: 1,
          reference_id: referenceId,
        });
        const unitBye = getSpendItem(ORACLE_PREDICTION_ITEM)?.unit_bye ?? 2;
        return res.status(response.status).json({
          ...response.data,
          bye_spend: {
            spend_id: spend.spend_id,
            tx_id: spend.tx_id,
            item_id: ORACLE_PREDICTION_ITEM,
            amount_bye: unitBye,
            new_available: spend.new_available,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg === 'SPEND_INSUFFICIENT_BALANCE') {
          return res.status(402).json({
            error: 'INSUFFICIENT_BALANCE',
            item_id: ORACLE_PREDICTION_ITEM,
            amount_bye: getSpendItem(ORACLE_PREDICTION_ITEM)?.unit_bye ?? 2,
            catalog: '/api/v1/tokens/spend/catalog',
          });
        }
        if (
          msg.startsWith('SPEND_') ||
          msg === 'SPEND_FAILED' ||
          msg === 'TREASURY_NOT_CONFIGURED'
        ) {
          logger.error('[viability] spend failed — resultado no entregado', {
            userId: billable,
            error: msg,
          });
          return res.status(503).json({ error: 'BILLING_UNAVAILABLE' });
        }
        throw err;
      }
    })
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
