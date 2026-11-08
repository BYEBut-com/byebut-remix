'use client';

import { useState } from 'react';
import { useAgentTasks, type AgentTaskRecord, type EngineName } from '@/hooks/useAgentTasks';

const ENGINES: { id: EngineName; label: string; icon: string; hint: string }[] = [
  { id: 'guardian', label: 'Guardian', icon: '🛡️', hint: 'Auditoría de seguridad' },
  { id: 'diana', label: 'Diana', icon: '💳', hint: 'Deuda técnica' },
  { id: 'spark', label: 'Spark', icon: '✨', hint: 'Auto-reparación' },
  { id: 'omni-test', label: 'Omni-Test', icon: '🧪', hint: 'Tests + impacto' },
  { id: 'nexus', label: 'Nexus', icon: '🕸️', hint: 'Mesh/routing' },
  { id: 'chronos', label: 'Chronos', icon: '⏱️', hint: 'Build/DAG/deps' },
];

const REGISTERED_AGENTS = [
  'InsightsAgent',
  'TechnologyAgent',
  'PredictionsAgent',
  'WorkflowAgent',
  'CreativityAgent',
  'MarketAgent',
  'SecurityAgent',
  'DebtTrackerAgent',
  'AutoRepairAgent',
  'TestExecutionAgent',
  'NexusAgent',
  'ChronosAgent',
];

function statusBadge(task: AgentTaskRecord | null) {
  if (!task) return null;
  const map: Record<string, { label: string; cls: string }> = {
    running: { label: '⚡ Ejecutando', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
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
  const [agentName, setAgentName] = useState('InsightsAgent');
  const [query, setQuery] = useState('');
  const [fast, setFast] = useState(false);

  const canSubmit = !isSubmitting && !isRunning && query.trim().length > 0;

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
        <h1 className="text-xl font-bold text-slate-100">Delegación de agentes en tiempo real</h1>
        <p className="mt-1 text-sm text-slate-400">
          Submit async → <code className="text-slate-300">task_id</code> → progreso por SSE. Los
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
                  : 'bg-white/5 text-slate-400 border border-white/10 hover:text-slate-200'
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
                <div className="text-sm font-medium text-slate-200">
                  {e.icon} {e.label}
                </div>
                <div className="text-[11px] text-slate-500">{e.hint}</div>
              </button>
            ))}
          </div>
        ) : (
          <select
            value={agentName}
            onChange={(e) => setAgentName(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0b0f14] px-3 py-2 text-sm text-slate-200"
          >
            {REGISTERED_AGENTS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        )}

        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="¿Qué querés que analice el agente? (se envía como parameters.query con RAG canónico)"
          rows={3}
          className="w-full rounded-lg border border-white/10 bg-[#0b0f14] px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 focus:border-indigo-500/50 focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-400">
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
              className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/10 disabled:opacity-40"
            >
              Limpiar
            </button>
            <button
              onClick={handleSubmit}
              disabled={!canSubmit}
              className="rounded-lg bg-gradient-to-r from-indigo-500 to-violet-500 px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-40"
            >
              {isSubmitting ? 'Enviando…' : isRunning ? 'Ejecutando…' : 'Delegar agente'}
            </button>
          </div>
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
            <span className="font-mono text-[11px] text-slate-500">{task.task_id}</span>
          </div>
          {isRunning && (
            <div className="flex items-center gap-2 text-sm text-amber-300/90">
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-amber-400" />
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
            <pre className="max-h-96 overflow-auto rounded-lg border border-white/10 bg-black/30 p-3 text-xs text-slate-300">
              {JSON.stringify(result, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
