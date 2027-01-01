import { Router, Request, Response } from 'express';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';

const router = Router();

/**
 * Outcome loop: cada claim verified/rejected se reporta al oráculo (:8087)
 * como outcome real — alimenta la calibración del predictor.
 * Fire-and-forget: si el oráculo está caído no bloquea la verificación.
 */
function reportClaimOutcome(entry: ClaimEntry, passed: boolean): void {
  const key = process.env.SIDECAR_API_KEY?.trim();
  const base = process.env.ORACLE_URL || 'http://127.0.0.1:8087';
  if (!key) return; // sin key no hay auth — skip silencioso
  const period = new Date().toISOString().slice(0, 7);
  void fetch(`${base}/api/v1/business/outcomes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Sidecar-Key': key },
    body: JSON.stringify({
      metric: `custom:claim_${passed ? 'verified' : 'rejected'}`,
      value: 1,
      period,
      project_id: 'byebut',
      source: `claims-ledger:${entry.id} by ${entry.made_by ?? 'unknown'}`,
    }),
  }).catch(() => {
    /* oráculo caído — no bloquear */
  });
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const LEDGER_PATH =
  process.env.CLAIMS_LEDGER_PATH ||
  resolve(__dirname, '..', '..', '.harness', 'claims-ledger.json');

interface ClaimEntry {
  id: string;
  description?: string;
  claim?: string;
  made_by?: string;
  timestamp?: string;
  status: 'pending' | 'verified' | 'rejected' | string;
  evidence_files?: string[];
  verified_at?: string | null;
  check_results?: Record<string, boolean | undefined>;
  [key: string]: unknown;
}

interface ClaimsLedger {
  version?: number;
  generated_at?: string;
  claims: ClaimEntry[];
  [key: string]: unknown;
}

function readLedger(): ClaimsLedger {
  if (!existsSync(LEDGER_PATH)) {
    return { version: 1, generated_at: new Date().toISOString().slice(0, 10), claims: [] };
  }
  const raw = readFileSync(LEDGER_PATH, 'utf8');
  const parsed = JSON.parse(raw) as ClaimsLedger;
  if (!Array.isArray(parsed.claims)) {
    parsed.claims = [];
  }
  return parsed;
}

function writeLedger(ledger: ClaimsLedger): void {
  mkdirSync(dirname(LEDGER_PATH), { recursive: true });
  writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2));
}

const createClaimSchema = z.object({
  id: z.string().min(1).max(160).optional(),
  description: z.string().min(1).max(2000),
  evidence_files: z.array(z.string().min(1)).default([]),
  made_by: z.string().min(1).max(160),
});

const verifyClaimSchema = z.object({
  check_results: z.object({
    test_passed: z.boolean().optional(),
    typecheck_passed: z.boolean().optional(),
    build_passed: z.boolean().optional(),
    docs_verify_passed: z.boolean().optional(),
  }),
});

/**
 * GET /api/v1/claims
 * Lista claims del ledger (.harness/claims-ledger.json). Opcional ?status=pending|verified|rejected
 */
router.get('/', (req: Request, res: Response) => {
  try {
    const ledger = readLedger();
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : null;
    const claims = statusFilter
      ? ledger.claims.filter((c) => c.status === statusFilter)
      : ledger.claims;
    res.json({ claims, total: claims.length });
  } catch (err) {
    res.status(500).json({ error: 'failed_to_read_claims_ledger', detail: String(err) });
  }
});

/**
 * POST /api/v1/claims
 * Registra un nuevo claim con status "pending".
 */
router.post('/', (req: Request, res: Response) => {
  const parsed = createClaimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_claim_payload', issues: parsed.error.issues });
    return;
  }

  try {
    const ledger = readLedger();
    const id = parsed.data.id || `claim-${randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const entry: ClaimEntry = {
      id,
      description: parsed.data.description,
      made_by: parsed.data.made_by,
      timestamp: now,
      status: 'pending',
      evidence_files: parsed.data.evidence_files,
      verified_at: null,
    };
    ledger.claims.push(entry);
    writeLedger(ledger);
    res.status(201).json(entry);
  } catch (err) {
    res.status(500).json({ error: 'failed_to_write_claims_ledger', detail: String(err) });
  }
});

/**
 * POST /api/v1/claims/:id/verify
 * Verifica un claim en base a check_results.
 * Si todos los checks reportados pasan (y al menos uno fue reportado) → status: "verified".
 * Si alguno falla → status: "rejected".
 */
router.post('/:id/verify', (req: Request, res: Response) => {
  const parsed = verifyClaimSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'invalid_verify_payload', issues: parsed.error.issues });
    return;
  }

  try {
    const ledger = readLedger();
    const entry = ledger.claims.find((c) => c.id === req.params.id);
    if (!entry) {
      res.status(404).json({ error: 'claim_not_found', id: req.params.id });
      return;
    }

    const checks = parsed.data.check_results;
    const values = Object.values(checks).filter((v): v is boolean => typeof v === 'boolean');
    const allPassed = values.length > 0 && values.every((v) => v === true);

    entry.check_results = checks;
    entry.status = allPassed ? 'verified' : 'rejected';
    entry.verified_at = new Date().toISOString();

    writeLedger(ledger);
    reportClaimOutcome(entry, allPassed);
    res.json(entry);
  } catch (err) {
    res.status(500).json({ error: 'failed_to_verify_claim', detail: String(err) });
  }
});

export default router;
