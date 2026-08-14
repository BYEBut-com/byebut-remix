/**
 * ChildrenSection - Gestión de perfiles de hijos y enforcement
 * Extraído de AllDashboard.tsx para simplificar la arquitectura
 */

import { useState } from 'react';
import { Plus, RefreshCw, User, Clock, AlertTriangle } from 'lucide-react';
import { childDevicesApi, screenTimeApi, type ChildDevice } from '@/lib/api';
import ChildCard from './ChildCard';
import { EmptyDevicesState } from '@/components/ui/EmptyState';
import { FamilyChild, SwarmDecision } from '@/types/dashboard';

interface ChildrenSectionProps {
  children: FamilyChild[];
  loading: boolean;
  error: string | null;
  latestDecision?: SwarmDecision | null;
  pausingDeviceId?: string | number | null;
  hoveredCard?: string | null;
  formatMinutes?: (m: number) => string;
  formatTimeAgo?: (s: number) => string;
  toggleChildStatus?: (childId: string | number) => void;
  setHoveredCard?: (cardId: string | null) => void;
  onAddChild: () => void;
  onRetry: () => Promise<void>;
}

export default function ChildrenSection({
  children,
  loading,
  error,
  latestDecision,
  pausingDeviceId,
  hoveredCard,
  formatMinutes,
  formatTimeAgo,
  toggleChildStatus,
  setHoveredCard,
  onAddChild,
  onRetry,
}: ChildrenSectionProps) {
  const [showRules, setShowRules] = useState(false);

  if (loading) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-slate-400" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="text-center py-8 text-red-500">
          <AlertTriangle className="w-12 h-12 mx-auto mb-3" />
          <p>Error: {error}</p>
          <button
            onClick={onRetry}
            className="mt-3 text-sm text-blue-600 hover:text-blue-800"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  if (children.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <EmptyDevicesState
          onAddChild={onAddChild}
        />
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Perfiles Familiares
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Gestiona los perfiles y reglas de tus hijos
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onRetry}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
            title="Actualizar"
          >
            <RefreshCw className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          </button>
          <button
            onClick={() => setShowRules(!showRules)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
            title="Reglas"
          >
            <Clock className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          </button>
          <button
            onClick={onAddChild}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Añadir</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {children.map((child, index) => {
          const isLockDecisionForDevice = latestDecision && 
            latestDecision.action_proposed?.toLowerCase().includes('lock_device') &&
            latestDecision.action_proposed?.toLowerCase().includes(child.deviceId?.toLowerCase() || '');
          
          const swarmExplanation = isLockDecisionForDevice 
            ? latestDecision.explanation?.summary 
            : undefined;

          return (
            <ChildCard
              key={child.id}
              child={child}
              formatMinutes={formatMinutes || ((m: number) => `${m}m`)}
              formatTimeAgo={formatTimeAgo || ((s: number) => `${s}s`)}
              isPausing={pausingDeviceId === child.id}
              onToggleStatus={() => toggleChildStatus?.(child.id)}
              isHovered={hoveredCard === String(child.id)}
              onHover={() => setHoveredCard?.(String(child.id))}
              onLeave={() => setHoveredCard?.(null)}
              swarmDecisionExplanation={swarmExplanation}
            />
          );
        })}
      </div>

      {showRules && (
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700">
          <h3 className="font-medium text-slate-900 dark:text-white mb-4">
            Resumen de Reglas Activas
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-slate-50 dark:bg-slate-700 rounded-lg">
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {children.filter(c => c.status === 'paused').length}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-400">
                Con enforcement pausado
              </div>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-700 rounded-lg">
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {children.filter(c => c.curfew_enabled).length}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-400">
                Con horario de descanso
              </div>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-700 rounded-lg">
              <div className="text-2xl font-bold text-slate-900 dark:text-white">
                {children.filter(c => c.app_limits_enabled).length}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-400">
                Con límites de apps
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}