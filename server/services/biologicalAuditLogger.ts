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

// ✅ FIX 4: Consistent audit enablement check across Node.js and Rust
// Default: OFF (requires explicit opt-in)
// Matches Rust behavior: env::var("ENABLE_AUDIT").unwrap_or_default() != "false"
export function isAuditEnabled(): boolean {
  const enabled = process.env.ENABLE_AUDIT;
  // Explicitly disabled takes precedence
  if (enabled === 'false') return false;
  // All other values (including unset) default to disabled for security
  return enabled === 'true';
}

// Non-blocking audit log (fire and forget)
export function logBiologicalAction(entry: AuditEntry): void {
  if (!isAuditEnabled()) return;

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
