/**
 * ActivitySection - Registro de actividad y eventos
 * Extraído de AllDashboard.tsx para simplificar la arquitectura
 */

import { RefreshCw, Activity, Clock, CheckCircle, AlertTriangle, Info } from 'lucide-react';
import ActivityLogSection from './ActivityLogSection';
import { SwarmDecision } from '@/types/dashboard';

interface ActivityLog {
  id: string | number;
  text: string;
  time: string;
  type: 'alert' | 'success' | 'info';
}

interface ActivitySectionProps {
  latestDecision: SwarmDecision | null;
  loading?: boolean;
  onRefresh?: () => void;
}

export default function ActivitySection({
  latestDecision,
  loading = false,
  onRefresh,
}: ActivitySectionProps) {
  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-slate-400" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Actividad Reciente
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Registro de eventos y cambios
          </p>
        </div>
        <button
          onClick={onRefresh}
          className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
          title="Actualizar"
        >
          <RefreshCw className="w-4 h-4 text-slate-600 dark:text-slate-400" />
        </button>
      </div>

      {!latestDecision ? (
        <div className="text-center py-8">
          <Activity className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <p className="text-slate-600 dark:text-slate-400">
            No hay actividad reciente
          </p>
        </div>
      ) : (
        <ActivityLogSection latestDecision={latestDecision} />
      )}

      {/* Resumen de actividad */}
      <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
        <h3 className="font-medium text-slate-900 dark:text-white mb-4">
          Resumen de Swarm AI
        </h3>
        <div className="grid grid-cols-3 gap-4">
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
            <div className="p-2 bg-green-100 dark:bg-green-900/20 rounded-lg">
              <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400" />
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900 dark:text-white">
                {latestDecision?.was_executed ? 1 : 0}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Ejecutados
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
            <div className="p-2 bg-red-100 dark:bg-red-900/20 rounded-lg">
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900 dark:text-white">
                {latestDecision?.pending_approval ? 1 : 0}
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Pendientes
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
            <div className="p-2 bg-blue-100 dark:bg-blue-900/20 rounded-lg">
              <Info className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900 dark:text-white">
                {latestDecision?.confidence ? Math.round(latestDecision.confidence * 100) : 0}%
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Confianza
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}