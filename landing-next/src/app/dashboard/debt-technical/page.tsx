'use client';

import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface AutonomousDebtReport {
  modules_without_tests: string[];
  endpoints_without_auth: string[];
  orphaned_todos: string[];
  cleanup_time_hours: number;
  recommended_tasks: string[];
  timestamp?: string;
}

export default function TechnicalDebtDashboard() {
  const [report, setReport] = useState<AutonomousDebtReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/v1/autonomous/debt', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!cancelled) setReport(json as AutonomousDebtReport);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Error desconocido');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-32 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="p-8">
        <div className="text-red-600">
          No se pudo obtener el reporte de deuda técnica{error ? `: ${error}` : ''}
        </div>
      </div>
    );
  }

  const totalItems =
    report.modules_without_tests.length +
    report.endpoints_without_auth.length +
    report.orphaned_todos.length;

  return (
    <div className="p-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-100">Technical Debt Dashboard</h1>
        <p className="text-slate-400 mt-2">
          DIANA - Debt Intelligence &amp; Remediation Analysis · reporte del agente autónomo
        </p>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#151B2E] p-6 rounded-lg shadow border-l-4 border-blue-500">
          <div className="text-sm text-slate-400">Items de deuda</div>
          <div className="text-3xl font-bold text-slate-100">{totalItems}</div>
        </div>

        <div className="bg-[#151B2E] p-6 rounded-lg shadow border-l-4 border-red-500">
          <div className="text-sm text-slate-400">Endpoints sin auth</div>
          <div className="text-3xl font-bold text-red-600">
            {report.endpoints_without_auth.length}
          </div>
        </div>

        <div className="bg-[#151B2E] p-6 rounded-lg shadow border-l-4 border-purple-500">
          <div className="text-sm text-slate-400">Horas estimadas</div>
          <div className="text-3xl font-bold text-purple-600">
            {report.cleanup_time_hours.toFixed(1)}
          </div>
        </div>

        <div className="bg-[#151B2E] p-6 rounded-lg shadow border-l-4 border-green-500">
          <div className="text-sm text-slate-400">Tareas recomendadas</div>
          <div className="text-3xl font-bold text-green-600">
            {report.recommended_tasks.length}
          </div>
        </div>
      </div>

      {/* Detail lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#151B2E] rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-slate-100 mb-3">
            Módulos sin tests ({report.modules_without_tests.length})
          </h2>
          {report.modules_without_tests.length === 0 ? (
            <p className="text-sm text-slate-400">Sin módulos reportados.</p>
          ) : (
            <ul className="space-y-1 text-sm text-slate-300">
              {report.modules_without_tests.map((m, i) => (
                <li key={i} className="font-mono text-xs break-all">
                  {m}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-[#151B2E] rounded-lg shadow p-6">
          <h2 className="text-lg font-semibold text-slate-100 mb-3">
            TODOs huérfanos ({report.orphaned_todos.length})
          </h2>
          {report.orphaned_todos.length === 0 ? (
            <p className="text-sm text-slate-400">Sin TODOs reportados.</p>
          ) : (
            <ul className="space-y-1 text-sm text-slate-300">
              {report.orphaned_todos.map((t, i) => (
                <li key={i} className="font-mono text-xs break-all">
                  {t}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="bg-[#151B2E] rounded-lg shadow p-6">
        <h2 className="text-lg font-semibold text-slate-100 mb-3">
          Endpoints sin autenticación ({report.endpoints_without_auth.length})
        </h2>
        {report.endpoints_without_auth.length === 0 ? (
          <p className="text-sm text-slate-400">Sin endpoints reportados.</p>
        ) : (
          <ul className="space-y-1 text-sm text-slate-300">
            {report.endpoints_without_auth.map((e, i) => (
              <li key={i} className="font-mono text-xs break-all">
                {e}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Recommendations */}
      {report.recommended_tasks.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-blue-900 mb-2 flex items-center gap-2">
            <Sparkles className="w-5 h-5" /> Recomendaciones del agente
          </h3>
          <ul className="list-disc list-inside space-y-2 text-blue-800">
            {report.recommended_tasks.map((task, i) => (
              <li key={i}>{task}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
