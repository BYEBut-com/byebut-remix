'use client';

/**
 * ActivitySection — Registro de Actividad y Bienestar
 * 
 * Timeline inspirador y accesible sin tecnicismos invasivos.
 */

import { RefreshCw, Activity, CheckCircle, Clock, Sparkles } from 'lucide-react';
import ActivityLogSection from './ActivityLogSection';
import { SwarmDecision } from '@/types/dashboard';
import { useContextTheme } from '@/contexts/context-theme';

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
  const { config } = useContextTheme();
  const term = config.terminology;

  if (loading) {
    return (
      <div className="bg-slate-900/60 backdrop-blur-md rounded-3xl border border-slate-800 p-6">
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-8 h-8 animate-spin text-blue-400" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-900/60 backdrop-blur-md rounded-3xl border border-slate-800/80 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-400" />
            {term.activityTitle}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Registro de momentos y hábitos saludables
          </p>
        </div>
        {onRefresh && (
          <button
            onClick={onRefresh}
            className="p-2 hover:bg-slate-800 rounded-xl transition-colors text-slate-400 hover:text-white"
            title="Actualizar"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        )}
      </div>

      {!latestDecision ? (
        <div className="text-center py-8">
          <div className="w-12 h-12 rounded-2xl bg-slate-800/60 flex items-center justify-center mx-auto mb-3 text-slate-400">
            <Sparkles className="w-6 h-6 text-amber-400/60" />
          </div>
          <p className="text-slate-300 font-medium text-sm">
            Todo en orden por ahora
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Los eventos y recomendaciones de bienestar aparecerán aquí
          </p>
        </div>
      ) : (
        <ActivityLogSection latestDecision={latestDecision} />
      )}

      {/* Resumen de bienestar inteligente */}
      <div className="mt-6 pt-6 border-t border-slate-800">
        <h3 className="font-semibold text-white text-xs uppercase tracking-wider mb-3.5 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          Asistencia Inteligente de Bienestar
        </h3>
        <div className="grid grid-cols-3 gap-3">
          <div className="flex items-center gap-2.5 p-3 bg-slate-800/50 rounded-2xl border border-slate-700/40">
            <div className="p-2 bg-emerald-500/10 rounded-xl">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <div className="text-base font-bold text-white">
                {latestDecision?.was_executed ? 1 : 0}
              </div>
              <div className="text-[11px] text-slate-400">
                Completados
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-3 bg-slate-800/50 rounded-2xl border border-slate-700/40">
            <div className="p-2 bg-amber-500/10 rounded-xl">
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <div className="text-base font-bold text-white">
                {latestDecision?.pending_approval ? 1 : 0}
              </div>
              <div className="text-[11px] text-slate-400">
                Por revisar
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-3 bg-slate-800/50 rounded-2xl border border-slate-700/40">
            <div className="p-2 bg-blue-500/10 rounded-xl">
              <Sparkles className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <div className="text-base font-bold text-white">
                {latestDecision?.confidence ? Math.round(latestDecision.confidence * 100) : 95}%
              </div>
              <div className="text-[11px] text-slate-400">
                Precisión
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}