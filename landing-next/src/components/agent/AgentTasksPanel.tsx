'use client';

import { useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { useAgentTasks, type AgentTaskRecord, type EngineName } from '@/hooks/useAgentTasks';

const ENGINES: { id: EngineName; label: string; icon: string; hint: string }[] = [
  { id: 'guardian', label: 'Guardian', icon: '🛡️', hint: 'Auditoría de seguridad' },
  { id: 'diana', label: 'Diana', icon: '💳', hint: 'Deuda técnica' },
  { id: 'spark', label: 'Spark', icon: '✨', hint: 'Auto-reparación' },
  { id: 'omni-test', label: 'Omni-Test', icon: '🧪', hint: 'Tests + impacto' },
  { id: 'nexus', label: 'Nexus', icon: '🕸️', hint: 'Mesh/routing' },
  { id: 'chronos', label: 'Chronos', icon: '⏱️', hint: 'Build/DAG/deps' },
];

function statusBadge(task: AgentTaskRecord | null) {
  if (!task) return null;
  const map: Record<string, { label: string; cls: string }> = {
    running: {
      label: '⚡ Ejecutando',
      cls: 'bg-emerald-500/15 text-amber-300 border-emerald-500/30',
    },
    completed: {
      label: '✅ Completado',
      cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    failed: { label: '❌ Fallido', cls: 'bg-red-500/15 text-red-300 border-red-500/30' },
  };
  const s = map[task.status] ?? map.running;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${s.cls}`}
    >
      {s.label}
      {task.agent_name ? <span className="opacity-70">· {task.agent_name}</span> : null}
    </span>
  );
}

export function AgentTasksPanel() {
  const {
    task,
    isSubmitting,
    error,
    isRunning,
    result,
    taskError,
    submitEngineTask,
    submitTask,
    reset,
  } = useAgentTasks();
  const [mode, setMode] = useState<'engine' | 'agent'>('engine');
  const [engine, setEngine] = useState<EngineName>('guardian');
  const [agentName, setAgentName] = useState('');
  const [registeredAgents, setRegisteredAgents] = useState<string[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [agentsError, setAgentsError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [fast, setFast] = useState(false);
  const [smoke, setSmoke] = useState<{
    passed: number;
    failed: number;
    results: { agent: string; ok: boolean; wall_ms?: number; error?: string | null }[];
  } | null>(null);
  const [smokeLoading, setSmokeLoading] = useState(false);

  const cancelTask = async (taskId: string) => {
    try {
      await authenticatedFetch(`/api/v1/subagents/tasks/${taskId}/cancel`, { method: 'POST' });
      reset();
    } catch (error) {
      console.error('Cancel failed:', error);
    }
  };

  const runSmoke = async () => {
    setSmokeLoading(true);
    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/smoke', { method: 'POST' });
      const data = await res.json();
      setSmoke(data);
    } catch {
      setSmoke({ passed: 0, failed: -1, results: [] });
    } finally {
      setSmokeLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const loadAgents = async () => {
      try {
        const response = await authenticatedFetch('/api/v1/autonomous-rust/list');
        if (!response.ok) throw new Error(`No se pudo cargar el registro (${response.status})`);
        const payload: unknown = await response.json();
        const entries =
          payload && typeof payload === 'object' && 'agents' in payload
            ? (payload as { agents?: unknown }).agents
            : null;
        const names = Array.isArray(entries)
          ? entries
              .map((entry) => {
                if (typeof entry === 'string') return entry;
                if (!entry || typeof entry !== 'object') return null;
                const item = entry as { name?: unknown; agent?: unknown };
                return typeof item.name === 'string'
                  ? item.name
                  : typeof item.agent === 'string'
                    ? item.agent
                    : null;
              })
              .filter((name): name is string => Boolean(name && name.trim()))
          : [];
        if (names.length === 0) throw new Error('El registro no devolvió agentes disponibles');

        if (mounted) {
          setRegisteredAgents(names);
          setAgentName((current) => (names.includes(current) ? current : names[0]));
          setAgentsError(null);
        }
      } catch (err) {
        if (mounted) {
          setAgentsError(err instanceof Error ? err.message : 'No se pudo cargar el registro');
        }
      } finally {
        if (mounted) setAgentsLoading(false);
      }
    };

    void loadAgents();
    return () => {
      mounted = false;
    };
  }, []);

  const canSubmit =
    !isSubmitting &&
    !isRunning &&
    query.trim().length > 0 &&
    (mode !== 'agent' || (!agentsLoading && registeredAgents.length > 0 && Boolean(agentName)));

  const handleSubmit = async () => {
    const parameters: Record<string, unknown> = { query: query.trim() };
    if (fast) parameters.fast = true;
    if (mode === 'engine') {
      await submitEngineTask(engine, { task_type: engine, parameters });
    } else {
      await submitTask({ agent_name: agentName, task_type: 'workflow', parameters });
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 p-4">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-zinc-100">Delegación de agentes en tiempo real</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Submit async → <code className="text-zinc-300">task_id</code> → progreso por SSE. Los
          agentes LLM pueden tardar minutos en CPU; el modo rápido usa un modelo de 1.5B.
        </p>
      </div>

      {/* Controles */}
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-4">
        <div className="flex gap-2">
          {(['engine', 'agent'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                mode === m
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                  : 'bg-white/5 text-zinc-400 border border-white/10 hover:text-zinc-200'
              }`}
            >
              {m === 'engine' ? '⚙️ Engine' : '🤖 Agente directo'}
            </button>
          ))}
        </div>

        {mode === 'engine' ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ENGINES.map((e) => (
              <button
                key={e.id}
                onClick={() => setEngine(e.id)}
                title={e.hint}
                className={`rounded-lg border px-3 py-2 text-left transition ${
                  engine === e.id
                    ? 'border-indigo-500/50 bg-indigo-500/15'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                }`}
              >
                <div className="text-sm font-medium text-zinc-200">
                  {e.icon} {e.label}
                </div>
                <div className="text-[11px] text-zinc-500">{e.hint}</div>
              </button>
            ))}
          </div>
        ) : (
          <select
            value={agentName}
            onChange={(e) => setAgentName(e.target.value)}
            disabled={agentsLoading || registeredAgents.length === 0}
            className="w-full rounded-lg border border-white/10 bg-[#0b0f14] px-3 py-2 text-sm text-zinc-200"
          >
            {registeredAgents.length === 0 ? (
              <option value="">
                {agentsLoading ? 'Cargando agentes…' : 'Sin agentes disponibles'}
              </option>
            ) : null}
            {registeredAgents.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        )}

        {mode === 'agent' && agentsError && (
          <p role="status" className="text-xs text-amber-300">
            Registro de agentes no disponible: {agentsError}
          </p>
        )}

        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="¿Qué querés que analice el agente? (se envía como parameters.query con RAG canónico)"
          rows={3}
          className="w-full rounded-lg border border-white/10 bg-[#0b0f14] px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-indigo-500/50 focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={fast}
              onChange={(e) => setFast(e.target.checked)}
              className="h-4 w-4 accent-indigo-500"
            />
            ⚡ Fast (qwen2.5:1.5b — ~25s en vez de ~4min)
          </label>
          <div className="ml-auto flex gap-2">
            <button
              onClick={reset}
              disabled={!task && !error}
              className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/10 disabled:opacity-40"
            >
              Limpiar
            </button>
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="rounded-lg bg-zinc-900 from-indigo-500 to-emerald-500 px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
            >
              {isSubmitting ? 'Enviando…' : isRunning ? 'Ejecutando…' : 'Delegar agente'}
            </button>
          </div>
        </div>

        {/* Smoke de wiring: sondas mínimas por agente delegates_http */}
        <div className="flex items-center gap-3 border-t border-white/5 pt-3">
          <button
            onClick={runSmoke}
            disabled={smokeLoading}
            className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/10 disabled:opacity-40"
            title="Ejecuta una sonda mínima por cada agente que delega HTTP — detecta wiring roto (sidecar caído, params no forwardeados)"
          >
            {smokeLoading ? 'Testeando wiring…' : '🔌 Test wiring'}
          </button>
          {smoke && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {smoke.failed === -1 ? (
                <span className="text-red-300">No se pudo correr el smoke</span>
              ) : (
                <>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-medium ${
                      smoke.failed === 0
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-red-500/30 bg-red-500/10 text-red-300'
                    }`}
                  >
                    {smoke.failed === 0 ? '✅' : '❌'} {smoke.passed}/{smoke.passed + smoke.failed}{' '}
                    wiring OK
                  </span>
                  {smoke.results
                    .filter((r) => !r.ok)
                    .map((r) => (
                      <span
                        key={r.agent}
                        className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-red-300"
                        title={r.error ?? ''}
                      >
                        {r.agent}
                      </span>
                    ))}
                </>
              )}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            ❌ {error}
          </div>
        )}
      </div>

      {/* Estado en vivo */}
      {task && (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
          <div className="flex items-center justify-between">
            {statusBadge(task)}
            <span className="font-mono text-[11px] text-zinc-500">{task.task_id}</span>
            {isRunning && (
              <button
                onClick={() => cancelTask(task.task_id)}
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs text-red-300 hover:bg-red-500/20"
              >
                Cancelar
              </button>
            )}
          </div>
          {isRunning && (
            <div className="flex items-center gap-2 text-sm text-amber-300/90">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              El agente está trabajando — progreso en tiempo real vía SSE. Podés cerrar esta
              pestaña; la tarea sigue en el sidecar.
            </div>
          )}
          {taskError && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              ❌ {taskError}
            </div>
          )}
          {result != null && (
            <pre className="max-h-96 overflow-auto rounded-lg border border-white/10 bg-black/30 p-3 text-xs text-zinc-300">
              {JSON.stringify(result, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
