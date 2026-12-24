/**
 * Tipos de la capa norms/ — Compliance Evidence (Vertical A, Fase 1).
 *
 * Spec: docs/ESTRATEGIA_EVIDENCIA_VERIFICABLE_2026-12-21.md §3.1
 * Dos niveles: cláusula ISO universal → norma local adoptada por país.
 * Stateless por diseño: la persistencia de evaluaciones requiere migración
 * (schema = decisión humana); el engine produce reportes hasheados
 * exportables que el cliente puede guardar/anclar después.
 */

export type CountryCode = 'UY' | 'AR' | 'BR' | 'CO' | string;

export interface LocalNorm {
  /** País ISO-3166 alpha-2. */
  country: string;
  /** Norma nacional que adopta la ISO (ej. UNIT-ISO). */
  norm_name: string;
  /** Organismo certificador/acreditador local. */
  certifier: string;
  /** Equivalente ISO de la norma local. */
  iso_equivalent: string;
}

export interface NormCheckTemplate {
  /** Id estable dentro de la cláusula (ej. "4.2.impartiality"). */
  id: string;
  description: string;
  /** Tipos de evidencia que el auditor espera ver (docs, registros). */
  evidence_required: string[];
}

export interface NormClause {
  /** Cláusula ISO (ej. "4.2"). */
  id: string;
  title: string;
  description: string;
  mandatory: boolean;
  checks: NormCheckTemplate[];
}

export interface NormStandard {
  /** Id del estándar (ej. "iso-iec-17025"). */
  id: string;
  name: string;
  version: string;
  domain: string;
  clauses: NormClause[];
}

export type EvidenceStatus = 'pass' | 'fail' | 'pending';

/** Item de evidencia declarado por el evaluador (stateless). */
export interface NormEvidenceItem {
  /** Cláusula ISO a la que aplica (ej. "4.2") o check id específico. */
  clause_id: string;
  check_id?: string;
  status: EvidenceStatus;
  /** sha256 hex (64 chars) del documento de evidencia, si existe. */
  doc_hash?: string;
  /** URL pública de la evidencia (registro, política publicada). */
  url?: string;
  note?: string;
}

export interface CheckResult {
  clause_id: string;
  check_id: string;
  description: string;
  evidence_required: string[];
  status: EvidenceStatus;
  /** Items de evidencia que resolvieron este check. */
  evidence: NormEvidenceItem[];
}

export interface ClauseResult {
  clause_id: string;
  title: string;
  mandatory: boolean;
  status: EvidenceStatus;
  checks: CheckResult[];
}

export interface ReadinessReport {
  standard: { id: string; name: string; version: string };
  country: string;
  local_norm: LocalNorm | null;
  org_id: string | null;
  clauses_total: number;
  checks_total: number;
  checks_pass: number;
  checks_fail: number;
  checks_pending: number;
  /** % de checks en pass (0-100). */
  readiness_score: number;
  /** % de checks pass sobre cláusulas mandatory (0-100). */
  mandatory_score: number;
  clauses: ClauseResult[];
  /** sha256 del JSON canónico del reporte (sin campos volátiles). */
  pack_hash: string;
  generated_at: string;
}
