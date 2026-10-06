'use client';

/**
 * HabitsProgressVisual — Visualización de Hábitos Premium
 *
 * Panel de progreso con:
 * - Mapa de calor tipo GitHub (últimos 35 días)
 * - Barras de racha por hábito con animación fill
 * - Celebración al completar milestones (7/14/30 días)
 * - Progreso semanal en gráfico de área suave
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 05:51:23 UTC
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, Flame, Trophy, TrendingUp, Calendar } from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useContextTheme } from '@/contexts/context-theme';

// Constants
const HEATMAP_DAYS = 35;
const MILESTONES = [7, 14, 30] as const;

interface HabitEntry {
  id: string;
  name: string;
  icon: string;
  streak: number;
  completedDays: boolean[];
  color: string;
}

interface WeeklyData {
  day: string;
  progreso: number;
  objetivo: number;
}

interface HabitsProgressVisualProps {
  habits?: HabitEntry[];
  weeklyData?: WeeklyData[];
}

// ── Demo data generator ────────────────────────────────────────────────────────
function generateDemoHabits(contextType: string): HabitEntry[] {
  const habitsByContext: Record<string, HabitEntry[]> = {
    corporate: [
      {
        id: '1',
        name: 'Descanso activo',
        icon: '🧘',
        streak: 12,
        color: '#3B82F6',
        completedDays: Array.from({ length: 35 }, (_, i) => i % 3 !== 0 && Math.random() > 0.2),
      },
      {
        id: '2',
        name: 'Hidratación',
        icon: '💧',
        streak: 7,
        color: '#06B6D4',
        completedDays: Array.from({ length: 35 }, (_, i) => Math.random() > 0.3),
      },
      {
        id: '3',
        name: 'Sin reuniones al mediodía',
        icon: '🍃',
        streak: 5,
        color: '#10B981',
        completedDays: Array.from({ length: 35 }, (_, i) => Math.random() > 0.4),
      },
      {
        id: '4',
        name: 'Pausa digital',
        icon: '📵',
        streak: 18,
        color: '#8B5CF6',
        completedDays: Array.from({ length: 35 }, (_, i) => i % 4 !== 0),
      },
    ],
    school: [
      {
        id: '1',
        name: 'Pausa de enfoque',
        icon: '🧠',
        streak: 9,
        color: '#10B981',
        completedDays: Array.from({ length: 35 }, () => Math.random() > 0.25),
      },
      {
        id: '2',
        name: 'Lectura diaria',
        icon: '📚',
        streak: 14,
        color: '#F59E0B',
        completedDays: Array.from({ length: 35 }, () => Math.random() > 0.2),
      },
      {
        id: '3',
        name: 'Tiempo sin pantalla',
        icon: '🌿',
        streak: 6,
        color: '#06B6D4',
        completedDays: Array.from({ length: 35 }, () => Math.random() > 0.35),
      },
    ],
    family: [
      {
        id: '1',
        name: 'Cena familiar',
        icon: '🍽️',
        streak: 21,
        color: '#F97316',
        completedDays: Array.from({ length: 35 }, (_, i) => i % 7 < 5),
      },
      {
        id: '2',
        name: 'Tiempo sin pantallas',
        icon: '📵',
        streak: 8,
        color: '#EC4899',
        completedDays: Array.from({ length: 35 }, () => Math.random() > 0.3),
      },
      {
        id: '3',
        name: 'Actividad física',
        icon: '🏃',
        streak: 5,
        color: '#10B981',
        completedDays: Array.from({ length: 35 }, () => Math.random() > 0.4),
      },
    ],
    other: [
      {
        id: '1',
        name: 'Meditación',
        icon: '🧘',
        streak: 15,
        color: '#8B5CF6',
        completedDays: Array.from({ length: 35 }, () => Math.random() > 0.2),
      },
      {
        id: '2',
        name: 'Ejercicio',
        icon: '💪',
        streak: 7,
        color: '#06B6D4',
        completedDays: Array.from({ length: 35 }, () => Math.random() > 0.3),
      },
    ],
  };
  return habitsByContext[contextType] || habitsByContext.other;
}

function generateWeeklyData() {
  const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  return days.map((day) => ({
    day,
    progreso: Math.round(40 + Math.random() * 55),
    objetivo: 80,
  }));
}

// ── Heatmap Cell ───────────────────────────────────────────────────────────────
function HeatmapCell({ active, color, delay }: { active: boolean; color: string; delay: number }) {
  return (
    <motion.div
      initial={{ scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ delay, duration: 0.2 }}
      className="w-3 h-3 rounded-sm"
      style={{
        background: active ? color : 'rgba(255,255,255,0.08)',
        boxShadow: active ? `0 0 4px ${color}60` : 'none',
      }}
    />
  );
}

// ── Milestone Badge ────────────────────────────────────────────────────────────
function MilestoneBadge({ streak }: { streak: number }) {
  if (streak >= 30)
    return (
      <span
        className="text-xs px-2 py-0.5 rounded-full font-bold"
        style={{ background: 'rgba(251,191,36,0.2)', color: '#fbbf24' }}
      >
        🏆 30 días
      </span>
    );
  if (streak >= 14)
    return (
      <span
        className="text-xs px-2 py-0.5 rounded-full font-bold"
        style={{ background: 'rgba(139,92,246,0.2)', color: '#a78bfa' }}
      >
        ⭐ 14 días
      </span>
    );
  if (streak >= 7)
    return (
      <span
        className="text-xs px-2 py-0.5 rounded-full font-bold"
        style={{ background: 'rgba(16,185,129,0.2)', color: '#34d399' }}
      >
        🔥 7 días
      </span>
    );
  return null;
}

// ── Custom Tooltip ─────────────────────────────────────────────────────────────
function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-3 text-xs">
      <p className="text-slate-400 mb-1">{label}</p>
      <p className="text-white font-bold">{payload[0]?.value}% completado</p>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function HabitsProgressVisual({ habits, weeklyData }: HabitsProgressVisualProps) {
  const { config } = useContextTheme();
  const [activeTab, setActiveTab] = useState<'habits' | 'chart'>('habits');
  const [celebrationHabit, setCelebrationHabit] = useState<string | null>(null);

  const displayHabits = habits || generateDemoHabits(config.type);
  const displayWeeklyData = weeklyData || generateWeeklyData();

  const handleHabitClick = (habitId: string, streak: number) => {
    if (streak >= 7) {
      setCelebrationHabit(habitId);
      setTimeout(() => setCelebrationHabit(null), 2000);
    }
  };

  return (
    <div
      className="rounded-3xl overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, rgba(15,23,42,0.95), rgba(30,41,59,0.95))',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      {/* Header */}
      <div className="p-6 pb-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Calendar className="w-5 h-5" style={{ color: config.option.palette.primary }} />
              {config.terminology.progressTitle}
            </h3>
            <p className="text-slate-400 text-xs mt-0.5">Últimos 35 días de constancia</p>
          </div>
          {/* Tab toggle */}
          <div className="flex items-center gap-1 bg-slate-800/80 rounded-xl p-1">
            {(['habits', 'chart'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                style={{
                  background: activeTab === tab ? config.option.palette.primary : 'transparent',
                  color: activeTab === tab ? 'white' : 'rgb(148,163,184)',
                }}
              >
                {tab === 'habits' ? 'Hábitos' : 'Gráfico'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <AnimatePresence mode="wait">
        {activeTab === 'habits' ? (
          <motion.div
            key="habits"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            transition={{ duration: 0.25 }}
            className="px-6 pb-6 space-y-5"
          >
            {displayHabits.map((habit, habitIndex) => {
              const isCelebrating = celebrationHabit === habit.id;
              return (
                <motion.div
                  key={habit.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: habitIndex * 0.08 }}
                  onClick={() => handleHabitClick(habit.id, habit.streak)}
                  className="cursor-pointer"
                >
                  {/* Habit header */}
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{habit.icon}</span>
                      <span className="text-sm font-medium text-white">{habit.name}</span>
                      <MilestoneBadge streak={habit.streak} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-orange-400" />
                      <span className="text-sm font-bold text-white">{habit.streak}</span>
                      <span className="text-xs text-slate-500">días</span>
                    </div>
                  </div>

                  {/* Heatmap */}
                  <div
                    className="grid gap-1"
                    style={{ gridTemplateColumns: 'repeat(35, minmax(0, 1fr))' }}
                  >
                    {habit.completedDays.map((active, dayIndex) => (
                      <HeatmapCell
                        key={dayIndex}
                        active={active}
                        color={habit.color}
                        delay={habitIndex * 0.02 + dayIndex * 0.005}
                      />
                    ))}
                  </div>

                  {/* Celebration overlay */}
                  <AnimatePresence>
                    {isCelebrating && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 1.1 }}
                        className="mt-2 flex items-center gap-2 text-xs font-bold rounded-lg px-3 py-2"
                        style={{ background: `${habit.color}20`, color: habit.color }}
                      >
                        <Trophy className="w-3.5 h-3.5" />¡{habit.streak} días de constancia! Sigue
                        así 🎉
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key="chart"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.25 }}
            className="px-6 pb-6"
          >
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4" style={{ color: config.option.palette.primary }} />
              <span className="text-sm text-slate-300">Tu progreso semanal</span>
            </div>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={displayWeeklyData}>
                <defs>
                  <linearGradient id="progressGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={config.option.palette.primary} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={config.option.palette.primary} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis
                  dataKey="day"
                  tick={{ fill: 'rgb(148,163,184)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'rgb(148,163,184)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, 100]}
                />
                <Tooltip content={<CustomTooltip />} />
                <Area
                  type="monotone"
                  dataKey="objetivo"
                  stroke="rgba(255,255,255,0.1)"
                  strokeDasharray="4 4"
                  fill="none"
                  strokeWidth={1}
                />
                <Area
                  type="monotone"
                  dataKey="progreso"
                  stroke={config.option.palette.primary}
                  fill="url(#progressGradient)"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: config.option.palette.primary }}
                />
              </AreaChart>
            </ResponsiveContainer>
            <p className="text-center text-xs text-slate-500 mt-2">
              La línea punteada indica tu objetivo. ¡Sigue subiendo! 🚀
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
