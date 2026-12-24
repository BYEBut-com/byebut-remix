/**
 * Store norms/ — persistencia de evaluaciones en `norm_assessments`.
 *
 * La tabla la creó supabase/migrations/20261224000000_norm_assessments.sql.
 * pack_hash es UNIQUE: re-evaluar el mismo input canónico es idempotente
 * (upsert no-op). El reporte completo queda en JSONB para verificación
 * pública vía GET /api/v1/norms/score/:pack_hash.
 *
 * Spec: docs/ESTRATEGIA_EVIDENCIA_VERIFICABLE_2026-12-21.md §3.1
 */

import { supabaseAdmin } from '../supabaseClient.js';
import { logger } from '../logger.js';
import type { ReadinessReport } from './types.js';

const TABLE = 'norm_assessments';

interface AssessmentRow {
  id: string;
  standard_id: string;
  standard_name: string;
  standard_version: string;
  country: string;
  org_id: string | null;
  readiness_score: number;
  mandatory_score: number;
  pack_hash: string;
  report: ReadinessReport;
  created_at: string;
}

/** Persiste el reporte. Nunca lanza: la evaluación ya se devolvió al
 *  cliente; un fallo de DB se loguea y no debe romper el request. */
export async function saveAssessment(report: ReadinessReport): Promise<void> {
  const { error } = await supabaseAdmin.from(TABLE).upsert(
    {
      standard_id: report.standard.id,
      standard_name: report.standard.name,
      standard_version: report.standard.version,
      country: report.country,
      org_id: report.org_id,
      readiness_score: report.readiness_score,
      mandatory_score: report.mandatory_score,
      pack_hash: report.pack_hash,
      report,
    },
    { onConflict: 'pack_hash', ignoreDuplicates: true }
  );
  if (error) {
    logger.warn('[norms] no se pudo persistir assessment', { error: error.message });
  }
}

export async function getAssessmentByPackHash(packHash: string): Promise<AssessmentRow | null> {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('*')
    .eq('pack_hash', packHash)
    .maybeSingle();
  if (error) {
    logger.warn('[norms] error leyendo assessment', { error: error.message });
    return null;
  }
  return (data as AssessmentRow | null) ?? null;
}
