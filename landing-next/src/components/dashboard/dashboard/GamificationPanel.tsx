'use client';

/**
 * GamificationPanel — Logros y Gamificación de Bienestar Universal
 *
 * Experiencia motivadora y positiva sin tecnicismos ni competencia agresiva:
 * - Progreso de energía y puntos de bienestar
 * - Racha de constancia
 * - Desafíos colaborativos adaptados al contexto
 * - Medallero visual con efecto de brillo
 * - Celebración de hitos
 *
 * Performance optimization applied: Optimize maintainability
 * Applied by ByeBut Prediction Engine - 2026-09-22 06:05:11 UTC
 */

import { useState, useEffect } from 'react';
import {
  Sparkles,
  Award,
  Coins,
  Flame,
  MessageSquare,
  Gift,
  CheckCircle,
  Clock,
  TrendingUp,
  Target,
  Zap,
  Trophy,
  ShieldCheck,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useGamification } from '../../../hooks/useGamification';
import type { GamificationState } from '../../../lib/gamification/types';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { VirtualList } from '../../ui/VirtualList';
import { useContextTheme } from '@/contexts/context-theme';

// Constants
const DEFAULT_TAB = 'overview';
const LEVEL_UP_ANIMATION_DURATION = 3000;
const XP_HISTORY_DAYS = 30;
const DEFAULT_XP = 0;

interface GamificationPanelProps {
  deviceId?: string;
}

export default function GamificationPanel({ deviceId }: GamificationPanelProps) {
  const { state, loading, error, actions } = useGamification({ deviceId });
  const { config } = useContextTheme();
  const term = config.terminology;
  const { palette } = config.option;

  const [activeTab, setActiveTab] = useState<
    'overview' | 'challenges' | 'rewards' | 'messages' | 'achievements'
  >(DEFAULT_TAB);
  const [showLevelUpAnimation, setShowLevelUpAnimation] = useState(false);
  const [xpHistory, setXpHistory] = useState<unknown[]>([]);

  useEffect(() => {
    if (state.level > 1) {
      setShowLevelUpAnimation(true);
      const timer = setTimeout(() => setShowLevelUpAnimation(false), LEVEL_UP_ANIMATION_DURATION);
      return () => clearTimeout(timer);
    }
  }, [state.level]);

  // Historia real de XP: GET /api/v1/gamification/xp-history (serie diaria,
  // días sin eventos = 0). Se acumula para el gráfico "Puntos acumulados".
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/v1/gamification/xp-history?days=${XP_HISTORY_DAYS}`);
        if (!res.ok) return;
        const data = await res.json();
        const series = Array.isArray(data?.series) ? data.series : [];
        let acc = 0;
        const history = series.map((p: { date: string; xp: number }) => {
          acc += Number(p.xp) || 0;
          return { date: p.date, xp: acc };
        });
        if (!cancelled) setXpHistory(history);
      } catch {
        /* sin historia: el gráfico queda vacío, nunca datos inventados */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [state.totalXP]);

  const getNextLevelXP = () => state.level * 1000;

  const getXPProgress = () => {
    const currentLevelBaseXP = (state.level - 1) * 1000;
    const nextLevelXP = state.level * 1000;
    const progress =
      ((state.totalXP - currentLevelBaseXP) / (nextLevelXP - currentLevelBaseXP)) * 100;
    return Math.min(100, Math.max(0, progress));
  };

  if (loading) {
    return (
      <div className="bg-slate-900/60 rounded-3xl border border-slate-800 p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-slate-800 rounded-xl w-1/3" />
          <div className="h-24 bg-slate-800 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-rose-950/30 border border-rose-800/40 rounded-3xl p-6">
        <p className="text-rose-400 text-sm">Estado de sincronización: {error}</p>
      </div>
    );
  }

  return (
    <div className="bg-slate-900/70 backdrop-blur-md rounded-3xl border border-slate-800 overflow-hidden relative">
      {/* Header Banner */}
      <div
        className="p-6 md:p-8 text-white relative overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${palette.gradientFrom}cc, ${palette.gradientTo}cc)`,
        }}
      >
        <div className="flex items-center justify-between mb-5 relative z-10">
          <div>
            <h3 className="text-xl font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-300" />
              {term.gamificationTitle}
            </h3>
            <p className="text-xs text-white/70 mt-0.5">
              Reconocimiento y hábitos saludables compartidos
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="bg-white/15 backdrop-blur-md rounded-2xl px-4 py-1.5 border border-white/20">
              <span className="text-sm font-bold text-white">Nivel {state.level}</span>
            </div>
          </div>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 relative z-10">
          <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-1">
              <Award className="w-4 h-4 text-amber-300" />
              <span className="text-xs text-white/80">Energía Acumulada</span>
            </div>
            <p className="text-2xl font-bold">{state.totalXP} XP</p>
            <div className="h-1.5 bg-white/20 rounded-full mt-2 overflow-hidden">
              <motion.div
                className="h-full bg-white rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${getXPProgress()}%` }}
                transition={{ duration: 1, ease: 'easeOut' }}
              />
            </div>
            <p className="text-[11px] text-white/60 mt-1.5">
              {getNextLevelXP() - state.totalXP} XP para nivel {state.level + 1}
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-1">
              <Coins className="w-4 h-4 text-emerald-300" />
              <span className="text-xs text-white/80">{term.pointsLabel}</span>
            </div>
            <p className="text-2xl font-bold">{state.totalCoins}</p>
            <p className="text-[11px] text-white/60 mt-1.5">disponibles para reconocimientos</p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/10 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-1">
              <Flame className="w-4 h-4 text-orange-300 animate-pulse" />
              <span className="text-xs text-white/80">Racha de Constancia</span>
            </div>
            <p className="text-2xl font-bold">
              {state.currentStreak} {term.streakLabel}
            </p>
            <p className="text-[11px] text-white/60 mt-1.5">¡Gran ritmo de bienestar!</p>
          </div>
        </div>

        {/* Level Up Pop Animation */}
        <AnimatePresence>
          {showLevelUpAnimation && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-20"
            >
              <div className="bg-slate-900 border border-amber-500/40 rounded-3xl p-8 text-center max-w-sm shadow-2xl">
                <Trophy className="w-16 h-16 text-amber-400 mx-auto mb-4 animate-bounce" />
                <h4 className="text-2xl font-bold text-white">¡Nivel {state.level} Alcanzado!</h4>
                <p className="text-slate-300 text-sm mt-2">
                  Has desbloqueado nuevos logros de bienestar compartido.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 bg-slate-950/40">
        <div
          className="flex overflow-x-auto px-4 py-2 gap-1"
          role="tablist"
          aria-label="Secciones de gamificación"
        >
          {[
            { id: 'overview', label: 'Resumen', icon: TrendingUp },
            { id: 'challenges', label: 'Desafíos Activos', icon: Award },
            { id: 'rewards', label: 'Reconocimientos', icon: Gift },
            { id: 'messages', label: 'Comunidad', icon: MessageSquare },
            { id: 'achievements', label: 'Medallero', icon: Trophy },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60 ${
                activeTab === tab.id
                  ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
              {tab.id === 'challenges' &&
                state.challenges.filter((c) => c.status === 'active').length > 0 && (
                  <span className="bg-blue-500/20 text-blue-300 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                    {state.challenges.filter((c) => c.status === 'active').length}
                  </span>
                )}
              {tab.id === 'achievements' && state.medals.filter((m) => m.unlocked).length > 0 && (
                <span className="bg-amber-500/20 text-amber-300 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                  {state.medals.filter((m) => m.unlocked).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content Container */}
      <div className="p-6">
        {activeTab === 'overview' && (
          <OverviewTab state={state} actions={actions} xpHistory={xpHistory} config={config} />
        )}
        {activeTab === 'challenges' && (
          <ChallengesTab state={state} actions={actions} config={config} />
        )}
        {activeTab === 'rewards' && <RewardsTab state={state} actions={actions} config={config} />}
        {activeTab === 'messages' && <MessagesTab state={state} actions={actions} />}
        {activeTab === 'achievements' && (
          <AchievementsTab state={state} actions={actions} config={config} />
        )}
      </div>
    </div>
  );
}

function OverviewTab({
  state,
  actions,
  xpHistory,
  config,
}: {
  state: GamificationState;
  actions: any;
  xpHistory: any[];
  config: any;
}) {
  const activeChallenges = state.challenges.filter((c) => c.status === 'active');
  const pendingRewards = state.rewards.filter((r) => r.status === 'pending');
  const recentMessages = state.messages.slice(0, 3);
  const term = config.terminology;

  return (
    <div className="space-y-6">
      {/* XP Progress Chart */}
      <div>
        <h4 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-blue-400" />
          Evolución de Bienestar (30 días)
        </h4>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={xpHistory}>
              <defs>
                <linearGradient id="colorXP" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.6} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: 'rgb(148,163,184)' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) =>
                  new Date(value).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
                }
              />
              <YAxis
                tick={{ fontSize: 10, fill: 'rgb(148,163,184)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '12px',
                  color: '#fff',
                }}
                formatter={(value: any) => [`${Number(value).toFixed(0)} XP`, 'Puntos acumulados']}
                labelFormatter={(value: any) => new Date(value).toLocaleDateString('es-ES')}
              />
              <Area
                type="monotone"
                dataKey="xp"
                stroke="#3b82f6"
                fillOpacity={1}
                fill="url(#colorXP)"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Quick Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/60">
          <div className="flex items-center gap-2 mb-1">
            <Target className="w-4 h-4 text-blue-400" />
            <span className="text-xs text-slate-300">Desafíos en Curso</span>
          </div>
          <p className="text-xl font-bold text-white">{activeChallenges.length}</p>
        </div>

        <div className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/60">
          <div className="flex items-center gap-2 mb-1">
            <Gift className="w-4 h-4 text-amber-400" />
            <span className="text-xs text-slate-300">Reconocimientos</span>
          </div>
          <p className="text-xl font-bold text-white">{pendingRewards.length}</p>
        </div>

        <div className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/60">
          <div className="flex items-center gap-2 mb-1">
            <Trophy className="w-4 h-4 text-amber-400" />
            <span className="text-xs text-slate-300">Medallas Obtenidas</span>
          </div>
          <p className="text-xl font-bold text-white">
            {state.medals.filter((m) => m.unlocked).length}
          </p>
        </div>
      </div>

      {/* Active Challenges Preview */}
      {activeChallenges.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-200 mb-3">Misiones Destacadas</h4>
          <div className="space-y-2.5">
            {activeChallenges.slice(0, 2).map((challenge) => (
              <div
                key={challenge.id}
                className="bg-slate-800/40 rounded-2xl p-3.5 border border-slate-700/50 flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-white text-sm">{challenge.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{challenge.category}</p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-blue-400 bg-blue-500/10 px-2.5 py-1 rounded-lg">
                    +{challenge.xp_reward} XP
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ChallengesTab({
  state,
  actions,
  config,
}: {
  state: GamificationState;
  actions: any;
  config: any;
}) {
  return (
    <div className="space-y-3">
      {state.challenges.length === 0 ? (
        <div className="text-center py-10 text-slate-400">
          <Award className="w-10 h-10 mx-auto mb-3 text-slate-600" />
          <p className="text-sm font-medium">No hay desafíos activos en este momento</p>
        </div>
      ) : (
        <VirtualList
          items={state.challenges}
          height={380}
          renderItem={(challenge) => (
            <div
              key={challenge.id}
              className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/50 mb-3"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <h4 className="font-semibold text-white text-sm">{challenge.title}</h4>
                  <p className="text-xs text-slate-300 mt-1">{challenge.description}</p>
                  <div className="flex items-center gap-3 mt-3">
                    <span className="text-xs bg-blue-500/10 text-blue-300 px-2.5 py-0.5 rounded-lg border border-blue-500/20">
                      {challenge.category}
                    </span>
                    <span className="text-xs text-slate-400 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {challenge.duration_days} días
                    </span>
                    <span className="text-xs font-bold text-emerald-400">
                      +{challenge.xp_reward} XP
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => actions.completeChallenge(challenge.id, 'parent')}
                  disabled={challenge.completed_parents}
                  className={`text-xs px-3.5 py-2 rounded-xl font-semibold transition-all ${
                    challenge.completed_parents
                      ? 'bg-emerald-500/20 text-emerald-300 cursor-not-allowed border border-emerald-500/30'
                      : 'bg-blue-600 hover:bg-blue-500 text-white shadow-sm cursor-pointer'
                  }`}
                >
                  {challenge.completed_parents ? '✓ Completado' : 'Registrar logro'}
                </button>
              </div>
            </div>
          )}
        />
      )}
    </div>
  );
}

function RewardsTab({
  state,
  actions,
  config,
}: {
  state: GamificationState;
  actions: any;
  config: any;
}) {
  const term = config.terminology;
  return (
    <div className="space-y-3">
      {state.rewards.length === 0 ? (
        <div className="text-center py-10 text-slate-400">
          <Gift className="w-10 h-10 mx-auto mb-3 text-slate-600" />
          <p className="text-sm font-medium">No hay solicitudes de reconocimiento pendientes</p>
        </div>
      ) : (
        <VirtualList
          items={state.rewards}
          height={380}
          renderItem={(reward) => (
            <div
              key={reward.id}
              className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/50 mb-3 flex items-center justify-between"
            >
              <div>
                <h4 className="font-semibold text-white text-sm">{reward.title}</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Valor: {reward.cost} {term.pointsLabel}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {reward.status === 'pending' && (
                  <>
                    <button
                      onClick={() => actions.updateRewardStatus(reward.id, 'approved')}
                      className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-xl font-semibold transition-all"
                    >
                      Aprobar
                    </button>
                    <button
                      onClick={() => actions.updateRewardStatus(reward.id, 'declined')}
                      className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1.5 rounded-xl font-semibold transition-all"
                    >
                      Posponer
                    </button>
                  </>
                )}
                {reward.status === 'approved' && (
                  <span className="text-xs bg-emerald-500/20 text-emerald-300 px-3 py-1 rounded-xl font-semibold flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" /> Concedido
                  </span>
                )}
              </div>
            </div>
          )}
        />
      )}
    </div>
  );
}

function MessagesTab({ state, actions }: { state: GamificationState; actions: any }) {
  return (
    <div className="space-y-3">
      {state.messages.length === 0 ? (
        <div className="text-center py-10 text-slate-400">
          <MessageSquare className="w-10 h-10 mx-auto mb-3 text-slate-600" />
          <p className="text-sm font-medium">Buzón de mensajes de bienestar al día</p>
        </div>
      ) : (
        state.messages.map((message) => (
          <div
            key={message.id}
            className="bg-slate-800/40 rounded-2xl p-4 border border-slate-700/50 flex items-start justify-between gap-4"
          >
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <h4 className="font-semibold text-white text-sm">{message.title}</h4>
                <span className="text-[11px] text-slate-500">{message.timestamp}</span>
              </div>
              <p className="text-xs text-slate-300">{message.text}</p>
            </div>
            {!message.claimed && (
              <button
                onClick={() => actions.addXP(message.coinBonus, 'message_claim')}
                className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-xl font-semibold transition-all shrink-0"
              >
                +{message.coinBonus} XP
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

function AchievementsTab({
  state,
  actions,
  config,
}: {
  state: GamificationState;
  actions: any;
  config: any;
}) {
  const unlockedMedals = state.medals.filter((m) => m.unlocked);
  const lockedMedals = state.medals.filter((m) => !m.unlocked);

  return (
    <div className="space-y-6">
      {/* Medallero Desbloqueado con efecto shine */}
      {unlockedMedals.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            Medallas y Reconocimientos Desbloqueados
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {unlockedMedals.map((medal) => (
              <div
                key={medal.id}
                className="medal-card bg-gradient-to-br from-amber-500/10 via-slate-800/60 to-slate-900/80 border border-amber-500/30 rounded-2xl p-4 flex items-center gap-3.5"
              >
                <div className="text-3xl p-2 rounded-2xl bg-amber-500/10 shrink-0">
                  {medal.emoji}
                </div>
                <div className="flex-1 min-w-0">
                  <h5 className="font-bold text-white text-sm">{medal.title}</h5>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">{medal.description}</p>
                  <div className="flex items-center gap-1 mt-2 text-emerald-400 text-xs font-semibold">
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Conseguido</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Medallas por Desbloquear */}
      {lockedMedals.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-300 mb-3">En Camino a Desbloquear</h4>
          <div className="space-y-2.5">
            {lockedMedals.map((medal) => (
              <div
                key={medal.id}
                className="bg-slate-800/30 rounded-2xl p-3.5 border border-slate-700/40 flex items-center gap-3.5"
              >
                <div className="text-2xl opacity-40 grayscale shrink-0">{medal.emoji}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h5 className="font-semibold text-slate-300 text-xs">{medal.title}</h5>
                    <span className="text-[11px] font-bold text-slate-400">
                      {medal.current}/{medal.target}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full"
                      style={{ width: `${(medal.current / medal.target) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
