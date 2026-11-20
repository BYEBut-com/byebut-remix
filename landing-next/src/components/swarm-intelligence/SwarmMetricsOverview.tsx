'use client';

import type { AgentPerformanceMetrics } from '@/types/swarmIntelligence';

interface SwarmMetricsOverviewProps {
  agentMetrics: AgentPerformanceMetrics[];
  loading: boolean;
}

function formatDuration(milliseconds: number | null): string {
  if (milliseconds === null) return 'Sin dato';
  if (milliseconds >= 60_000) return `${(milliseconds / 60_000).toFixed(1)} min`;
  if (milliseconds >= 1_000) return `${(milliseconds / 1_000).toFixed(1)} s`;
  return `${Math.round(milliseconds)} ms`;
}

function KpiCard({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  tone: 'blue' | 'green' | 'amber' | 'red';
}) {
  const toneClasses = {
    blue: 'border-sky-500/25 bg-sky-500/10 text-sky-300',
    green: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
    amber: 'border-amber-500/25 bg-amber-500/10 text-amber-300',
    red: 'border-rose-500/25 bg-rose-500/10 text-rose-300',
  };

  return (
    <div className={`rounded-xl border p-4 ${toneClasses[tone]}`}>
      <p className="text-xs uppercase tracking-wide opacity-80">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
      <p className="mt-1 text-xs opacity-75">{detail}</p>
    </div>
  );
}

export function SwarmMetricsOverview({ agentMetrics, loading }: SwarmMetricsOverviewProps) {
  const hasRegistryData = agentMetrics.length > 0;
  const observedAgents = agentMetrics
    .filter((agent) => agent.total_tasks > 0)
    .sort((a, b) => b.total_tasks - a.total_tasks || a.agent_id.localeCompare(b.agent_id));
  const totalExecutions = agentMetrics.reduce((total, agent) => total + agent.total_tasks, 0);
  const totalSuccesses = agentMetrics.reduce((total, agent) => total + agent.successful_tasks, 0);
  const totalFailures = agentMetrics.reduce((total, agent) => total + agent.failed_tasks, 0);
  const totalOutcomes = totalSuccesses + totalFailures;
  const noDataAgents = agentMetrics.filter(
    (agent) => agent.metrics_status === 'registered_no_data'
  ).length;
  const overallSuccessRate = totalOutcomes > 0 ? (totalSuccesses / totalOutcomes) * 100 : null;
  const maxExecutions = Math.max(1, ...observedAgents.map((agent) => agent.total_tasks));
  const slowestAgents = [...observedAgents]
    .filter(
      (agent) => agent.p95_execution_time_ms !== null && agent.p95_execution_time_ms !== undefined
    )
    .sort((a, b) => (b.p95_execution_time_ms ?? 0) - (a.p95_execution_time_ms ?? 0))
    .slice(0, 12);
  const maxP95 = Math.max(1, ...slowestAgents.map((agent) => agent.p95_execution_time_ms ?? 0));
  const registryRows = [...agentMetrics].sort(
    (a, b) => b.total_tasks - a.total_tasks || a.agent_id.localeCompare(b.agent_id)
  );

  return (
    <section className="mb-8 rounded-2xl border border-white/10 bg-[#111827] p-5 text-slate-100 sm:p-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Actividad real del enjambre</h2>
          <p className="mt-1 text-sm text-slate-400">
            Ejecuciones observadas por agente · datos agregados entre repositorios · actualización
            cada 30 s
          </p>
        </div>
        <span className="rounded-full border border-slate-600/60 px-3 py-1 text-xs text-slate-300">
          {loading
            ? 'Actualizando…'
            : hasRegistryData
              ? `${agentMetrics.length} agentes registrados`
              : 'Métricas no disponibles'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <KpiCard
          label="Agentes con actividad"
          value={hasRegistryData ? `${observedAgents.length} / ${agentMetrics.length}` : '—'}
          detail={
            hasRegistryData ? `${noDataAgents} todavía sin muestras` : 'No se cargó el registro'
          }
          tone="blue"
        />
        <KpiCard
          label="Ejecuciones registradas"
          value={hasRegistryData ? totalExecutions.toLocaleString('es-UY') : '—'}
          detail={
            hasRegistryData ? 'Suma de los contadores por agente' : 'Esperando datos del servicio'
          }
          tone="amber"
        />
        <KpiCard
          label="Resultados exitosos"
          value={
            !hasRegistryData
              ? '—'
              : overallSuccessRate === null
                ? 'Sin datos'
                : `${overallSuccessRate.toFixed(1)}%`
          }
          detail={
            hasRegistryData
              ? `${totalSuccesses} éxitos · ${totalFailures} fallos conocidos`
              : 'Esperando datos del servicio'
          }
          tone={overallSuccessRate === null ? 'blue' : overallSuccessRate >= 80 ? 'green' : 'red'}
        />
        <KpiCard
          label="Datos sin resultado"
          value={
            hasRegistryData
              ? Math.max(0, totalExecutions - totalOutcomes).toLocaleString('es-UY')
              : '—'
          }
          detail={
            hasRegistryData
              ? 'Ejecuciones que aún no informaron éxito o fallo'
              : 'Esperando datos del servicio'
          }
          tone="blue"
        />
      </div>

      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        <section className="rounded-xl border border-white/10 bg-slate-950/40 p-4">
          <h3 className="text-sm font-semibold text-slate-200">Ejecuciones y resultados</h3>
          <div className="mt-4 space-y-3">
            {observedAgents.length === 0 ? (
              <p className="text-sm text-slate-500">Todavía no hay ejecuciones registradas.</p>
            ) : (
              observedAgents.slice(0, 12).map((agent) => {
                const total = Math.max(1, agent.total_tasks);
                const scale = (agent.total_tasks / maxExecutions) * 100;
                const successWidth = (agent.successful_tasks / total) * 100;
                const failureWidth = (agent.failed_tasks / total) * 100;
                const undecidedWidth =
                  (Math.max(0, agent.total_tasks - agent.successful_tasks - agent.failed_tasks) /
                    total) *
                  100;

                return (
                  <div
                    key={agent.agent_id}
                    className="grid grid-cols-[minmax(105px,150px)_1fr_auto] items-center gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-200">
                        {agent.agent_id}
                      </p>
                      <p className="text-[11px] text-slate-500">{agent.total_tasks} ejecuciones</p>
                    </div>
                    <div
                      className="h-3 overflow-hidden rounded-full bg-slate-800"
                      aria-label={`${agent.agent_id}: ${agent.successful_tasks} éxitos, ${agent.failed_tasks} fallos`}
                    >
                      <div className="flex h-full" style={{ width: `${scale}%` }}>
                        <span
                          className="h-full bg-emerald-400"
                          style={{ width: `${successWidth}%` }}
                        />
                        <span
                          className="h-full bg-rose-400"
                          style={{ width: `${failureWidth}%` }}
                        />
                        <span
                          className="h-full bg-amber-300"
                          style={{ width: `${undecidedWidth}%` }}
                        />
                      </div>
                    </div>
                    <span className="text-[11px] tabular-nums text-slate-400">
                      {agent.success_rate === null
                        ? '—'
                        : `${(agent.success_rate * 100).toFixed(0)}%`}
                    </span>
                  </div>
                );
              })
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-400">
            <span>
              <i className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />
              Éxito
            </span>
            <span>
              <i className="mr-1 inline-block h-2 w-2 rounded-full bg-rose-400" />
              Fallo
            </span>
            <span>
              <i className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-300" />
              Sin resultado
            </span>
          </div>
        </section>

        <section className="rounded-xl border border-white/10 bg-slate-950/40 p-4">
          <h3 className="text-sm font-semibold text-slate-200">Tiempo de respuesta p95</h3>
          <p className="mt-1 text-xs text-slate-500">
            En el 95% de las ejecuciones medidas, el tiempo fue igual o menor.
          </p>
          <div className="mt-4 space-y-3">
            {slowestAgents.length === 0 ? (
              <p className="text-sm text-slate-500">Todavía no hay muestras de latencia.</p>
            ) : (
              slowestAgents.map((agent) => {
                const p95 = agent.p95_execution_time_ms ?? 0;
                return (
                  <div
                    key={agent.agent_id}
                    className="grid grid-cols-[minmax(105px,150px)_1fr_auto] items-center gap-3"
                  >
                    <span className="truncate text-xs text-slate-300">{agent.agent_id}</span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-400 to-fuchsia-400"
                        style={{ width: `${Math.max(3, (p95 / maxP95) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[11px] tabular-nums text-slate-400">
                      {formatDuration(p95)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      <section className="mt-5 rounded-xl border border-white/10 bg-slate-950/40 p-4">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-200">Registro de agentes</h3>
            <p className="mt-1 text-xs text-slate-500">
              Actividad medida, muestras, resultados y percentil 95.
            </p>
          </div>
          <span className="text-xs text-slate-500">{registryRows.length} registrados</span>
        </div>
        {registryRows.length === 0 ? (
          <p className="text-sm text-slate-500">No hay datos del registro para mostrar.</p>
        ) : (
          <div className="max-h-[440px] overflow-auto rounded-lg border border-white/5">
            <table className="w-full min-w-[760px] border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-slate-900 text-slate-400">
                <tr>
                  <th className="px-3 py-2 font-medium">Agente</th>
                  <th className="px-3 py-2 font-medium">Estado de evidencia</th>
                  <th className="px-3 py-2 text-right font-medium">Muestras</th>
                  <th className="px-3 py-2 text-right font-medium">Éxitos / fallos</th>
                  <th className="px-3 py-2 text-right font-medium">Éxito observado</th>
                  <th className="px-3 py-2 text-right font-medium">Promedio</th>
                  <th className="px-3 py-2 text-right font-medium">p95</th>
                </tr>
              </thead>
              <tbody>
                {registryRows.map((agent) => {
                  const status =
                    agent.metrics_status === 'registered_no_data'
                      ? 'Sin muestras'
                      : agent.metrics_status === 'awaiting_outcome'
                        ? 'Esperando resultado'
                        : agent.total_tasks > 0
                          ? 'Actividad medida'
                          : 'Sin muestras';
                  const statusTone =
                    status === 'Actividad medida'
                      ? 'text-cyan-300'
                      : status === 'Esperando resultado'
                        ? 'text-amber-300'
                        : 'text-slate-500';

                  return (
                    <tr key={agent.agent_id} className="border-t border-white/5 text-slate-300">
                      <td className="px-3 py-2 font-medium">{agent.agent_id}</td>
                      <td className={`px-3 py-2 ${statusTone}`}>{status}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{agent.total_tasks}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {agent.successful_tasks} / {agent.failed_tasks}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {agent.success_rate === null
                          ? 'Sin dato'
                          : `${(agent.success_rate * 100).toFixed(1)}%`}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatDuration(agent.avg_execution_time_ms)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatDuration(agent.p95_execution_time_ms ?? null)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="mt-4 text-xs text-slate-500">
        Estos datos miden actividad y respuesta técnica; todavía no miden cuánto mejoró el producto
        o el negocio. Una sola muestra no alcanza para calificar a un agente.
      </p>
    </section>
  );
}
