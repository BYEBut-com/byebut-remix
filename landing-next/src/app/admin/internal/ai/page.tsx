'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Bot,
  Cpu,
  Layers,
  Send,
  RefreshCw,
  CheckCircle2,
  Clock,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import {
  StatusIndicator,
  type ServiceStatus,
} from '@/components/dashboard/widgets/StatusIndicator';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';
import { authenticatedFetch } from '@/lib/api';

interface HealthStatus {
  anticipation: boolean;
  investigation: boolean;
  executor: boolean;
  timestamp: string;
}

interface ExecutionStatus {
  status: 'in_progress' | 'completed' | 'failed';
  steps_completed: number;
  current_step: string;
  progress_percent: number;
  errors?: string[];
}

const PIPELINE_STEPS = ['UNDERSTAND', 'PLAN', 'EXECUTE', 'VERIFY', 'DIAGNOSE', 'ITERATE', 'REPORT'];

export default function AIOrchestratorDashboard() {
  const [prompt, setPrompt] = useState(
    'Analizar telemetría de dispositivos y predecir ahorro mensual'
  );
  const [isExecuting, setIsExecuting] = useState(false);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthStatus, setHealthStatus] = useState<ServiceStatus>('connecting');
  const [execution, setExecution] = useState<ExecutionStatus | null>(null);
  const [responseLog, setResponseLog] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadHealth = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/autonomous/health');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: HealthStatus = await res.json();
      setHealth(data);
      setHealthStatus(data.anticipation && data.investigation ? 'online' : 'degraded');
    } catch {
      setHealth(null);
      setHealthStatus('offline');
    }
  }, []);

  useEffect(() => {
    void loadHealth();
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [loadHealth]);

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const handleRun = async () => {
    if (!prompt.trim()) return;
    setIsExecuting(true);
    setResponseLog(null);
    setExecution(null);
    stopPolling();

    try {
      const res = await authenticatedFetch('/api/v1/autonomous/execute-7-step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: prompt.trim(),
          template: 'generic',
          acceptance_criteria: [prompt.trim()],
        }),
      });

      if (!res.ok) {
        const detail = await res.json().catch(() => ({}));
        throw new Error((detail as any)?.message || (detail as any)?.error || `HTTP ${res.status}`);
      }

      const started = await res.json();
      const executionId: string | undefined = started.execution_id;
      if (!executionId) throw new Error('El backend no devolvió execution_id');

      setResponseLog(`Workflow despachado (execution_id: ${executionId})`);

      // Polling del estado real cada 2s hasta completar/fallar
      pollRef.current = setInterval(async () => {
        try {
          const statusRes = await authenticatedFetch(`/api/v1/autonomous/execution/${executionId}`);
          if (!statusRes.ok) return;
          const status: ExecutionStatus = await statusRes.json();
          setExecution(status);
          if (status.status === 'completed' || status.status === 'failed') {
            stopPolling();
            setIsExecuting(false);
            setResponseLog(
              status.status === 'completed'
                ? `Workflow completado: ${status.steps_completed}/7 pasos (${status.progress_percent}%)`
                : `Workflow falló: ${(status.errors ?? []).join('; ') || 'error desconocido'}`
            );
          }
        } catch {
          // transient poll error — keep polling
        }
      }, 2000);
    } catch (err) {
      setResponseLog(`Error al despachar: ${err instanceof Error ? err.message : 'desconocido'}`);
      setIsExecuting(false);
    }
  };

  const moduleValue = (ok: boolean | undefined) => (ok === undefined ? '…' : ok ? 'OK' : 'Caído');

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Sovereign AI Orchestrator
            </h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              7-Step Autonomous Workflow
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Orquestación autónoma en Rust: DIANA, SPARK, NEXUS, CHRONOS, GUARDIAN
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusIndicator name="Autonomous Sidecar" port={8084} status={healthStatus} />
          <button
            onClick={() => void loadHealth()}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Recargar estado"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── Health Metrics (reales, de /autonomous/health) ────── */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <MetricCard
          title="Anticipation Engine"
          value={moduleValue(health?.anticipation)}
          icon={Clock}
          status={health?.anticipation ? 'healthy' : 'warning'}
          subtitle="Predicción de riesgos previa"
        />
        <MetricCard
          title="Investigation Engine"
          value={moduleValue(health?.investigation)}
          icon={Cpu}
          status={health?.investigation ? 'healthy' : 'warning'}
          subtitle="Inspección de código"
        />
        <MetricCard
          title="Executor"
          value={moduleValue(health?.executor)}
          icon={Layers}
          status={health?.executor ? 'healthy' : 'warning'}
          subtitle="Ejecución de workflows"
        />
        <MetricCard
          title="Último health check"
          value={health?.timestamp ? new Date(health.timestamp).toLocaleTimeString() : '—'}
          icon={ShieldCheck}
          status={healthStatus === 'online' ? 'healthy' : 'warning'}
          subtitle="Sidecar :8084"
        />
      </div>

      {/* ── Execution Canvas ──────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-4`}>
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <Bot className="w-4 h-4 text-cyan-400" />
            Goal para el Orquestador
          </div>

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            className="w-full p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-white text-xs focus:ring-2 focus:ring-cyan-500 outline-none resize-none"
            placeholder="Goal del workflow autónomo..."
          />

          <button
            onClick={handleRun}
            disabled={isExecuting || healthStatus === 'offline'}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-900/20 transition-all disabled:opacity-50"
          >
            {isExecuting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Ejecutando en Rust...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Despachar Workflow
              </>
            )}
          </button>
          {healthStatus === 'offline' && (
            <p className="text-[11px] text-amber-400 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Sidecar autónomo no responde — no se puede
              despachar.
            </p>
          )}
        </div>

        <div
          className={`lg:col-span-2 p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-4`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Pipeline de Ejecución en 7 Pasos</h2>
            <span className="text-xs text-slate-400 font-mono">
              {execution
                ? `${execution.steps_completed}/7 · ${execution.progress_percent}%`
                : 'Sin ejecución activa'}
            </span>
          </div>

          <div className="space-y-2">
            {PIPELINE_STEPS.map((name, i) => {
              const done = (execution?.steps_completed ?? 0) > i;
              const active =
                execution?.status === 'in_progress' &&
                !done &&
                i === Math.min(execution.steps_completed, PIPELINE_STEPS.length - 1);
              return (
                <div
                  key={name}
                  className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : active ? (
                      <RefreshCw className="w-4 h-4 text-cyan-400 animate-spin" />
                    ) : (
                      <Clock className="w-4 h-4 text-slate-600" />
                    )}
                    <span
                      className={`font-medium ${done ? 'text-slate-200' : active ? 'text-cyan-300' : 'text-slate-500'}`}
                    >
                      {i + 1}. {name}
                      {active && execution?.current_step ? ` — ${execution.current_step}` : ''}
                    </span>
                  </div>
                  <span className="text-slate-500 font-mono">
                    {done ? 'done' : active ? 'running' : 'pending'}
                  </span>
                </div>
              );
            })}
          </div>

          {execution?.errors && execution.errors.length > 0 && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {execution.errors.join('; ')}
            </div>
          )}

          {responseLog && (
            <div
              className={`p-3.5 rounded-xl text-xs border ${
                responseLog.startsWith('Error') || responseLog.startsWith('Workflow falló')
                  ? 'bg-red-500/10 border-red-500/30 text-red-300'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
            >
              {responseLog}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
