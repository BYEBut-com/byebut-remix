'use client';
import { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface AuditEntry {
  id: string;
  timestamp: string;
  action: string;
  component: string;
  status: string;
  details_json?: Record<string, unknown>;
}

interface AuditLogTabProps {
  className?: string;
}

export function AuditLogTab({ className = '' }: AuditLogTabProps) {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const auditEnabled = process.env.NEXT_PUBLIC_ENABLE_AUDIT === 'true';

  const fetchLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/biological/audit-logs?limit=50');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setLogs(data.logs ?? data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!auditEnabled) return;
    fetchLogs();
  }, [auditEnabled]);

  if (!auditEnabled) {
    return (
      <div className={`p-4 text-gray-400 text-sm border border-gray-700 rounded-lg ${className}`}>
        <div className="flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Audit logging disabled</p>
            <p className="text-xs mt-1">Set NEXT_PUBLIC_ENABLE_AUDIT=true to enable audit logs</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col h-full ${className}`}>
      <div className="flex items-center justify-between mb-4 px-4 pt-4">
        <h3 className="text-sm font-semibold text-gray-300">Audit Log</h3>
        <button
          onClick={fetchLogs}
          disabled={loading}
          aria-label="Refresh audit logs"
          className="p-1.5 rounded hover:bg-slate-700 disabled:opacity-50 transition"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {loading && (
        <div className="text-gray-400 text-sm p-4">
          <div className="flex items-center gap-2">
            <div className="animate-spin rounded-full h-4 w-4 border-2 border-emerald-500 border-t-transparent" />
            Loading audit logs...
          </div>
        </div>
      )}

      {error && (
        <div
          className="text-red-400 text-sm p-4 bg-red-950/30 border border-red-800/60 rounded-lg mx-4"
          role="alert"
        >
          Error: {error}
        </div>
      )}

      {!loading && !error && (
        <div className="overflow-auto flex-1 px-4 pb-4">
          {logs.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">No audit logs found</div>
          ) : (
            <table className="w-full text-xs text-gray-300">
              <thead className="sticky top-0 bg-slate-900 z-10">
                <tr className="text-gray-500 border-b border-gray-700">
                  <th className="text-left py-2 pr-2">Time</th>
                  <th className="text-left py-2 px-2">Action</th>
                  <th className="text-left py-2 px-2">Component</th>
                  <th className="text-left py-2 pl-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-b border-gray-800 hover:bg-slate-800/50 transition"
                  >
                    <td className="py-2 pr-2 text-gray-400">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="py-2 px-2 font-mono text-gray-300">{log.action}</td>
                    <td className="py-2 px-2 text-gray-400">{log.component}</td>
                    <td
                      className={`py-2 pl-2 font-medium ${
                        log.status === 'success'
                          ? 'text-emerald-400'
                          : log.status === 'failure'
                            ? 'text-red-400'
                            : log.status === 'pending'
                              ? 'text-yellow-400'
                              : 'text-gray-400'
                      }`}
                    >
                      {log.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
