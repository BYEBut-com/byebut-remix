/**
 * Compliance Metrics Routes - GDPR/LGPD Compliance Monitoring
 *
 * Propósito:
 * - Exponer métricas de compliance GDPR/LGPD basadas en datos REALES.
 * - Estado de solicitudes de eliminación (derecho al olvido, Art. 17).
 * - Inventario de tablas con datos personales y su política de retención.
 * - Audit trail de eventos de compliance desde `audit_log`.
 *
 * IMPORTANTE (honestidad): NO existe un motor de retención automática
 * (pg_cron / jobs de purga) implementado. Por eso el estado general se
 * reporta como `not_assessed` — nunca `compliant` — hasta que exista
 * una política de retención configurada y verificable.
 */

import { Router, Request, Response } from 'express';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { logger } from '../services/logger.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

// Todo el surface es monitoreo interno de compliance (audit_log con
// user_id/ip_address/device_id, reportes de hasta 500 eventos). El único
// consumidor conocido es /admin/internal/monitoring → admin-only.
router.use(requireAuth, requireAdmin);

// Tablas con datos personales relevantes para retención/GDPR.
// retention_policy refleja lo que EXISTE hoy: no hay políticas configuradas.
const PII_TABLES = [
  'profiles',
  'screen_time_logs',
  'carbon_logs',
  'carbon_metrics',
  'deletion_requests',
  'audit_log',
] as const;

// Eventos de audit_log relevantes para cumplimiento (tipos reales de AuditEventType).
const COMPLIANCE_EVENT_TYPES = [
  'minor_data_deletion_requested',
  'minor_data_deletion_cancelled',
  'admin_processed_minor_deletions',
  'minor_retention_policy_updated',
  'parental_consent',
  'age_verification',
  'rls_compliance_audit',
  'dpa_compliance',
];

async function countRows(table: string): Promise<number | null> {
  const { count, error } = await supabaseAdmin
    .from(table)
    .select('*', { count: 'exact', head: true });
  if (error) {
    logger.warn('[Compliance] count failed', { table, error: error.message });
    return null;
  }
  return count ?? 0;
}

// ============================================
// GET /api/compliance/status
// Estado general — honesto: sin motor de retención → not_assessed.
// ============================================

router.get('/status', async (_req: Request, res: Response) => {
  try {
    // Solicitudes de eliminación (derecho al oludo GDPR Art. 17)
    const { data: deletionRows, error: delError } = await supabaseAdmin
      .from('deletion_requests')
      .select('status');

    const deletionCounts: Record<string, number> = {};
    if (!delError && deletionRows) {
      for (const row of deletionRows as Array<{ status: string }>) {
        deletionCounts[row.status] = (deletionCounts[row.status] ?? 0) + 1;
      }
    }

    // Eventos de compliance en audit_log (últimos 30 días)
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const { count: complianceEvents30d } = await supabaseAdmin
      .from('audit_log')
      .select('*', { count: 'exact', head: true })
      .in('event_type', COMPLIANCE_EVENT_TYPES)
      .gte('event_timestamp', since);

    // Inventario de tablas con datos personales
    const inventory = await Promise.all(
      PII_TABLES.map(async (table) => ({
        table_name: table,
        total_records: await countRows(table),
        retention_policy: 'not_configured',
        compliance_status: 'not_assessed',
      }))
    );

    const pendingDeletions = (deletionCounts['pending'] ?? 0) + (deletionCounts['processing'] ?? 0);

    res.json({
      timestamp: new Date().toISOString(),
      // Sin retención automática implementada no podemos declarar compliance.
      overall_status: 'not_assessed',
      assessment_basis: 'structural_inventory_only',
      note: 'No hay motor de retención automática (jobs de purga) implementado. Este reporte es un inventario estructural, no una certificación de compliance.',
      deletion_requests: {
        available: !delError,
        by_status: deletionCounts,
        pending_or_processing: pendingDeletions,
      },
      compliance_events_last_30d: complianceEvents30d ?? 0,
      frameworks: {
        gdpr: {
          status: 'not_assessed',
          articles: [
            'Art. 5(1)(e) - Storage Limitation',
            'Art. 17 - Right to Erasure (deletion_requests implementado)',
          ],
          note: ' deletion_requests + minorDataDeletionService cubren el flujo de solicitud; falta retención automática.',
        },
        lgpd: {
          status: 'not_assessed',
          articles: ['Art. 7 - Data Processing Principles', 'Art. 9 - Data Retention'],
        },
      },
      data_retention: inventory,
    });
  } catch (error: any) {
    logger.error('[Compliance Metrics] Error en /status', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================
// GET /api/compliance/retention-report
// Inventario detallado — honesto: sin políticas configuradas.
// ============================================

router.get('/retention-report', async (_req: Request, res: Response) => {
  try {
    const tables = await Promise.all(
      PII_TABLES.map(async (table) => {
        const total = await countRows(table);
        return {
          table_name: table,
          total_records: total,
          records_subject_to_retention: null,
          retention_policy: 'not_configured',
          cutoff_date: null,
          last_cleanup: null,
          compliance_status: 'not_assessed',
          recommendations:
            total === null
              ? ['No se pudo contar la tabla (verificar permisos/schema).']
              : [
                  'No hay política de retención configurada para esta tabla.',
                  'Definir retention_policy y job de purga antes de declarar compliance.',
                ],
        };
      })
    );

    res.json({
      timestamp: new Date().toISOString(),
      report_generated: true,
      assessment: 'structural_inventory_only',
      tables,
    });
  } catch (error: any) {
    logger.error('[Compliance Metrics] Error en /retention-report', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================
// GET /api/compliance/audit-trail
// Eventos de compliance reales desde audit_log.
// ============================================

router.get('/audit-trail', async (req: Request, res: Response) => {
  try {
    const limit = Math.min(parseInt(String(req.query.limit ?? '50'), 10) || 50, 200);
    const offset = Math.max(parseInt(String(req.query.offset ?? '0'), 10) || 0, 0);

    const { data, error, count } = await supabaseAdmin
      .from('audit_log')
      .select('*', { count: 'exact' })
      .in('event_type', COMPLIANCE_EVENT_TYPES)
      .order('event_timestamp', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    res.json({
      timestamp: new Date().toISOString(),
      total_count: count ?? 0,
      events: (data ?? []).map((row: any) => ({
        event_type: row.event_type,
        timestamp: row.event_timestamp,
        actor: { type: 'user', id: row.user_id ?? null },
        device_id: row.device_id ?? null,
        success: row.success,
        ip_address: row.ip_address ?? null,
        metadata: row.additional_metadata ?? null,
      })),
    });
  } catch (error: any) {
    logger.error('[Compliance Metrics] Error en /audit-trail', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================
// POST /api/compliance/force-cleanup
// No existen funciones de purga en la base — 501 honesto.
// ============================================

router.post('/force-cleanup', (_req: Request, res: Response) => {
  res.status(501).json({
    success: false,
    error: 'retention_jobs_not_implemented',
    note: 'No hay jobs de purga/retención implementados. Las funciones purge_*/archive_* referenciadas por la versión anterior no existen en la base de datos.',
  });
});

// ============================================
// GET /api/compliance/levels?org=
// Niveles de compliance para SecurityCompliancePanel /
// DownloadSecurityReport / SecurityDashboard.
// Deriva el nivel de la evidencia real en audit_log — sin scores inventados.
// ============================================

router.get('/levels', async (req: Request, res: Response) => {
  const org = (req.query.org as string) || (req.query.organization_id as string) || null;
  try {
    const { count } = await supabaseAdmin
      .from('audit_log')
      .select('*', { count: 'exact', head: true });
    const auditEvents = count ?? 0;

    const level = auditEvents > 0 ? 'standard' : 'basic';
    res.json({
      organization_id: org,
      current_level: level,
      levels: [
        { id: 'basic', label: 'Básico', audit_trail_active: auditEvents > 0 },
        { id: 'standard', label: 'Estándar', audit_trail_active: auditEvents > 0 },
        {
          id: 'advanced',
          label: 'Avanzado',
          audit_trail_active: false,
          note: 'requires DPA + retention automation (not implemented)',
        },
      ],
      evidence: { audit_events_total: auditEvents },
      generated_at: new Date().toISOString(),
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// POST /api/compliance/download-report
// Reporte de compliance en JSON. format=pdf NO soportado — honesto.
// ============================================

router.post('/download-report', async (req: Request, res: Response) => {
  try {
    const { organization_id, format } = req.body || {};

    const { data, error, count } = await supabaseAdmin
      .from('audit_log')
      .select('*', { count: 'exact' })
      .order('event_timestamp', { ascending: false })
      .limit(500);

    if (error) throw error;

    res.json({
      success: true,
      organization_id: organization_id || null,
      requested_format: format || 'json',
      format_supported: format !== 'pdf',
      note: format === 'pdf' ? 'PDF export not implemented; returning JSON report' : undefined,
      report: {
        generated_at: new Date().toISOString(),
        assessment: 'structural_inventory_only',
        total_events: count ?? 0,
        events: data ?? [],
      },
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// POST /api/compliance/wizard/submit
// Sin persistencia de configuración de compliance — 501 honesto.
// ============================================

router.post('/wizard/submit', (_req: Request, res: Response) => {
  res.status(501).json({
    success: false,
    error: 'compliance_wizard_not_implemented',
    note: 'Compliance configuration persistence is not implemented yet',
  });
});

export default router;
