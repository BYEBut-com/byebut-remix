/**
 * SwarmAIDashboard - Dashboard para visualizar decisiones AI en tiempo real
 *
 * Muestra decisiones del Swarm AI con sistema de aprobación humano
 * Insights AI en tiempo real
 * Control de nivel de autonomía
 */

import { useState } from 'react';
import {
  Brain,
  Sparkles,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Loader2,
  Wifi,
  WifiOff,
  Zap,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useSwarmAIReal } from '../../../hooks/hooks/useSwarmAIReal';
import { motion, AnimatePresence } from 'motion/react';

interface SwarmAIDashboardProps {
  tenantId?: string;
}

export function SwarmAIDashboard({ tenantId }: SwarmAIDashboardProps) {
  const {
    decisions,
    autonomyLevel,
    aiInsights,
    connected,
    connecting,
    error,
    pendingApprovals,
    approveDecision,
    rejectDecision,
    requestDecision,
    setAutonomyLevel,
  } = useSwarmAIReal(tenantId);

  const [showInsights, setShowInsights] = useState(true);
  const [selectedDecision, setSelectedDecision] = useState<string | null>(null);

  const autonomyLevels = [
    {
      value: 'manual',
      label: 'Manual',
      description: 'Todas las decisiones requieren aprobación humana',
    },
    {
      value: 'assisted',
      label: 'Asistido',
      description: 'AI sugiere, humano aprueba decisiones importantes',
    },
    {
      value: 'autonomous',
      label: 'Autónomo',
      description: 'AI ejecuta decisiones con alta confianza automáticamente',
    },
    { value: 'shadow', label: 'Sombra', description: 'AI observa y aprende sin intervenir' },
  ] as const;

  return (
    <div className="bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 rounded-2xl p-6 text-white min-h-[600px]">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Brain className="w-8 h-8 text-purple-400" />
            <Sparkles className="w-4 h-4 text-yellow-400 absolute -top-1 -right-1 animate-pulse" />
          </div>
          <div>
            <h2 className="text-xl font-bold">Swarm AI Dashboard</h2>
            <p className="text-sm text-gray-400">Inteligencia Artificial Multi-Agente</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Connection Status */}
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-sm ${
              connected ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'
            }`}
          >
            {connected ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            {connecting ? 'Conectando...' : connected ? 'Conectado' : 'Desconectado'}
          </div>

          {/* Autonomy Level Selector */}
          <select
            value={autonomyLevel}
            onChange={(e) => setAutonomyLevel(e.target.value as any)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm"
          >
            {autonomyLevels.map((level) => (
              <option key={level.value} value={level.value}>
                {level.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="bg-red-500/20 border border-red-500/50 rounded-lg p-4 mb-4 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* Stats Row */}
      <div className="grid grid-cols-4 gap-4 mb-6">
        <div className="bg-slate-800/50 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Brain className="w-4 h-4 text-purple-400" />
            <span className="text-sm text-gray-400">Decisiones</span>
          </div>
          <div className="text-2xl font-bold">{decisions.length}</div>
        </div>

        <div className="bg-slate-800/50 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Target className="w-4 h-4 text-yellow-400" />
            <span className="text-sm text-gray-400">Pendientes</span>
          </div>
          <div className="text-2xl font-bold">{pendingApprovals.length}</div>
        </div>

        <div className="bg-slate-800/50 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-4 h-4 text-blue-400" />
            <span className="text-sm text-gray-400">Insights</span>
          </div>
          <div className="text-2xl font-bold">{aiInsights.length}</div>
        </div>

        <div className="bg-slate-800/50 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-green-400" />
            <span className="text-sm text-gray-400">Confianza</span>
          </div>
          <div className="text-2xl font-bold">
            {decisions.length > 0
              ? `${Math.round((decisions.reduce((sum, d) => sum + d.confidence, 0) / decisions.length) * 100)}%`
              : '-'}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-2 gap-6">
        {/* Pending Approvals */}
        <div>
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-yellow-400" />
            Aprobaciones Pendientes
          </h3>

          <div className="space-y-3">
            <AnimatePresence>
              {pendingApprovals.length === 0 ? (
                <div className="bg-slate-800/30 rounded-lg p-6 text-center text-gray-400">
                  <CheckCircle className="w-8 h-8 mx-auto mb-2 text-green-400" />
                  <p>No hay aprobaciones pendientes</p>
                </div>
              ) : (
                pendingApprovals.map((decision) => (
                  <motion.div
                    key={decision.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className={`bg-slate-800/50 rounded-lg p-4 border-l-4 ${
                      decision.confidence > 0.8
                        ? 'border-green-500'
                        : decision.confidence > 0.6
                          ? 'border-yellow-500'
                          : 'border-red-500'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <p className="font-medium mb-1">{decision.decision}</p>
                        {decision.explanation && (
                          <p className="text-sm text-gray-400">{decision.explanation.summary}</p>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-purple-400">
                          {Math.round(decision.confidence * 100)}%
                        </div>
                        <div className="text-xs text-gray-500">confianza</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mt-3">
                      <button
                        onClick={() => approveDecision(decision.id)}
                        className="flex-1 bg-green-500/20 hover:bg-green-500/30 text-green-400 rounded-lg py-2 px-3 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                      >
                        <CheckCircle className="w-4 h-4" />
                        Aprobar
                      </button>
                      <button
                        onClick={() => rejectDecision(decision.id)}
                        className="flex-1 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg py-2 px-3 text-sm font-medium transition-colors flex items-center justify-center gap-2"
                      >
                        <XCircle className="w-4 h-4" />
                        Rechazar
                      </button>
                    </div>
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* AI Insights */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-400" />
              Insights AI
            </h3>
            <button
              onClick={() => setShowInsights(!showInsights)}
              className="text-sm text-gray-400 hover:text-white transition-colors"
            >
              {showInsights ? 'Ocultar' : 'Mostrar'}
            </button>
          </div>

          {showInsights && (
            <div className="space-y-3">
              <AnimatePresence>
                {aiInsights.length === 0 ? (
                  <div className="bg-slate-800/30 rounded-lg p-6 text-center text-gray-400">
                    <Zap className="w-8 h-8 mx-auto mb-2 text-yellow-400" />
                    <p>Esperando insights del AI...</p>
                  </div>
                ) : (
                  aiInsights.slice(0, 5).map((insight) => (
                    <motion.div
                      key={insight.id}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className={`bg-slate-800/50 rounded-lg p-4 border-l-4 ${
                        insight.severity === 'critical'
                          ? 'border-red-500'
                          : insight.severity === 'high'
                            ? 'border-orange-500'
                            : insight.severity === 'medium'
                              ? 'border-yellow-500'
                              : 'border-green-500'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {insight.severity === 'critical' && (
                          <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
                        )}
                        {insight.severity === 'high' && (
                          <AlertTriangle className="w-5 h-5 text-orange-400 flex-shrink-0" />
                        )}
                        {insight.severity === 'medium' && (
                          <AlertTriangle className="w-5 h-5 text-yellow-400 flex-shrink-0" />
                        )}
                        {insight.severity === 'low' && (
                          <Sparkles className="w-5 h-5 text-green-400 flex-shrink-0" />
                        )}

                        <div className="flex-1">
                          <p className="font-medium mb-1">{insight.title}</p>
                          <p className="text-sm text-gray-400 mb-2">{insight.description}</p>

                          {insight.suggestedActions && insight.suggestedActions.length > 0 && (
                            <div className="mt-2">
                              <p className="text-xs text-gray-500 mb-1">Acciones sugeridas:</p>
                              <ul className="text-xs text-gray-400 list-disc list-inside">
                                {insight.suggestedActions.map((action, i) => (
                                  <li key={i}>{action}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        <div className="text-right">
                          <div className="text-sm font-medium text-blue-400">
                            {Math.round(insight.confidence * 100)}%
                          </div>
                          <div className="text-xs text-gray-500">confianza</div>
                        </div>
                      </div>
                    </motion.div>
                  ))
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      {/* Recent Decisions */}
      <div className="mt-6">
        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Brain className="w-5 h-5 text-purple-400" />
          Decisiones Recientes
        </h3>

        <div className="bg-slate-800/30 rounded-lg overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="text-left text-sm text-gray-400 border-b border-slate-700">
                <th className="p-3">Decisión</th>
                <th className="p-3">Confianza</th>
                <th className="p-3">Estado</th>
                <th className="p-3">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {decisions.slice(0, 10).map((decision) => (
                <tr
                  key={decision.id}
                  className="border-b border-slate-700/50 hover:bg-slate-700/30"
                >
                  <td className="p-3">{decision.decision}</td>
                  <td className="p-3">
                    <span
                      className={`${
                        decision.confidence > 0.8
                          ? 'text-green-400'
                          : decision.confidence > 0.6
                            ? 'text-yellow-400'
                            : 'text-red-400'
                      }`}
                    >
                      {Math.round(decision.confidence * 100)}%
                    </span>
                  </td>
                  <td className="p-3">
                    {decision.approved ? (
                      <span className="text-green-400 flex items-center gap-1">
                        <CheckCircle className="w-4 h-4" /> Aprobada
                      </span>
                    ) : decision.pending_approval ? (
                      <span className="text-yellow-400 flex items-center gap-1">
                        <Target className="w-4 h-4" /> Pendiente
                      </span>
                    ) : (
                      <span className="text-red-400 flex items-center gap-1">
                        <XCircle className="w-4 h-4" /> Rechazada
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-sm text-gray-400">
                    {new Date(decision.timestamp).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
