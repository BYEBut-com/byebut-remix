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

import { useState } from 'react';
import { motion } from 'motion/react';
import {
  Users,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  HeartHandshake,
  ArrowUpRight,
} from 'lucide-react';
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

export default function OrganizationSynchronyPanel() {
  const { config } = useContextTheme();
  const term = config.terminology;
  const { palette } = config.option;

  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'completed'>('all');

  // Dynamic goals by context
  const goalsByContext: Record<string, SharedGoal[]> = {
    corporate: [
      {
        id: '1',
        title: 'Viernes sin reuniones después de las 15h',
        category: 'Descanso mental',
        current: 85,
        target: 100,
        unit: '% adhesión',
        completed: false,
      },
      {
        id: '2',
        title: 'Pausas activas coordinadas',
        category: 'Energía',
        current: 140,
        target: 150,
        unit: 'sesiones',
        completed: false,
      },
      {
        id: '3',
        title: 'Desconexión digital tras jornada',
        category: 'Equilibrio',
        current: 92,
        target: 90,
        unit: '% meta',
        completed: true,
      },
    ],
    school: [
      {
        id: '1',
        title: 'Bloque de estudio sin distracciones',
        category: 'Enfoque',
        current: 4,
        target: 5,
        unit: 'días',
        completed: false,
      },
      {
        id: '2',
        title: 'Lectura colectiva semanal',
        category: 'Aprendizaje',
        current: 320,
        target: 400,
        unit: 'minutos',
        completed: false,
      },
      {
        id: '3',
        title: 'Pausas al aire libre',
        category: 'Salud',
        current: 5,
        target: 5,
        unit: 'días',
        completed: true,
      },
    ],
    family: [
      {
        id: '1',
        title: 'Cenas sin dispositivos',
        category: 'Conexión',
        current: 6,
        target: 7,
        unit: 'días',
        completed: false,
      },
      {
        id: '2',
        title: 'Paseo o deporte en familia',
        category: 'Actividad',
        current: 3,
        target: 3,
        unit: 'veces',
        completed: true,
      },
      {
        id: '3',
        title: 'Noche de juegos y desconexión',
        category: 'Convivencia',
        current: 1,
        target: 2,
        unit: 'sesiones',
        completed: false,
      },
    ],
    other: [
      {
        id: '1',
        title: 'Horas de descanso cumplidas',
        category: 'Bienestar',
        current: 7.5,
        target: 8,
        unit: 'hrs prom.',
        completed: false,
      },
      {
        id: '2',
        title: 'Pausas de hidratación y estiramiento',
        category: 'Cuerpo',
        current: 18,
        target: 20,
        unit: 'veces',
        completed: false,
      },
      {
        id: '3',
        title: 'Desconexión antes de dormir',
        category: 'Sueño',
        current: 7,
        target: 7,
        unit: 'días',
        completed: true,
      },
    ],
  };

  const goals = goalsByContext[config.type] || goalsByContext.corporate;

  const filteredGoals = goals.filter((g) => {
    if (activeFilter === 'active') return !g.completed;
    if (activeFilter === 'completed') return g.completed;
    return true;
  });

  const synchronyRate = 88; // 88% collective synchrony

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

        {/* Synchrony badge */}
        <div className="flex items-center gap-3 bg-slate-800/80 border border-slate-700/60 rounded-2xl px-4 py-2.5">
          <div className="relative flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-amber-400 animate-pulse" />
          </div>
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-bold text-white">{synchronyRate}%</span>
              <span className="text-xs text-emerald-400 font-semibold">En sincronía</span>
            </div>
            <p className="text-[11px] text-slate-400">Nivel de bienestar compartido</p>
          </div>
        </div>
      </div>

      {/* Synchrony Highlights Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <div className="bg-slate-800/40 border border-slate-700/50 rounded-2xl p-4 flex items-center gap-3">
          <div className="p-3 rounded-xl bg-blue-500/10 text-blue-400">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-400">Ambiente armónico</p>
            <p className="text-white font-bold text-base">Saludable y activo</p>
          </div>
        </div>

        <div className="bg-slate-800/40 border border-slate-700/50 rounded-2xl p-4 flex items-center gap-3">
          <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-400">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-400">Metas alcanzadas</p>
            <p className="text-white font-bold text-base">4 de 5 este mes</p>
          </div>
        </div>

        <div className="bg-slate-800/40 border border-slate-700/50 rounded-2xl p-4 flex items-center gap-3">
          <div className="p-3 rounded-xl bg-purple-500/10 text-purple-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-400">Privacidad y respeto</p>
            <p className="text-white font-bold text-base">100% no invasivo</p>
          </div>
        </div>
      </div>

      {/* Shared Goals Section */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h4 className="text-sm font-bold text-slate-200 uppercase tracking-wider">
            Objetivos Compartidos
          </h4>
          <div className="flex gap-1 bg-slate-800/80 p-1 rounded-xl">
            {(['all', 'active', 'completed'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setActiveFilter(f)}
                className={`px-3 py-1 text-xs rounded-lg font-medium transition-all ${
                  activeFilter === f
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f === 'all' ? 'Todos' : f === 'active' ? 'En curso' : 'Logrados'}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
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
