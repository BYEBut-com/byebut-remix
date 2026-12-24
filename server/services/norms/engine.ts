/**
 * Engine norms/ — evaluación stateless de readiness contra un estándar.
 *
 * Reglas:
 *  - La evidencia es DECLARADA por el evaluador (doc_hash sha256 o URL);
 *    el engine no verifica el contenido del documento — verifica cobertura
 *    y consistencia. La verificación profunda del documento es Fase 2.
 *  - Status de un check: 'pass' si alguna evidencia pass lo cubre;
 *    'fail' si hay evidencia fail y ninguna pass; si no, 'pending'.
 *    Un check nunca queda "verde" sin evidencia que lo respalde.
 *  - pack_hash = sha256 del JSON canónico del reporte (sin campos
 *    volátiles) — exportable y re-verificable por terceros.
 *
 * Spec: docs/ESTRATEGIA_EVIDENCIA_VERIFICABLE_2026-12-21.md §3.1
 */

import { canonicalJson, sha256Hex } from '../ipTrust.js';
import { getLocalNorm, getStandard, listStandards } from './catalog.js';
import type {
  CheckResult,
  ClauseResult,
  EvidenceStatus,
  NormEvidenceItem,
  ReadinessReport,
} from './types.js';

export interface AssessInput {
  standard_id: string;
  country: string;
  org_id?: string | null;
  evidence?: NormEvidenceItem[];
}

const HASH_RE = /^[0-9a-f]{64}$/i;
const CLAUSE_RE = /^\d+(\.\d+)*$/;

/** Valida items de evidencia; devuelve errores legibles o null. */
export function validateEvidence(evidence: NormEvidenceItem[]): string[] {
  const errors: string[] = [];
  for (const [i, item] of evidence.entries()) {
    const at = `evidence[${i}]`;
    if (!item.clause_id || !CLAUSE_RE.test(item.clause_id)) {
      errors.push(`${at}: clause_id inválido ('${item.clause_id}') — formato N.N`);
    }
    if (!['pass', 'fail', 'pending'].includes(item.status)) {
      errors.push(`${at}: status debe ser pass|fail|pending`);
    }
    if (item.doc_hash && !HASH_RE.test(item.doc_hash)) {
      errors.push(`${at}: doc_hash debe ser sha256 hex (64 chars)`);
    }
    if (!item.doc_hash && !item.url && item.status === 'pass') {
      // Un pass sin evidencia referenciable es una afirmación vacía —
      // se permite pero queda marcado para auditoría (honestidad > bloqueo).
      errors.push(`${at}: pass sin doc_hash ni url — evidencia no referenciable`);
    }
  }
  return errors;
}

function worstStatus(items: NormEvidenceItem[]): EvidenceStatus {
  if (items.some((e) => e.status === 'pass')) return 'pass';
  if (items.some((e) => e.status === 'fail')) return 'fail';
  return 'pending';
}

/**
 * Evalúa un org contra un estándar. Determinista: mismo input → mismo
 * reporte (excepto generated_at, excluido del pack_hash).
 */
export function assess(
  input: AssessInput
): ReadinessReport | { error: string; details?: string[] } {
  const standard = getStandard(input.standard_id);
  if (!standard) {
    return {
      error: 'unknown_standard',
      details: [
        `Estándares disponibles: ${listStandards()
          .map((s) => s.id)
          .join(', ')}`,
      ],
    };
  }

  const country = (input.country || '').toUpperCase();
  if (!country) {
    return { error: 'country_required' };
  }

  const evidence = input.evidence ?? [];
  const evidenceErrors = validateEvidence(evidence);
  if (evidenceErrors.length) {
    return { error: 'invalid_evidence', details: evidenceErrors };
  }

  // Índice evidencia por cláusula (match exacto o por prefijo de check).
  const byClause = new Map<string, NormEvidenceItem[]>();
  for (const item of evidence) {
    const list = byClause.get(item.clause_id) ?? [];
    list.push(item);
    byClause.set(item.clause_id, list);
  }

  const clauses: ClauseResult[] = [];
  let checksTotal = 0;
  let checksPass = 0;
  let checksFail = 0;
  let mandatoryChecks = 0;
  let mandatoryPass = 0;

  for (const clause of standard.clauses) {
    const clauseEvidence = byClause.get(clause.id) ?? [];
    const checks: CheckResult[] = clause.checks.map((tpl) => {
      // Evidencia dirigida al check específico tiene prioridad; si no,
      // la evidencia a nivel cláusula aplica a todos sus checks.
      const specific = clauseEvidence.filter(
        (e) => e.check_id === tpl.id || e.check_id === undefined || e.check_id === ''
      );
      const status = worstStatus(specific);
      return {
        clause_id: clause.id,
        check_id: tpl.id,
        description: tpl.description,
        evidence_required: tpl.evidence_required,
        status,
        evidence: specific,
      };
    });

    // Estado de cláusula: pass solo si TODOS sus checks pasan;
    // fail si alguno falla; si no, pending (cobertura parcial ≠ pass).
    const clauseStatus: ClauseResult['status'] = checks.every((c) => c.status === 'pass')
      ? 'pass'
      : checks.some((c) => c.status === 'fail')
        ? 'fail'
        : 'pending';

    for (const c of checks) {
      checksTotal++;
      if (clause.mandatory) mandatoryChecks++;
      if (c.status === 'pass') {
        checksPass++;
        if (clause.mandatory) mandatoryPass++;
      } else if (c.status === 'fail') {
        checksFail++;
      }
    }

    clauses.push({
      clause_id: clause.id,
      title: clause.title,
      mandatory: clause.mandatory,
      status: clauseStatus,
      checks,
    });
  }

  const pct = (num: number, den: number) => (den === 0 ? 0 : Math.round((num / den) * 100));

  const report: Omit<ReadinessReport, 'pack_hash' | 'generated_at'> = {
    standard: { id: standard.id, name: standard.name, version: standard.version },
    country,
    local_norm: getLocalNorm(country),
    org_id: input.org_id ?? null,
    clauses_total: standard.clauses.length,
    checks_total: checksTotal,
    checks_pass: checksPass,
    checks_fail: checksFail,
    checks_pending: checksTotal - checksPass - checksFail,
    readiness_score: pct(checksPass, checksTotal),
    mandatory_score: pct(mandatoryPass, mandatoryChecks),
    clauses,
  };

  // pack_hash sobre el contenido canónico — generado_at queda fuera para
  // que el mismo input reproducible produzca el mismo hash.
  const packHash = sha256Hex(canonicalJson(report));

  return {
    ...report,
    pack_hash: packHash,
    generated_at: new Date().toISOString(),
  };
}

/** Atajo para listado de estándares (routes). */
export function standardsSummary() {
  return listStandards().map((s) => ({
    id: s.id,
    name: s.name,
    version: s.version,
    domain: s.domain,
    clauses: s.clauses.length,
    checks: s.clauses.reduce((n, c) => n + c.checks.length, 0),
  }));
}
