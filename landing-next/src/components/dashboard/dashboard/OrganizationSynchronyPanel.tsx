'use client';

/**
 * OrganizationSynchronyPanel — Sincronía y Conexión Universal
 *
 * Visualización del bienestar colectivo:
 * - Círculo de sincronía animado
 * - Objetivos compartidos del equipo/organización/familia/escuela
 * - Métricas no invasivas de colaboración y descanso colectivo
 * - Copywriting inspirador sin tecnicismos
 */

import { motion } from 'motion/react';
import { Users, Sparkles } from 'lucide-react';
import { useContextTheme } from '@/contexts/context-theme';

interface SharedGoal {
  id: string;
  title: string;
  category: string;
  current: number;
  target: number;
  unit: string;
  completed: boolean;
}

// TODO(backend): no existe endpoint de objetivos compartidos del equipo.
// El panel muestra estado vacío honesto hasta que haya una API real —
// antes servía metas y métricas 100% inventadas.
export default function OrganizationSynchronyPanel() {
  const { config } = useContextTheme();
  const term = config.terminology;
  const { palette } = config.option;

  const goals: SharedGoal[] = [];

  const filteredGoals = goals;

  return (
    <div
      className="rounded-3xl p-6 md:p-8"
      style={{
        background: 'linear-gradient(135deg, rgba(15,23,42,0.92) 0%, rgba(30,41,59,0.92) 100%)',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Users className="w-5 h-5" style={{ color: palette.primary }} />
            <h3 className="text-xl font-bold text-white">{term.teamTitle}</h3>
          </div>
          <p className="text-slate-400 text-sm">
            {term.impactTitle} — Creando hábitos saludables en conjunto
          </p>
        </div>

        {/* Synchrony badge — sin métrica real todavía */}
        <div className="flex items-center gap-3 bg-slate-800/80 border border-slate-700/60 rounded-2xl px-4 py-2.5">
          <div className="relative flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-slate-500" />
          </div>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-bold text-slate-400">—</span>
              <span className="text-xs text-slate-500 font-semibold">Sin datos</span>
            </div>
            <p className="text-[11px] text-slate-500">Nivel de bienestar compartido</p>
          </div>
        </div>
      </div>

      {/* Shared Goals Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
            Objetivos Compartidos
          </h4>
        </div>

        <div className="space-y-3">
          {filteredGoals.length === 0 && (
            <div className="bg-slate-800/40 border border-slate-700/50 rounded-2xl p-6 text-center">
              <Users className="w-8 h-8 text-slate-600 mx-auto mb-2" />
              <p className="text-sm text-slate-400">
                Todavía no hay objetivos compartidos configurados para este equipo.
              </p>
            </div>
          )}
          {filteredGoals.map((goal, idx) => {
            const percentage = Math.min(100, Math.round((goal.current / goal.target) * 100));
            return (
              <motion.div
                key={goal.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="bg-slate-800/50 hover:bg-slate-800/80 transition-all border border-slate-700/60 rounded-2xl p-4"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-700/60 text-slate-300">
                      {goal.category}
                    </span>
                    <p className="text-sm font-semibold text-white">{goal.title}</p>
                  </div>
                  <span className="text-xs font-bold text-slate-300">
                    {goal.current} / {goal.target} {goal.unit}
                  </span>
                </div>

                <div className="h-2 w-full bg-slate-900 rounded-full overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{
                      background: goal.completed
                        ? 'linear-gradient(90deg, #10b981, #059669)'
                        : `linear-gradient(90deg, ${palette.primary}, ${palette.accent})`,
                    }}
                    initial={{ width: 0 }}
                    animate={{ width: `${percentage}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                  />
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
