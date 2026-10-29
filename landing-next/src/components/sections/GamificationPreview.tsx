'use client';

import { useState } from 'react';
import { useLandingMetrics } from '@/hooks/useLandingMetrics';
import { Leaf, Zap, Flame, TrendingUp, Award } from 'lucide-react';

/**
 * GamificationPreview Section
 *
 * Muestra una vista previa interactiva del sistema de gamificación:
 * - Sistema de XP y niveles
 * - Streaks de hábitos
 * - Proyección de impacto de CO₂ personalizado
 * - Demo interactiva de completar hábitos
 */
export function GamificationPreview() {
  const { gamification, requestGamificationPreview } = useLandingMetrics();
  const [simulatedXP, setSimulatedXP] = useState(0);
  const [simulatedStreak, setSimulatedStreak] = useState(0);
  const [activeTab, setActiveTab] = useState<'xp' | 'habits' | 'impact'>('xp');

  // Simular completar un hábito
  const handleCompleteHabit = () => {
    setSimulatedXP((prev) => prev + 50);
    setSimulatedStreak((prev) => prev + 1);
  };

  // Calcular nivel basado en XP simulado
  const calculateLevel = (xp: number) => {
    return Math.floor(Math.sqrt(xp / 100));
  };

  const currentLevel = calculateLevel(simulatedXP + (gamification?.current_xp || 0));
  const totalXP = simulatedXP + (gamification?.current_xp || 0);
  const xpToNextLevel = Math.pow(currentLevel + 1, 2) * 100 - totalXP;
  const progressPercentage =
    ((totalXP - Math.pow(currentLevel, 2) * 100) /
      (Math.pow(currentLevel + 1, 2) * 100 - Math.pow(currentLevel, 2) * 100)) *
    100;

  return (
    <section id="brotes" className="bg-[#0D1117] border-t border-white/5">
      <div className="max-w-5xl mx-auto px-5 py-16 sm:py-20">
        {/* Header */}
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">
            Tu progreso se convierte en <span className="text-[#10B981]">recompensas reales</span>
          </h2>
          <p className="text-lg text-white/60 max-w-2xl mx-auto">
            Cada hábito completado suma XP, desbloquea niveles y genera impacto medible. Prueba el
            sistema antes de empezar.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex justify-center gap-2 mb-10">
          {[
            { id: 'xp' as const, label: 'Sistema de XP', icon: Zap },
            { id: 'habits' as const, label: 'Hábitos & Streaks', icon: Flame },
            { id: 'impact' as const, label: 'Impacto Personal', icon: Leaf },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-all ${
                activeTab === tab.id
                  ? 'bg-[#1A5F1A] text-white'
                  : 'bg-white/5 text-white/60 hover:bg-white/10'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="bg-white/[0.02] border border-white/10 rounded-2xl p-8">
          {activeTab === 'xp' && (
            <div className="space-y-8">
              {/* Level Progress */}
              <div className="flex items-center justify-between mb-4">
                <div>
                  <div className="text-sm text-white/40 mb-1">Nivel actual</div>
                  <div className="text-4xl font-bold text-white">Nivel {currentLevel}</div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-white/40 mb-1">XP total</div>
                  <div className="text-2xl font-bold text-[#10B981]">
                    {totalXP.toLocaleString()} XP
                  </div>
                </div>
              </div>

              {/* XP Bar */}
              <div>
                <div className="flex justify-between text-xs text-white/30 mb-2">
                  <span>Progreso al nivel {currentLevel + 1}</span>
                  <span>{Math.max(0, progressPercentage).toFixed(0)}%</span>
                </div>
                <div className="h-3 bg-white/8 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#1A5F1A] to-[#10B981] rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(0, progressPercentage)}%` }}
                  />
                </div>
                <div className="text-xs text-white/30 mt-2">
                  {xpToNextLevel > 0
                    ? `${xpToNextLevel.toLocaleString()} XP para el siguiente nivel`
                    : '¡Nivel completado!'}
                </div>
              </div>

              {/* XP Breakdown */}
              <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/10">
                <div className="text-center">
                  <div className="text-2xl font-bold text-white mb-1">
                    {gamification ? gamification.current_xp : '—'}
                  </div>
                  <div className="text-xs text-white/40">XP base</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-[#10B981] mb-1">+{simulatedXP}</div>
                  <div className="text-xs text-white/40">XP simulado</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-[#C9A227] mb-1">{currentLevel}</div>
                  <div className="text-xs text-white/40">Nivel actual</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'habits' && (
            <div className="space-y-8">
              {/* Streak Counter */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-orange-500/20 rounded-full flex items-center justify-center">
                    <Flame className="w-6 h-6 text-orange-400" />
                  </div>
                  <div>
                    <div className="text-sm text-white/40">Streak actual</div>
                    <div className="text-2xl font-bold text-white">
                      {gamification ? gamification.streak_days + simulatedStreak : '—'} días
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-white/40">Hábitos hoy</div>
                  <div className="text-2xl font-bold text-[#10B981]">
                    {gamification
                      ? gamification.habits_completed_today + Math.floor(simulatedXP / 50)
                      : '—'}
                  </div>
                </div>
              </div>

              {/* Interactive Demo */}
              <div className="bg-white/[0.02] rounded-xl p-6 border border-white/10">
                <h3 className="text-lg font-semibold text-white mb-4">Demo interactiva</h3>
                <p className="text-sm text-white/60 mb-6">
                  Completa un hábito simulado para ver cómo funciona el sistema de recompensas
                </p>

                <div className="space-y-4">
                  {[
                    { name: 'Lectura matutina', xp: 50, icon: '📚' },
                    { name: 'Ejercicio 30 min', xp: 75, icon: '🏃' },
                    { name: 'Sin redes sociales', xp: 100, icon: '📵' },
                  ].map((habit) => (
                    <button
                      key={habit.name}
                      onClick={handleCompleteHabit}
                      className="w-full flex items-center justify-between p-4 bg-white/5 hover:bg-white/10 rounded-lg transition-all group"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{habit.icon}</span>
                        <span className="text-white font-medium">{habit.name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[#10B981] font-semibold">+{habit.xp} XP</span>
                        <Award className="w-4 h-4 text-white/30 group-hover:text-[#10B981] transition-colors" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Streak Benefits */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white/[0.02] rounded-lg p-4 border border-white/10">
                  <div className="text-sm text-white/40 mb-1">Bonus de streak</div>
                  <div className="text-xl font-bold text-[#C9A227]">+25% XP</div>
                </div>
                <div className="bg-white/[0.02] rounded-lg p-4 border border-white/10">
                  <div className="text-sm text-white/40 mb-1">Próximo premio</div>
                  <div className="text-xl font-bold text-[#10B981]">Nivel 4</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'impact' && (
            <div className="space-y-8">
              {/* Personal Impact */}
              <div className="text-center mb-8">
                <div className="text-sm text-white/40 mb-2">Tu impacto potencial mensual</div>
                <div className="text-5xl font-bold text-[#10B981] mb-2">
                  {gamification ? `${gamification.potential_co2_savings.toFixed(2)} kg` : '—'}
                </div>
                <div className="text-sm text-white/60">de CO₂ evitado</div>
              </div>

              {/* Equivalent Visualizations */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white/[0.02] rounded-lg p-6 border border-white/10 text-center">
                  <Leaf className="w-8 h-8 text-[#10B981] mx-auto mb-3" />
                  <div className="text-2xl font-bold text-white mb-1">
                    {gamification ? (gamification.potential_co2_savings / 21).toFixed(1) : '—'}
                  </div>
                  <div className="text-xs text-white/40">árboles equivalentes</div>
                </div>
                <div className="bg-white/[0.02] rounded-lg p-6 border border-white/10 text-center">
                  <TrendingUp className="w-8 h-8 text-[#C9A227] mx-auto mb-3" />
                  <div className="text-2xl font-bold text-white mb-1">
                    {gamification ? (gamification.potential_co2_savings / 0.12).toFixed(0) : '—'}
                  </div>
                  <div className="text-xs text-white/40">km en auto equivalentes</div>
                </div>
              </div>

              {/* Impact Calculator */}
              <div className="bg-white/[0.02] rounded-lg p-6 border border-white/10">
                <h3 className="text-lg font-semibold text-white mb-4">Calculadora de impacto</h3>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm text-white/40 mb-2 block">Tamaño de familia</label>
                    <select className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-white">
                      <option value="2">2 personas</option>
                      <option value="3">3 personas</option>
                      <option value="4" selected>
                        4 personas
                      </option>
                      <option value="5">5 personas</option>
                      <option value="6">6+ personas</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm text-white/40 mb-2 block">
                      Horas de pantalla/día por persona
                    </label>
                    <select className="w-full bg-white/5 border border-white/10 rounded-lg px-4 py-3 text-white">
                      <option value="1">1 hora</option>
                      <option value="2" selected>
                        2 horas
                      </option>
                      <option value="3">3 horas</option>
                      <option value="4">4 horas</option>
                      <option value="5">5+ horas</option>
                    </select>
                  </div>
                  <button
                    onClick={requestGamificationPreview}
                    className="w-full bg-[#1A5F1A] hover:bg-[#238636] text-white px-6 py-3 rounded-lg font-medium transition-all"
                  >
                    Calcular mi impacto
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* CTA */}
        <div className="text-center mt-12">
          <p className="text-sm text-white/40 mb-4">
            Estos datos son proyecciones basadas en promedios reales del sistema
          </p>
          <div className="inline-flex items-center gap-2 text-[#10B981] text-sm">
            <Leaf className="w-4 h-4" />
            <span>ByeBut Engine — Medición de impacto ambiental y bienestar en tiempo real</span>
          </div>
        </div>
      </div>
    </section>
  );
}
