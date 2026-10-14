import { Pool } from 'pg';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export interface AuditEntry {
  userId?: string;
  action: string;
  component: 'mitochondrial' | 'octopus' | 'shark' | 'immune' | 'system';
  details: Record<string, unknown>;
  status: 'success' | 'failure' | 'pending';
  ipAddress?: string;
}

// Non-blocking audit log (fire and forget)
export function logBiologicalAction(entry: AuditEntry): void {
  if (process.env.ENABLE_AUDIT !== 'true') return;

  // Fire and forget — no await
  pool
    .query(
      `INSERT INTO biological_audit_log 
     (user_id, action, component, details_json, status, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6::inet)`,
      [
        entry.userId ?? null,
        entry.action,
        entry.component,
        JSON.stringify(entry.details),
        entry.status,
        entry.ipAddress ?? null,
      ]
    )
    .catch((err) => {
      // Solo log, no throw — audit no debe bloquear flujo principal
      console.error('biological_audit_log_failed', { error: err.message, action: entry.action });
    });
}
