'use client';

/**
 * Operations Module — estado real del sistema de agentes.
 * - GET /api/v1/subagents/health → salud del orquestador (:8084)
 * - GET /api/v1/subagents/list → agentes disponibles
 * - GET /api/v1/landing/content/pending → cola de aprobación de contenido
 */

import { useEffect, useState } from 'react';
import { Activity, Bot, CheckCircle2, XCircle, RefreshCw, Globe } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface SubagentHealth {
  status?: string;
  subagents_count?: number;
  [key: string]: unknown;
}

interface AgentEntry {
  name?: string;
  id?: string;
  status?: string;
  [key: string]: unknown;
}

export function OperationsModule() {
  const [health, setHealth] = useState<SubagentHealth | null>(null);
  const [agents, setAgents] = useState<AgentEntry[]>([]);
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [hRes, lRes, pRes] = await Promise.all([
        authenticatedFetch('/api/v1/subagents/health'),
        authenticatedFetch('/api/v1/subagents/list'),
        authenticatedFetch('/api/v1/landing/content/pending'),
      ]);

      if (hRes.ok) setHealth(await hRes.json());
      if (lRes.ok) {
        const data = await lRes.json();
        const list = data.agents || data.subagents || data.data || data;
        setAgents(Array.isArray(list) ? list : []);
      }
      if (pRes.ok) {
        const data = await pRes.json();
        const items = data.items || data.content || data.pending || [];
        setPendingCount(Array.isArray(items) ? items.length : null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando operaciones');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const healthy = health?.status === 'healthy' || health?.status === 'ok';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-white">Operaciones y Alertas</h3>
          <p className="text-xs text-slate-500">Estado del orquestador de agentes y colas</p>
        </div>
        <button
          onClick={() => void load()}
          className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
          title="Recargar"
        >
          <RefreshCw className={`w-4 h-4 text-slate-300 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="bg-red-900/20 border border-red-700/40 rounded-xl p-4 text-red-300 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <Activity className="w-4 h-4" /> Orquestador
          </div>
          {health ? (
            <>
              <p className="text-lg font-semibold text-white capitalize">
                {String(health.status ?? 'unknown')}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {health.subagents_count != null
                  ? `${health.subagents_count} agentes registrados`
                  : 'rust-autonomous-sidecar'}
              </p>
            </>
          ) : (
            <p className="text-slate-500 text-sm">Sin respuesta del sidecar</p>
          )}
        </div>

        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <Bot className="w-4 h-4" /> Agentes
          </div>
          <p className="text-lg font-semibold text-white">{agents.length || '—'}</p>
          <p className="text-xs text-slate-500 mt-1">en el orchestrator</p>
        </div>

        <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
          <div className="flex items-center gap-2 text-slate-400 text-sm mb-2">
            <Globe className="w-4 h-4" /> Aprobaciones pendientes
          </div>
          <p className="text-lg font-semibold text-white">{pendingCount ?? '—'}</p>
          <p className="text-xs text-slate-500 mt-1">items de contenido en cola</p>
        </div>
      </div>

      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <h4 className="font-semibold text-white mb-4 flex items-center gap-2">
          {healthy ? (
            <CheckCircle2 className="w-4 h-4 text-green-400" />
          ) : (
            <XCircle className="w-4 h-4 text-amber-400" />
          )}
          Estado del sistema
        </h4>
        {agents.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {agents.slice(0, 24).map((a, i) => (
              <div
                key={a.name ?? a.id ?? i}
                className="bg-slate-900/60 rounded-lg px-3 py-2 text-xs text-slate-300 truncate"
                title={String(a.name ?? a.id ?? '')}
              >
                {String(a.name ?? a.id ?? `agent-${i}`)}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-slate-500 text-sm">
            No se pudo obtener la lista de agentes — el orquestador puede estar caído.
          </p>
        )}
      </div>
    </div>
  );
}
