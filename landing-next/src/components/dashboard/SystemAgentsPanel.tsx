'use client';

/**
 * SystemAgentsPanel — consola de ejecución de subagentes para el
 * Control Center (/dashboard/system). Solo se monta para admins.
 *
 * Consume los MISMOS endpoints que el IDE interno:
 * - GET  /api/v1/autonomous-rust/list      → registry de agentes
 * - POST /api/v1/subagents/execute         → ejecución (proxy :8084)
 *
 * Acciones destructivas NO se ejecutan directo: el sidecar las deriva
 * a la cola de aprobaciones (repair_policy::gate) — este panel solo
 * dispara agentes, la decisión queda auditada.
 */

import { useCallback, useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { Bot, Play, RefreshCw, Terminal } from 'lucide-react';

interface AgentEntry {
  name?: string;
  agent?: string;
  agent_name?: string;
  description?: string;
  purpose?: string;
}

export default function SystemAgentsPanel() {
  const session = useAuthStore((s) => s.session);
  const [agents, setAgents] = useState<AgentEntry[]>([]);
  const [agentName, setAgentName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [loadingAgents, setLoadingAgents] = useState(true);

  const apiFetch = useCallback(
    async (path: string, init?: RequestInit) => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      };
      return fetch(path, { ...init, headers, credentials: 'include' });
    },
    [session?.access_token]
  );

  const loadAgents = useCallback(async () => {
    setLoadingAgents(true);
    try {
      const res = await apiFetch('/api/v1/autonomous-rust/list');
      if (res.ok) {
        const data = await res.json();
        const list: AgentEntry[] = Array.isArray(data)
          ? data
          : (data?.agents ?? data?.subagents ?? []);
        setAgents(list);
        if (!agentName && list.length) {
          const first = list[0];
          setAgentName(first.name ?? first.agent ?? first.agent_name ?? '');
        }
      }
    } catch { /* sidecar caído — lista vacía */ }
    setLoadingAgents(false);
  }, [apiFetch, agentName]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const execute = async () => {
    if (!prompt.trim() || running) return;
    setRunning(true);
    setResult(null);
    try {
      const res = await apiFetch('/api/v1/subagents/execute', {
        method: 'POST',
        body: JSON.stringify({
          agent_name: agentName || undefined,
          description: prompt,
          parameters: { prompt },
        }),
      });
      const data = await res.json().catch(() => ({}));
      setResult(JSON.stringify(data, null, 2).slice(0, 8000));
    } catch (e) {
      setResult(`error de red: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="text-xl font-semibold text-white flex items-center gap-2">
          <Terminal className="w-5 h-5 text-emerald-400" />
          Consola de agentes
        </h2>
        <button
          onClick={loadAgents}
          className="text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 flex items-center gap-1"
        >
          <RefreshCw className={`w-3 h-3 ${loadingAgents ? 'animate-spin' : ''}`} />
          Registry
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-1 space-y-3">
          <label className="text-xs text-slate-400 block">Agente</label>
          <select
            value={agentName}
            onChange={(e) => setAgentName(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200"
          >
            <option value="">(auto — router decide)</option>
            {agents.map((a, i) => {
              const n = a.name ?? a.agent ?? a.agent_name ?? `agent-${i}`;
              return (
                <option key={n} value={n}>
                  {n}
                </option>
              );
            })}
          </select>
          <p className="text-[11px] text-slate-500">
            {agents.length} agentes registrados · acciones destructivas pasan por la cola de
            aprobaciones
          </p>
        </div>

        <div className="lg:col-span-2 space-y-3">
          <label className="text-xs text-slate-400 block">Tarea / prompt</label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            placeholder="Ej: Analizá la deuda técnica de rust-autonomous-sidecar y devolvé top 5 prioridades"
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 resize-y"
          />
          <button
            onClick={execute}
            disabled={running || !prompt.trim()}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
          >
            {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? 'Ejecutando…' : 'Ejecutar'}
          </button>
        </div>
      </div>

      {result && (
        <div className="mt-4">
          <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
            <Bot className="w-3.5 h-3.5" /> Resultado
          </div>
          <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] text-slate-300 whitespace-pre-wrap">
            {result}
          </pre>
        </div>
      )}
    </div>
  );
}
