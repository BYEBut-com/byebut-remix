/**
 * Norms Layer — Compliance Evidence (Vertical A, Fase 1).
 *
 * Spec: docs/ESTRATEGIA_EVIDENCIA_VERIFICABLE_2026-12-21.md §3.1
 *
 * Público (lectura de catálogo + evaluación stateless — sin auth porque
 * el readiness scan es el imán gratis del GTM; los datos son declarativos):
 *  - GET  /standards                     estándares soportados
 *  - GET  /standards/:id                 catálogo de cláusulas + checks
 *  - GET  /local-norms                   mapa país → norma local + certificador
 *  - POST /assess                        evalúa readiness {standard, country,
 *                                        org_id?, evidence[]} → reporte + pack_hash
 *
 * Stateless: no persiste evaluaciones (schema requiere migración humana).
 * El pack_hash es el artefacto exportable verificable por terceros.
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { createLimiter, keyGeneratorIP } from '../middleware/rate-limit.js';
import { logger } from '../services/logger.js';
import {
  getStandard,
  getLocalNorm,
  listStandards,
  LOCAL_NORMS,
} from '../services/norms/catalog.js';
import { assess, standardsSummary } from '../services/norms/engine.js';
import { getAssessmentByPackHash, saveAssessment } from '../services/norms/store.js';
import { canonicalJson, sha256Hex } from '../services/ipTrust.js';

const router = Router();

// La evaluación es cómputo puro pero el assess es el endpoint "comercial"
// del readiness scan — cap holgado anti-scraping.
const assessLimiter = createLimiter(
  60,
  60,
  keyGeneratorIP(),
  'Demasiadas evaluaciones seguidas. Intentá más tarde.'
);

const HASH_RE = /^[0-9a-f]{64}$/i;

const AssessSchema = z.object({
  standard_id: z.string().trim().min(3).max(60),
  country: z.string().trim().length(2),
  org_id: z.string().trim().max(120).optional().nullable(),
  evidence: z
    .array(
      z.object({
        clause_id: z
          .string()
          .trim()
          .regex(/^\d+(\.\d+)*$/, 'formato N.N'),
        check_id: z.string().trim().max(120).optional(),
        status: z.enum(['pass', 'fail', 'pending']),
        doc_hash: z.string().trim().regex(HASH_RE, 'sha256 hex (64 chars)').optional(),
        url: z.string().trim().url().max(1000).optional(),
        note: z.string().trim().max(500).optional(),
      })
    )
    .max(500)
    .optional()
    .default([]),
});

router.get('/standards', (_req: Request, res: Response) => {
  res.json({ success: true, standards: standardsSummary() });
});

router.get('/standards/:id', (req: Request, res: Response) => {
  const standard = getStandard(String(req.params.id));
  if (!standard) {
    return res.status(404).json({
      success: false,
      error: 'unknown_standard',
      available: listStandards().map((s) => s.id),
    });
  }
  return res.json({
    success: true,
    standard: {
      id: standard.id,
      name: standard.name,
      version: standard.version,
      domain: standard.domain,
      clauses: standard.clauses,
    },
  });
});

router.get('/local-norms', (_req: Request, res: Response) => {
  res.json({ success: true, local_norms: LOCAL_NORMS });
});

router.get('/local-norms/:country', (req: Request, res: Response) => {
  const norm = getLocalNorm(String(req.params.country));
  if (!norm) {
    return res.status(404).json({ success: false, error: 'no_local_norm_for_country' });
  }
  return res.json({ success: true, local_norm: norm });
});

router.post('/assess', assessLimiter, async (req: Request, res: Response) => {
  const parsed = AssessSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: 'invalid_payload',
      details: parsed.error.flatten().fieldErrors,
    });
  }
  const input = parsed.data;
  const result = assess({
    standard_id: input.standard_id,
    country: input.country,
    org_id: input.org_id ?? null,
    evidence: input.evidence,
  });
  if ('error' in result) {
    return res.status(400).json({ success: false, ...result });
  }
  logger.info('[norms] assess', {
    standard: input.standard_id,
    country: input.country,
    readiness_score: result.readiness_score,
  });
  // Persistencia best-effort: pack_hash UNIQUE hace el upsert idempotente.
  await saveAssessment(result);
  return res.json({ success: true, report: result });
});

const PACK_HASH_RE = /^[0-9a-f]{64}$/i;

// Verificación pública del evidence pack — el "imán gratis" del GTM:
// cualquiera con el pack_hash puede comprobar que el reporte existe y
// que su contenido canónico reproduce el hash (integridad verificable).
router.get('/score/:packHash', async (req: Request, res: Response) => {
  const packHash = String(req.params.packHash).toLowerCase();
  if (!PACK_HASH_RE.test(packHash)) {
    return res.status(400).json({ success: false, error: 'invalid_pack_hash' });
  }
  const row = await getAssessmentByPackHash(packHash);
  if (!row) {
    return res.status(404).json({ success: false, error: 'assessment_not_found' });
  }
  // Recomputar el hash canónico del reporte almacenado (sin los campos
  // volátiles pack_hash/generated_at) — misma receta que engine.assess.
  const { pack_hash: _ph, generated_at: _ga, ...canonical } = row.report;
  const recomputed = sha256Hex(canonicalJson(canonical));
  return res.json({
    success: true,
    verified: recomputed === packHash && row.pack_hash === packHash,
    assessment: {
      standard: row.report.standard,
      country: row.country,
      org_id: row.org_id,
      readiness_score: row.readiness_score,
      mandatory_score: row.mandatory_score,
      pack_hash: row.pack_hash,
      generated_at: row.report.generated_at,
      created_at: row.created_at,
    },
    report: row.report,
  });
});

export default router;
