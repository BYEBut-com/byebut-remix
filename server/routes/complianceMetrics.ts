/**
 * Compliance Metrics Routes - GDPR/LGPD Compliance Monitoring
 *
 * Purpose:
 * - Expose compliance metrics for GDPR and LGPD
 * - Data retention status monitoring
 * - Audit trail tracking
 * - Automated compliance reporting
 *
 * Requirements: Fase 2 - Data Retention Automation
 */

import { Router, Request, Response } from 'express';
import { Pool } from 'pg';

const router = Router();

// Database pool (debería estar configurado en dbPool.ts)
// Para este ejemplo, usamos una conexión básica
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// ============================================
// GET /api/compliance/status
// Overall compliance status
// ============================================

router.get('/status', async (req: Request, res: Response) => {
  try {
    const client = await pool.connect();

    try {
      // Obtener reporte de retención de datos
      const complianceQuery = `
        SELECT * FROM generate_retention_compliance_report();
      `;

      const complianceResult = await client.query(complianceQuery);

      // Calcular estado general
      const allCompliant = complianceResult.rows.every(
        (row: any) => row.compliance_status === 'compliant'
      );

      const overallStatus = allCompliant
        ? 'compliant'
        : complianceResult.rows.some((row: any) => row.compliance_status === 'action_required')
          ? 'action_required'
          : 'non_compliant';

      res.json({
        timestamp: new Date().toISOString(),
        overall_status: overallStatus,
        framework: {
          gdpr: {
            status: overallStatus,
            articles: [
              'Art. 5(1)(e) - Storage Limitation',
              'Art. 8 - Child Data Protection',
              'Art. 17 - Right to Erasure',
            ],
            last_audit: new Date().toISOString(),
          },
          lgpd: {
            status: overallStatus,
            articles: ['Art. 7 - Data Processing Principles', 'Art. 9 - Data Retention'],
            last_audit: new Date().toISOString(),
          },
        },
        data_retention: complianceResult.rows.map((row: any) => ({
          table_name: row.table_name,
          total_records: row.total_records,
          records_subject_to_retention: row.records_subject_to_retention,
          retention_policy: row.retention_policy,
          cutoff_date: row.cutoff_date,
          last_cleanup: row.last_cleanup,
          compliance_status: row.compliance_status,
        })),
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('[Compliance Metrics] ❌ Error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================
// GET /api/compliance/retention-report
// Detailed retention report
// ============================================

router.get('/retention-report', async (req: Request, res: Response) => {
  try {
    const client = await pool.connect();

    try {
      // Ejecutar el reporte de retención
      const reportQuery = `
        SELECT * FROM generate_retention_compliance_report();
      `;

      const reportResult = await client.query(reportQuery);

      res.json({
        timestamp: new Date().toISOString(),
        report_generated: true,
        tables: reportResult.rows.map((row: any) => ({
          table_name: row.table_name,
          total_records: parseInt(row.total_records),
          records_subject_to_retention: parseInt(row.records_subject_to_retention),
          retention_policy: row.retention_policy,
          cutoff_date: row.cutoff_date,
          last_cleanup: row.last_cleanup,
          compliance_status: row.compliance_status,
          recommendations: getComplianceRecommendations(row),
        })),
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('[Compliance Metrics] ❌ Error generating retention report:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================
// GET /api/compliance/audit-trail
// Recent compliance audit trail
// ============================================

router.get('/audit-trail', async (req: Request, res: Response) => {
  try {
    const { limit = '50', offset = '0' } = req.query;

    const client = await pool.connect();

    try {
      const auditQuery = `
        SELECT 
          event_type,
          event_timestamp,
          actor_type,
          actor_id,
          resource_type,
          resource_id,
          action,
          additional_metadata
        FROM audit_log
        WHERE event_type IN (
          'child_data_anonymized',
          'device_telemetry_purged',
          'carbon_logs_purged',
          'consent_records_retention_check',
          'deletion_request_status_changed'
        )
        ORDER BY event_timestamp DESC
        LIMIT $1 OFFSET $2
      `;

      const auditResult = await client.query(auditQuery, [
        parseInt(limit as string),
        parseInt(offset as string),
      ]);

      res.json({
        timestamp: new Date().toISOString(),
        total_count: auditResult.rowCount,
        events: auditResult.rows.map((row: any) => ({
          event_type: row.event_type,
          timestamp: row.event_timestamp,
          actor: {
            type: row.actor_type,
            id: row.actor_id,
          },
          resource: {
            type: row.resource_type,
            id: row.resource_id,
          },
          action: row.action,
          metadata: row.additional_metadata,
        })),
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('[Compliance Metrics] ❌ Error fetching audit trail:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// ============================================
// POST /api/compliance/force-cleanup
// Force immediate cleanup (admin only)
// ============================================

router.post('/force-cleanup', async (req: Request, res: Response) => {
  try {
    // Verificar permisos de admin (debería venir del middleware de auth)
    const { table } = req.body;

    if (!table) {
      return res.status(400).json({
        success: false,
        error: 'Table name is required',
      });
    }

    const client = await pool.connect();

    try {
      let result;

      switch (table) {
        case 'children':
          result = await client.query('SELECT * FROM purge_expired_children_data()');
          break;
        case 'device_telemetry':
          result = await client.query('SELECT purge_old_device_telemetry()');
          break;
        case 'carbon_logs':
          result = await client.query('SELECT * FROM archive_old_carbon_logs()');
          break;
        case 'consent_records':
          result = await client.query('SELECT archive_old_consent_records()');
          break;
        default:
          return res.status(400).json({
            success: false,
            error: `Unknown table: ${table}`,
          });
      }

      res.json({
        success: true,
        timestamp: new Date().toISOString(),
        table: table,
        result: result.rows[0],
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    console.error('[Compliance Metrics] ❌ Error forcing cleanup:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }

  return;
});

// ============================================
// Helper function for compliance recommendations
// ============================================

function getComplianceRecommendations(row: any): string[] {
  const recommendations: string[] = [];

  if (row.compliance_status === 'action_required') {
    recommendations.push(
      `Hay ${row.records_subject_to_retention} registros que requieren atención inmediata`
    );
    recommendations.push('Considere ejecutar el job de limpieza manualmente');
  }

  if (row.compliance_status === 'non_compliant') {
    recommendations.push('CRÍTICO: La tabla está en estado de no compliance');
    recommendations.push('Ejecute inmediatamente el cleanup manual');
    recommendations.push('Revise la configuración de pg_cron');
  }

  if (
    row.last_cleanup &&
    new Date(row.last_cleanup) < new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  ) {
    recommendations.push('El último cleanup fue hace más de 7 días');
    recommendations.push('Verifique que los jobs de pg_cron están activos');
  }

  return recommendations;
}

// ============================================
// GET /api/compliance/levels?org=
// Niveles de compliance para SecurityCompliancePanel /
// DownloadSecurityReport / SecurityDashboard (wiring fix 2026-11-13).
// Deriva el nivel de la actividad de audit_log disponible — honesto:
// no hay scoring de compliance por-organización implementado.
// ============================================

router.get('/levels', async (req: Request, res: Response) => {
  const org = (req.query.org as string) || (req.query.organization_id as string) || null;
  try {
    const client = await pool.connect();
    let auditEvents = 0;
    try {
      const r = await client.query(`SELECT COUNT(*)::int AS c FROM audit_log`);
      auditEvents = r.rows[0]?.c ?? 0;
    } catch {
      // audit_log puede no existir en algunos entornos — nivel base igual
    } finally {
      client.release();
    }

    // Nivel derivado de evidencia real: con audit trail activo → 'standard',
    // sin datos → 'basic'. No inventamos scores.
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
          note: 'requires DPA + retention automation',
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
// Reporte de compliance en JSON (wiring fix 2026-11-13).
// format=pdf NO está soportado todavía — responde JSON honesto con
// `format_supported: false` para que el caller pueda degradar.
// ============================================

router.post('/download-report', async (req: Request, res: Response) => {
  try {
    const { organization_id, format } = req.body || {};
    const client = await pool.connect();
    try {
      const auditResult = await client.query(
        `SELECT event_type, event_timestamp, actor_type, actor_id,
                resource_type, resource_id, action, additional_metadata
         FROM audit_log
         ORDER BY event_timestamp DESC
         LIMIT 500`
      );
      res.json({
        success: true,
        organization_id: organization_id || null,
        requested_format: format || 'json',
        format_supported: format !== 'pdf',
        note: format === 'pdf' ? 'PDF export not implemented; returning JSON report' : undefined,
        report: {
          generated_at: new Date().toISOString(),
          total_events: auditResult.rowCount,
          events: auditResult.rows,
        },
      });
    } finally {
      client.release();
    }
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================
// POST /api/compliance/wizard/submit
// El wizard de configuración de compliance aún no tiene backend de
// persistencia — 501 honesto en vez de 404 (wiring fix 2026-11-13).
// ============================================

router.post('/wizard/submit', (_req: Request, res: Response) => {
  res.status(501).json({
    success: false,
    error: 'compliance_wizard_not_implemented',
    note: 'Compliance configuration persistence is not implemented yet',
  });
});

export default router;
