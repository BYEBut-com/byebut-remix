'use client';

/**
 * SystemAgentsPanel — consola de ejecución de subagentes para el
 * Control Center (/admin/internal/system). Solo se monta para admins.
 *
 * Consume los MISMOS endpoints que el IDE interno:
 * - GET  /api/v1/autonomous-rust/list      → registry de agentes (string[])
 * - POST /api/v1/autonomous-rust/tasks     → ejecución ASYNC (202 + task_id)
 *   vía useAgentTasks (SSE con fallback a polling — los agentes LLM
 *   tardan minutos; /execute síncrono muere por el timeout del proxy).
 *
 * Acciones destructivas NO se ejecutan directo: el sidecar las deriva
 * a la cola de aprobaciones (repair_policy::gate) — este panel solo
 * dispara agentes, la decisión queda auditada.
 */

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { useAgentTasks } from '@/hooks/useAgentTasks';
import { Bot, Play, RefreshCw, Terminal } from 'lucide-react';

function statusBadge(status: string | undefined, agentName?: string | null) {
  if (!status) return null;
  const map: Record<string, { label: string; cls: string }> = {
    running: { label: 'Ejecutando', cls: 'text-amber-300' },
    completed: { label: 'Completado', cls: 'text-emerald-300' },
    failed: { label: 'Fallido', cls: 'text-red-300' },
  };
  const s = map[status] ?? map.running;
  return (
    <span className={`text-xs font-medium ${s.cls}`}>
      {s.label}
      {agentName ? ` · ${agentName}` : ''}
    </span>
  );
}

// El sidecar devuelve Vec<String>; toleramos objetos por si el contrato
// evoluciona (mismo parseo que AgentTasksPanel).
function parseAgentNames(payload: unknown): string[] {
  const entries =
    payload && typeof payload === 'object' && 'agents' in payload
      ? (payload as { agents?: unknown }).agents
      : null;
  if (!Array.isArray(entries)) return [];
  return entries
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      if (!entry || typeof entry !== 'object') return null;
      const item = entry as { name?: unknown; agent?: unknown; agent_name?: unknown };
      for (const v of [item.name, item.agent, item.agent_name]) {
        if (typeof v === 'string' && v.trim()) return v;
      }
      return null;
    })
    .filter((n): n is string => Boolean(n));
}

export default function SystemAgentsPanel() {
  const {
    task,
    isSubmitting,
    error: taskError,
    isRunning,
    result,
    submitTask,
    reset,
  } = useAgentTasks();
  const [agents, setAgents] = useState<string[]>([]);
  const [agentName, setAgentName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [agentsError, setAgentsError] = useState<string | null>(null);
  const [loadingAgents, setLoadingAgents] = useState(true);

  const loadAgents = useCallback(async () => {
    setLoadingAgents(true);
    setAgentsError(null);
    try {
      const res = await authenticatedFetch('/api/v1/autonomous-rust/list');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const names = parseAgentNames(await res.json());
      setAgents(names);
      setAgentName((cur) => (names.includes(cur) ? cur : (names[0] ?? '')));
      if (names.length === 0) setAgentsError('El registro no devolvió agentes');
    } catch (e) {
      setAgents([]);
      setAgentsError(e instanceof Error ? e.message : 'sidecar caído');
    } finally {
      setLoadingAgents(false);
    }
  }, []);

  useEffect(() => {
    void loadAgents();
  }, [loadAgents]);

  const execute = async () => {
    if (!prompt.trim() || isSubmitting || isRunning) return;
    // Mismo contrato que AgentTasksPanel: parameters.query es lo que los
    // agentes leen; task_type 'workflow' es el default del orquestador.
    await submitTask({
      agent_name: agentName || undefined,
      task_type: 'workflow',
      parameters: { query: prompt.trim() },
    });
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <Terminal className="w-5 h-5 text-emerald-400" />
          Consola de agentes
        </h2>
        <div className="flex items-center gap-3">
          {statusBadge(task?.status, task?.agent_name)}
          <button
            onClick={() => {
              reset();
              void loadAgents();
            }}
            className="text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 flex items-center gap-1"
          >
            <RefreshCw className={`w-3 h-3 ${loadingAgents ? 'animate-spin' : ''}`} />
            Registry
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 space-y-3">
          <label className="text-xs text-slate-400 block" htmlFor="fld-agente">
            Agente
          </label>
          <select
            id="fld-agente"
            value={agentName}
            onChange={(e) => setAgentName(e.target.value)}
            disabled={loadingAgents || agents.length === 0}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 disabled:opacity-50"
          >
            <option value="">(auto — router decide)</option>
            {agents.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
          {agentsError ? (
            <p className="text-[11px] text-amber-400">registry: {agentsError}</p>
          ) : (
            <p className="text-[11px] text-slate-500">
              {agents.length} agentes registrados · acciones destructivas pasan por la cola de
              aprobaciones
            </p>
          )}
        </div>

        <div className="lg:col-span-2 space-y-3">
          <label className="text-xs text-slate-400 block" htmlFor="fld-tarea-prompt">
            Tarea / prompt
          </label>
          <textarea
            id="fld-tarea-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            placeholder="Ej: Analizá la deuda técnica de rust-autonomous-sidecar y devolvé top 5 prioridades"
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 resize-y"
          />
          <button
            onClick={execute}
            disabled={isSubmitting || isRunning || !prompt.trim()}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
          >
            {isSubmitting || isRunning ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            {isSubmitting
              ? 'Enviando…'
              : isRunning
                ? 'Ejecutando en background…'
                : 'Ejecutar (async)'}
          </button>
          {task?.task_id && (
            <p className="text-[11px] text-slate-500 font-mono">
              task_id: {task.task_id} · progreso por SSE/polling
            </p>
          )}
        </div>
      </div>

      {taskError && (
        <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          ❌ {taskError}
        </div>
      )}

      {(result != null || task?.response?.error) && (
        <div className="mt-4">
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Bot className="w-3.5 h-3.5" /> Resultado
          </div>
          <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 whitespace-pre-wrap">
            {task?.response?.error
              ? `error: ${task.response.error}`
              : JSON.stringify(result, null, 2).slice(0, 8000)}
          </pre>
        </div>
      )}
    </div>
  );
}
