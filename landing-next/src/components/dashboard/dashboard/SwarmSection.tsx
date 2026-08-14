/**
 * SwarmSection - Panel de decisiones de Swarm AI
 * Extraído de AllDashboard.tsx para simplificar la arquitectura
 */

import { useState } from 'react';
import { Brain, Zap, RefreshCw, AlertTriangle, CheckCircle } from 'lucide-react';
import { useSwarmDecisions } from '@/hooks/hooks/useSwarmDecisions';
import type { SwarmDecision } from '@/types';

interface SwarmSectionProps {
  tenantId?: string;
  sidecarDown: boolean;
  pendingCommands: number;
}

export default function SwarmSection({
  tenantId,
  sidecarDown,
  pendingCommands,
}: SwarmSectionProps) {
  const [showPanel, setShowPanel] = useState(false);

  const {
    latestDecision,
    autonomyLevel,
    loading: swarmLoading,
    error: swarmError,
    refresh: refreshSwarm,
    approveDecision,
    submitFeedback,
  } = useSwarmDecisions(tenantId);

  if (!tenantId) {
    return null; // No mostrar si no hay tenantId
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Brain className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            Swarm AI
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Inteligencia artificial distribuida
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={refreshSwarm}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
            title="Actualizar decisiones"
          >
            <RefreshCw className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          </button>
          <button
            onClick={() => setShowPanel(!showPanel)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
            title="Panel completo"
          >
            <Zap className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          </button>
        </div>
      </div>

      {/* Estado del Swarm */}
      <div className="space-y-4">
        {sidecarDown ? (
          <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400" />
              <div>
                <h3 className="font-medium text-red-900 dark:text-red-100">
                  Swarm Sidecar desconectado
                </h3>
                <p className="text-sm text-red-700 dark:text-red-300">
                  {typeof pendingCommands === 'number' && pendingCommands > 0 && `${pendingCommands} comandos pendientes`}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
              <div>
                <h3 className="font-medium text-green-900 dark:text-green-100">
                  Swarm Sidecar conectado
                </h3>
                <p className="text-sm text-green-700 dark:text-green-300">
                  Nivel de autonomía: {autonomyLevel}%
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Última decisión */}
        {latestDecision && !swarmLoading && (
          <div className="p-4 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg">
            <h3 className="font-medium text-purple-900 dark:text-purple-100 mb-2">
              Última decisión
            </h3>
            <p className="text-sm text-purple-700 dark:text-purple-300 mb-3">
              {latestDecision.explanation?.summary || latestDecision.decision || 'Sin descripción'}
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => approveDecision?.(latestDecision.id)}
                className="text-sm bg-purple-600 hover:bg-purple-700 text-white px-3 py-1 rounded"
              >
                Aprobar
              </button>
              <button
                onClick={() => submitFeedback?.(latestDecision.id, 0)}
                className="text-sm bg-slate-600 hover:bg-slate-700 text-white px-3 py-1 rounded"
              >
                Rechazar
              </button>
            </div>
          </div>
        )}

        {swarmLoading && (
          <div className="flex items-center justify-center py-4">
            <RefreshCw className="w-6 h-6 animate-spin text-slate-400" />
          </div>
        )}

        {swarmError && !sidecarDown && (
          <div className="p-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <p className="text-sm text-yellow-800 dark:text-yellow-200">
              Error: {swarmError}
            </p>
          </div>
        )}
      </div>

      {showPanel && (
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
          <h3 className="font-medium text-slate-900 dark:text-white mb-4">
            Panel de Swarm AI
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
            El panel completo de Swarm AI está en desarrollo. 
            Próximamente podrás ver todas las decisiones, configurar la autonomía, 
            y analizar el comportamiento de la IA.
          </p>
          <div className="p-4 bg-slate-50 dark:bg-slate-700 rounded-lg">
            <div className="flex items-center gap-3">
              <Brain className="w-5 h-5 text-slate-600 dark:text-slate-400" />
              <div>
                <h4 className="font-medium text-slate-900 dark:text-white">
                  Funcionalidades en desarrollo
                </h4>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Historial de decisiones, configuración de autonomía, análisis de patrones
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}