import { Pool } from 'pg';
import { isAuditEnabled } from './biologicalAuditLogger';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export interface AlertPayload {
  alertType: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  message: string;
  systemType?: string;
  metricsSnapshot?: Record<string, unknown>;
  userId?: string;
}

export const THRESHOLDS = {
  CRITICAL_EFFICIENCY: 0.7,
  CRITICAL_ERROR_RATE: 0.05,
  WARNING_HOMEOSTASIS: 0.8,
} as const;

// Non-blocking alert emission
export function emitBiologicalAlert(payload: AlertPayload): void {
  // ✅ FIX 4: Use consistent audit enablement check
  if (!isAuditEnabled()) return;

  // Persist async
  pool
    .query(
      `INSERT INTO biological_alerts 
     (alert_type, severity, message, system_type, metrics_snapshot, user_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        payload.alertType,
        payload.severity,
        payload.message,
        payload.systemType ?? null,
        JSON.stringify(payload.metricsSnapshot ?? {}),
        payload.userId ?? null,
      ]
    )
    .catch((err) => {
      console.error('biological_alert_persist_failed', { error: err.message });
    });
}

export function evaluateMetricsForAlerts(
  metrics: Record<string, number>,
  systemType: string,
  userId?: string
): AlertPayload[] {
  const alerts: AlertPayload[] = [];

  if (metrics.efficiency !== undefined && metrics.efficiency < THRESHOLDS.CRITICAL_EFFICIENCY) {
    alerts.push({
      alertType: 'EFFICIENCY_CRITICAL',
      severity: 'CRITICAL',
      message: `${systemType} efficiency degraded to ${(metrics.efficiency * 100).toFixed(1)}%`,
      systemType,
      metricsSnapshot: metrics,
      userId,
    });
  }

  if (metrics.errorRate !== undefined && metrics.errorRate > THRESHOLDS.CRITICAL_ERROR_RATE) {
    alerts.push({
      alertType: 'ERROR_RATE_CRITICAL',
      severity: 'CRITICAL',
      message: `${systemType} error rate at ${(metrics.errorRate * 100).toFixed(1)}%`,
      systemType,
      metricsSnapshot: metrics,
      userId,
    });
  }

  if (metrics.homeostasis !== undefined && metrics.homeostasis < THRESHOLDS.WARNING_HOMEOSTASIS) {
    alerts.push({
      alertType: 'HOMEOSTASIS_WARNING',
      severity: 'WARNING',
      message: `${systemType} homeostasis at ${(metrics.homeostasis * 100).toFixed(1)}%`,
      systemType,
      metricsSnapshot: metrics,
      userId,
    });
  }

  return alerts;
}
