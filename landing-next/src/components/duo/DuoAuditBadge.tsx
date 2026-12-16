'use client';

import React, { useState } from 'react';

export interface DuoCertificate {
  certificate_version: string;
  task_id: string;
  pair: string;
  proposer: string | null;
  verifiers: string[];
  rounds_run: number;
  converged: boolean;
  final_verdict: string;
  warnings: string[];
  objections: string[];
  issued_at: string;
}

interface DuoAuditBadgeProps {
  taskId: string;
  taskType?: string;
  label?: string;
}

export function DuoAuditBadge({
  taskId,
  taskType = 'duo_analysis',
  label = 'Auditar con Dúo',
}: DuoAuditBadgeProps) {
  const [loading, setLoading] = useState(false);
  const [cert, setCert] = useState<DuoCertificate | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runAuditOnDemand() {
    const runRes = await fetch('/api/v1/autonomous-rust/duo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task_type: taskType,
        parameters: {
          task_id: taskId,
          goal: `Auditoría verificable para ${taskId}`,
        },
      }),
    });
    const runData = await runRes.json();
    if (!runRes.ok || runData.success === false) {
      throw new Error(runData.error || `Error ejecutando Dúo (${runRes.status})`);
    }
    const result = runData.result ?? runData;
    const rounds = Array.isArray(result.rounds) ? result.rounds : [];
    setCert({
      certificate_version: '1.0',
      task_id: result.task_id ?? taskId,
      pair: result.pair ?? taskType,
      proposer: result.proposer ?? null,
      verifiers: Array.isArray(result.verifiers) ? result.verifiers : [],
      rounds_run: result.rounds_run ?? rounds.length,
      converged: Boolean(result.converged),
      final_verdict: result.final_verdict ?? 'unknown',
      warnings: Array.isArray(result.warnings) ? result.warnings : [],
      objections: Array.isArray(result.objections) ? result.objections : [],
      issued_at: new Date().toISOString(),
    });
  }

  async function fetchCertificate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/autonomous-rust/duo/certificate/${encodeURIComponent(taskId)}`
      );
      if (res.status === 404) {
        await runAuditOnDemand();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Error ${res.status}`);
      }
      setCert(data.certificate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo obtener el certificado');
    } finally {
      setLoading(false);
    }
  }

  function downloadJson() {
    if (!cert) return;
    const blob = new Blob([JSON.stringify(cert, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `duo-certificate-${cert.task_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="inline-flex flex-col gap-2 rounded-lg border border-slate-700/60 bg-slate-900/70 p-3 text-sm text-slate-200">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={fetchCertificate}
          disabled={loading}
          className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          {loading ? 'Verificando…' : label}
        </button>

        {cert && (
          <button
            type="button"
            onClick={downloadJson}
            className="rounded-md border border-slate-600 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
          >
            Descargar JSON
          </button>
        )}
      </div>

      {error && <p className="text-xs text-rose-400">{error}</p>}

      {cert && (
        <div className="space-y-1 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                cert.converged ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="font-semibold">
              {cert.converged ? 'Verificado' : cert.final_verdict}
            </span>
            <span className="text-slate-400">
              ({cert.pair} · {cert.rounds_run} ronda{cert.rounds_run === 1 ? '' : 's'})
            </span>
          </div>
          {cert.verifiers.length > 0 && (
            <p className="text-slate-400">Verifiers: {cert.verifiers.join(', ')}</p>
          )}
        </div>
      )}
    </div>
  );
}
