'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface AgentRun {
  task_id: string;
  status: string;
  agent_name?: string | null;
  created_at?: string;
  completed_at?: string | null;
  response?: {
    success?: boolean;
    error?: string | null;
    result?: unknown;
    execution_time_ms?: number;
  } | null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function previewResult(run: AgentRun): string {
  const response = run.response;
  if (response?.error) return response.error;
  const result = asRecord(response?.result);
  const summary = result?.summary ?? result?.message ?? result?.output;
  if (typeof summary === 'string') return summary;
  if (response?.result === undefined || response.result === null) {
    return run.status === 'running'
      ? 'El agente está trabajando.'
      : 'La tarea no devolvió un resumen.';
  }

  try {
    const serialized = JSON.stringify(response.result);
    return serialized.length > 280 ? `${serialized.slice(0, 277)}…` : serialized;
  } catch {
    return 'El resultado no se puede mostrar.';
  }
}

function formatDate(value?: string | null): string {
  if (!value) return 'Hora no disponible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Hora no disponible';
  return new Intl.DateTimeFormat('es-UY', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

function formatDuration(milliseconds: number | null): string {
  if (milliseconds === null) return 'Sin dato';
  if (milliseconds >= 60_000) return `${(milliseconds / 60_000).toFixed(1)} min`;
  if (milliseconds >= 1_000) return `${(milliseconds / 1_000).toFixed(1)} s`;
  return `${Math.round(milliseconds)} ms`;
}

function formatPercent(value: unknown): string {
  const number = asNumber(value);
  return number === null ? 'Sin dato' : `${(number * 100).toFixed(1)}%`;
}

function sourceLabel(value: unknown): string {
  switch (value) {
    case 'agent_metrics':
      return 'métricas de ejecuciones';
    case 'prior_uninformed':
      return 'valor inicial, sin muestras';
    case 'battery_prior':
      return 'historial de la batería';
    case 'agent_instinct':
      return 'comparación de candidatos';
    case 'live':
      return 'métricas en vivo';
    case 'unreachable':
      return 'consulta no disponible';
    case 'unknown':
      return 'origen no informado';
    default:
      return typeof value === 'string' ? value : 'origen no informado';
  }
}

function riskLabel(value: unknown): string {
  switch (typeof value === 'string' ? value.toLowerCase() : value) {
    case 'low':
      return 'Bajo';
    case 'medium':
      return 'Medio';
    case 'high':
      return 'Alto';
    case 'critical':
      return 'Crítico';
    default:
      return typeof value === 'string' ? value : 'Sin dato';
  }
}

const timingLabels: Record<string, string> = {
  routing: 'Enrutamiento',
  agent_instinct: 'Selección predictiva',
  cache_check: 'Consulta de caché',
  agent_perf_predict: 'Predicción de rendimiento',
  step_timing_predict: 'Predicción de duración',
  predictor: 'Predicción de riesgo',
  nervio_intent: 'Nervio',
  agent_execute: 'Ejecución del agente',
  post_hooks: 'Acciones posteriores',
  cache_write: 'Guardado de caché',
  bridge_feedback: 'Retroalimentación en la respuesta',
  unattributed: 'Tiempo no atribuido',
};

function AgentRunDetails({ run }: { run: AgentRun }) {
  const result = asRecord(run.response?.result);
  if (!result) return null;

  const performance = asRecord(result.agent_performance_prediction);
  const timing = asRecord(result.timing_prediction);
  const risk = asRecord(result.prediction_metadata);
  const instinct = asRecord(result.agent_instinct);
  const stages = asRecord(result.stage_timings_ms);
  const candidates = Array.isArray(instinct?.candidates)
    ? instinct.candidates
        .map(asRecord)
        .filter((item): item is Record<string, unknown> => item !== null)
    : [];
  const timingEntries = stages
    ? Object.entries(stages).filter(
        (entry): entry is [string, number] => asNumber(entry[1]) !== null
      )
    : [];
  const selectionMode = result.agent_selection_mode;

  if (!performance && !timing && !risk && !instinct && !stages) return null;

  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      {performance ? (
        <div className="rounded-xl border border-fuchsia-400/25 bg-fuchsia-400/5 p-4">
          <h3 className="text-sm font-semibold text-fuchsia-100">
            Predicción de rendimiento del agente
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <Metric label="Puntaje técnico" value={formatPercent(performance.score)} />
            <Metric label="Confianza" value={formatPercent(performance.confidence)} />
            <Metric
              label="Muestras"
              value={asNumber(performance.samples)?.toLocaleString('es-UY') ?? 'Sin dato'}
            />
            <Metric label="Origen" value={sourceLabel(performance.source)} />
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            El puntaje sirve para comparar agentes; no es una probabilidad.
          </p>
        </div>
      ) : null}

      {timing ? (
        <div className="rounded-xl border border-cyan-400/25 bg-cyan-400/5 p-4">
          <h3 className="text-sm font-semibold text-cyan-100">Predicción de duración</h3>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <Metric label="Estimado" value={formatDuration(asNumber(timing.predicted_ms))} />
            <Metric
              label="Real"
              value={formatDuration(
                asNumber(timing.actual_ms) ?? asNumber(run.response?.execution_time_ms)
              )}
            />
            <Metric
              label="Diferencia absoluta"
              value={formatDuration(asNumber(timing.absolute_error_ms))}
            />
            <Metric label="Confianza" value={formatPercent(timing.confidence)} />
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-violet-400/25 bg-violet-400/5 p-4">
        <h3 className="text-sm font-semibold text-violet-100">Cómo se eligió el agente</h3>
        {instinct ? (
          <>
            <p className="mt-2 text-xs text-slate-300">
              Regla inicial: <strong>{String(instinct.winner ?? 'Sin dato')}</strong> · Ejecutó:{' '}
              <strong>{String(instinct.chosen ?? run.agent_name ?? 'Sin dato')}</strong>
              {instinct.overridden === true
                ? ' · La predicción cambió la elección'
                : ' · Se mantuvo la elección inicial'}
            </p>
            {candidates.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {candidates.map((candidate, index) => (
                  <span
                    key={`${String(candidate.agent)}-${index}`}
                    className="rounded-full border border-white/10 bg-slate-950/50 px-2 py-1 text-[11px] text-slate-300"
                  >
                    {String(candidate.agent ?? 'Agente')}:{' '}
                    {formatPercent(candidate.predicted_score)} · {asNumber(candidate.samples) ?? 0}{' '}
                    muestras
                  </span>
                ))}
              </div>
            ) : null}
          </>
        ) : selectionMode === 'explicit' ? (
          <p className="mt-2 text-xs text-slate-300">
            El agente fue indicado en la tarea; esta ejecución no evaluó una selección automática.
          </p>
        ) : selectionMode === 'rule_based' ? (
          <p className="mt-2 text-xs text-slate-300">
            El enrutamiento usó reglas. No se registró una comparación automática de candidatos.
          </p>
        ) : selectionMode === 'prediction_based' ? (
          <p className="mt-2 text-xs text-slate-300">
            La selección predictiva se activó, pero no devolvió una comparación para esta tarea.
          </p>
        ) : (
          <p className="mt-2 text-xs text-slate-300">
            No se informó el modo de selección del agente.
          </p>
        )}
      </div>

      {risk ? (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-4">
          <h3 className="text-sm font-semibold text-amber-100">Predicción técnica</h3>
          <p className="mt-2 text-xs text-slate-300">
            Riesgo: {riskLabel(risk.risk_level)} · confianza {formatPercent(risk.confidence)}
          </p>
          {typeof risk.suggested_action === 'string' ? (
            <p className="mt-1 text-xs text-slate-400">Sugerencia: {risk.suggested_action}</p>
          ) : null}
        </div>
      ) : null}

      {timingEntries.length > 0 ? (
        <div className="rounded-xl border border-white/10 bg-slate-950/40 p-4 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-200">Demora por etapa</h3>
          <div className="mt-3 grid gap-x-5 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
            {timingEntries.map(([key, value]) => (
              <div key={key} className="flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-400">{timingLabels[key] ?? key}</span>
                <span className="tabular-nums text-slate-200">{formatDuration(value)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">
            La retroalimentación del predictor se envía en segundo plano; por eso no aparece como
            demora de la respuesta.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-950/45 p-2">
      <p className="text-slate-500">{label}</p>
      <p className="mt-1 break-words font-medium text-slate-200">{value}</p>
    </div>
  );
}

export function RecentAgentRuns() {
  const [runs, setRuns] = useState<AgentRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await authenticatedFetch('/api/v1/autonomous-rust/tasks');
      if (!response.ok) throw new Error(`No se pudieron cargar las tareas (${response.status})`);
      const payload: unknown = await response.json();
      const root = asRecord(payload);
      const tasks = Array.isArray(root?.tasks)
        ? root.tasks.filter((task): task is AgentRun => {
            const item = asRecord(task);
            return typeof item?.task_id === 'string' && typeof item.status === 'string';
          })
        : [];
      setRuns(tasks.slice(0, 8));
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'No se pudieron cargar las tareas recientes'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = setInterval(() => void refresh(), 30_000);
    return () => clearInterval(interval);
  }, [refresh]);

  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-[#111827] p-5 text-slate-100 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Salidas recientes del orquestador</h2>
          <p className="mt-1 text-sm text-slate-400">
            Tareas asíncronas, resultado, predicciones y demora medida por etapa.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
        >
          {loading ? 'Actualizando…' : 'Actualizar tareas'}
        </button>
      </div>

      {error ? <p className="mb-3 text-sm text-rose-300">{error}</p> : null}

      {runs.length === 0 ? (
        <p className="rounded-xl border border-white/10 bg-slate-950/40 p-4 text-sm text-slate-400">
          {loading ? 'Cargando tareas…' : 'Todavía no hay tareas asíncronas registradas.'}
        </p>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => {
            const failed = run.status === 'failed' || run.response?.success === false;
            const running = run.status === 'running';
            const tone = running
              ? 'border-amber-400/30 bg-amber-400/10 text-amber-300'
              : failed
                ? 'border-rose-400/30 bg-rose-400/10 text-rose-300'
                : 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300';

            return (
              <article
                key={run.task_id}
                className="rounded-xl border border-white/10 bg-slate-950/40 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-100">
                      {run.agent_name || 'Agente sin nombre'}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] ${tone}`}>
                      {running ? 'En curso' : failed ? 'Falló' : 'Completada'}
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {formatDate(run.completed_at || run.created_at)}
                  </span>
                </div>
                <p className="mt-2 break-words text-sm leading-6 text-slate-300">
                  {previewResult(run)}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                  <span>ID: {run.task_id}</span>
                  {typeof run.response?.execution_time_ms === 'number' ? (
                    <span>Duración total: {formatDuration(run.response.execution_time_ms)}</span>
                  ) : null}
                </div>
                <AgentRunDetails run={run} />
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
