/**
 * GamificationPanel for AllDashboard
 * 
 * Displays gamification elements powered by real device data:
 * - XP and level progression
 * - Current streak
 * - Active challenges
 * - Recent family messages
 * - Reward requests
 */

import { useState, useEffect } from 'react';
import { Sparkles, Award, Coins, Flame, MessageSquare, Gift, CheckCircle, Clock, TrendingUp, Target, Zap, Trophy } from 'lucide-react';
import { useGamification } from '../../../hooks/hooks/useGamification';
import type { GamificationState } from '../../../lib/lib/gamification/types';
import { LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts';
import { VirtualList } from '../../ui/VirtualList';

interface GamificationPanelProps {
  deviceId?: string;
}

export default function GamificationPanel({ deviceId }: GamificationPanelProps) {
  const { state, loading, error, actions } = useGamification({ deviceId });
  const [activeTab, setActiveTab] = useState<'overview' | 'challenges' | 'rewards' | 'messages' | 'achievements'>('overview');
  const [showLevelUpAnimation, setShowLevelUpAnimation] = useState(false);
  const [xpHistory, setXpHistory] = useState<any[]>([]);

  useEffect(() => {
    // Track level changes for animation
    if (state.level > 1) {
      setShowLevelUpAnimation(true);
      setTimeout(() => setShowLevelUpAnimation(false), 3000);
    }
    
    // Generate mock XP history for visualization
    setXpHistory(generateXPHistory(state.totalXP));
  }, [state.level, state.totalXP]);

  const generateXPHistory = (currentXP: number) => {
    const days = 30;
    return Array.from({ length: days }, (_, i) => ({
      date: new Date(Date.now() - (days - i - 1) * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      xp: Math.max(0, currentXP - (days - i - 1) * Math.random() * 50),
      coins: Math.random() * 20
    }));
  };

  const getNextLevelXP = () => {
    return state.level * 1000;
  };

  const getXPProgress = () => {
    const currentLevelBaseXP = (state.level - 1) * 1000;
    const nextLevelXP = state.level * 1000;
    const progress = ((state.totalXP - currentLevelBaseXP) / (nextLevelXP - currentLevelBaseXP)) * 100;
    return Math.min(100, Math.max(0, progress));
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/3" />
          <div className="h-16 bg-gray-200 rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-2xl p-6">
        <p className="text-red-600 text-sm">Error loading gamification: {error}</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-teal-500 to-emerald-500 p-6 text-white">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Sparkles className="w-5 h-5" />
            Progreso Familiar
          </h3>
          <div className="flex items-center gap-2">
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-3 py-1.5">
              <span className="text-sm font-semibold">Nivel {state.level}</span>
            </div>
          </div>
        </div>
        
        {/* Stats Overview */}
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3">
            <div className="flex items-center gap-2 mb-1">
              <Award className="w-4 h-4" />
              <span className="text-xs text-white/80">XP Total</span>
            </div>
            <p className="text-2xl font-bold">{state.totalXP}</p>
            <div className="h-1 bg-white/20 rounded-full mt-2">
              <div 
                className="h-full bg-white rounded-full transition-all duration-500"
                style={{ width: `${getXPProgress()}%` }}
              />
            </div>
            <p className="text-xs text-white/70 mt-1">{getNextLevelXP() - state.totalXP} XP para nivel {state.level + 1}</p>
          </div>
          
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3">
            <div className="flex items-center gap-2 mb-1">
              <Coins className="w-4 h-4" />
              <span className="text-xs text-white/80">GuardTokens</span>
            </div>
            <p className="text-2xl font-bold">{state.totalCoins}</p>
            <p className="text-xs text-white/70 mt-1">disponibles para rewards</p>
          </div>
          
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3">
            <div className="flex items-center gap-2 mb-1">
              <Flame className="w-4 h-4" />
              <span className="text-xs text-white/80">Racha Actual</span>
            </div>
            <p className="text-2xl font-bold">{state.currentStreak} días</p>
            <p className="text-xs text-white/70 mt-1">¡Mantén el impulso!</p>
          </div>
        </div>

        {/* Level Up Animation */}
        {showLevelUpAnimation && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center z-10">
            <div className="bg-white rounded-2xl p-8 text-center animate-bounce">
              <Trophy className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
              <h4 className="text-2xl font-bold text-gray-900">¡Nivel {state.level}!</h4>
              <p className="text-gray-600 mt-2">Has alcanzado un nuevo nivel de progreso familiar</p>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <div className="flex overflow-x-auto">
          {[
            { id: 'overview', label: 'Resumen', icon: TrendingUp },
            { id: 'challenges', label: 'Desafíos', icon: Award },
            { id: 'rewards', label: 'Recompensas', icon: Gift },
            { id: 'messages', label: 'Mensajes', icon: MessageSquare },
            { id: 'achievements', label: 'Logros', icon: Trophy }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-6 py-3 text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'text-teal-600 border-b-2 border-teal-600 bg-teal-50'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
              {tab.id === 'challenges' && state.challenges.filter(c => c.status === 'active').length > 0 && (
                <span className="bg-teal-100 text-teal-600 text-xs px-2 py-0.5 rounded-full">
                  {state.challenges.filter(c => c.status === 'active').length}
                </span>
              )}
              {tab.id === 'achievements' && state.medals.filter(m => m.unlocked).length > 0 && (
                <span className="bg-yellow-100 text-yellow-600 text-xs px-2 py-0.5 rounded-full">
                  {state.medals.filter(m => m.unlocked).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {activeTab === 'overview' && (
          <OverviewTab state={state} actions={actions} xpHistory={xpHistory} />
        )}
        {activeTab === 'challenges' && (
          <ChallengesTab state={state} actions={actions} />
        )}
        {activeTab === 'rewards' && (
          <RewardsTab state={state} actions={actions} />
        )}
        {activeTab === 'messages' && (
          <MessagesTab state={state} actions={actions} />
        )}
        {activeTab === 'achievements' && (
          <AchievementsTab state={state} actions={actions} />
        )}
      </div>
    </div>
  );
}

function OverviewTab({ state, actions, xpHistory }: { state: GamificationState; actions: any; xpHistory: any[] }) {
  const activeChallenges = state.challenges.filter(c => c.status === 'active');
  const pendingRewards = state.rewards.filter(r => r.status === 'pending');
  const recentMessages = state.messages.slice(0, 3);

  return (
    <div className="space-y-6">
      {/* XP Progress Chart */}
      <div>
        <h4 className="text-sm font-semibold text-gray-900 mb-3">Progreso de XP (30 días)</h4>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={xpHistory}>
              <defs>
                <linearGradient id="colorXP" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.8}/>
                  <stop offset="95%" stopColor="#14b8a6" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis 
                dataKey="date"
                tick={{ fontSize: 10 }}
                tickFormatter={(value) => new Date(value).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
              />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip 
                formatter={(value: any) => [`${Number(value).toFixed(0)} XP`, 'Total']}
                labelFormatter={(value: any) => new Date(value).toLocaleDateString('es-ES')}
              />
              <Area 
                type="monotone" 
                dataKey="xp" 
                stroke="#14b8a6" 
                fillOpacity={1} 
                fill="url(#colorXP)" 
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-teal-50 rounded-lg p-3 border border-teal-200">
          <div className="flex items-center gap-2 mb-1">
            <Target className="w-4 h-4 text-teal-600" />
            <span className="text-xs text-teal-700">Desafíos Activos</span>
          </div>
          <p className="text-xl font-bold text-teal-700">{activeChallenges.length}</p>
        </div>
        
        <div className="bg-amber-50 rounded-lg p-3 border border-amber-200">
          <div className="flex items-center gap-2 mb-1">
            <Gift className="w-4 h-4 text-amber-600" />
            <span className="text-xs text-amber-700">Rewards Pendientes</span>
          </div>
          <p className="text-xl font-bold text-amber-700">{pendingRewards.length}</p>
        </div>
        
        <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
          <div className="flex items-center gap-2 mb-1">
            <Trophy className="w-4 h-4 text-purple-600" />
            <span className="text-xs text-purple-700">Medallas Desbloqueadas</span>
          </div>
          <p className="text-xl font-bold text-purple-700">{state.medals.filter(m => m.unlocked).length}</p>
        </div>
      </div>

      {/* Active Challenges Preview */}
      {activeChallenges.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Desafíos Activos</h4>
          <div className="space-y-2">
            {activeChallenges.slice(0, 2).map(challenge => (
              <div key={challenge.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">{challenge.title}</p>
                    <p className="text-xs text-gray-500">{challenge.category}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-teal-600">+{challenge.xp_reward} XP</p>
                    <div className="flex gap-1 mt-1">
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        challenge.completed_parents ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {challenge.completed_parents ? '✓ Padres' : 'Padres'}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        challenge.completed_kids ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600'
                      }`}>
                        {challenge.completed_kids ? '✓ Hijos' : 'Hijos'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pending Rewards */}
      {pendingRewards.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Recompensas Pendientes</h4>
          <div className="space-y-2">
            {pendingRewards.slice(0, 2).map(reward => (
              <div key={reward.id} className="bg-amber-50 rounded-lg p-3 border border-amber-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">{reward.title}</p>
                    <p className="text-xs text-gray-500">Costo: {reward.cost} tokens</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => actions.updateRewardStatus(reward.id, 'approved')}
                      className="text-xs bg-green-500 text-white px-3 py-1 rounded hover:bg-green-600"
                    >
                      Aprobar
                    </button>
                    <button
                      onClick={() => actions.updateRewardStatus(reward.id, 'declined')}
                      className="text-xs bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600"
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Messages */}
      {recentMessages.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Mensajes Recientes</h4>
          <div className="space-y-2">
            {recentMessages.map(message => (
              <div key={message.id} className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                <div className="flex items-start gap-3">
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">{message.title}</p>
                    <p className="text-sm text-gray-600 mt-1">{message.text}</p>
                    {message.badge && (
                      <span className="inline-block mt-2 text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded">
                        {message.badge}
                      </span>
                    )}
                  </div>
                  {!message.claimed && (
                    <button
                      onClick={() => actions.addXP(message.coinBonus, 'message_claim')}
                      className="text-xs bg-teal-500 text-white px-3 py-1 rounded hover:bg-teal-600"
                    >
                      +{message.coinBonus}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeChallenges.length === 0 && pendingRewards.length === 0 && recentMessages.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          <Sparkles className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p className="text-sm">Comienza a usar ByeBut para desbloquear gamificación</p>
        </div>
      )}
    </div>
  );
}

function ChallengesTab({ state, actions }: { state: GamificationState; actions: any }) {
  return (
    <div className="space-y-4">
      {state.challenges.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <Award className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p className="text-sm">No hay desafíos activos</p>
        </div>
      ) : (
        <VirtualList
          items={state.challenges}
          height={400}
          renderItem={(challenge, index) => (
            <div key={challenge.id} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900">{challenge.title}</h4>
                  <p className="text-sm text-gray-600 mt-1">{challenge.description}</p>
                  <div className="flex items-center gap-3 mt-3">
                    <span className="text-xs bg-teal-100 text-teal-600 px-2 py-1 rounded">
                      {challenge.category}
                    </span>
                    <span className="text-xs text-gray-500">
                      <Clock className="w-3 h-3 inline mr-1" />
                      {challenge.duration_days} días
                    </span>
                    <span className="text-xs font-semibold text-teal-600">
                      +{challenge.xp_reward} XP
                    </span>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => actions.completeChallenge(challenge.id, 'parent')}
                    disabled={challenge.completed_parents}
                    className={`text-xs px-3 py-1.5 rounded ${
                      challenge.completed_parents
                        ? 'bg-green-100 text-green-600 cursor-not-allowed'
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    {challenge.completed_parents ? '✓ Completado' : 'Completar'}
                  </button>
                </div>
              </div>
            </div>
          )}
        />
      )}
    </div>
  );
}

function RewardsTab({ state, actions }: { state: GamificationState; actions: any }) {
  return (
    <div className="space-y-4">
      {state.rewards.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <Gift className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p className="text-sm">No hay solicitudes de recompensa</p>
        </div>
      ) : (
        <VirtualList
          items={state.rewards}
          height={400}
          renderItem={(reward, index) => (
            <div key={reward.id} className={`rounded-lg p-4 border ${
              reward.status === 'pending' ? 'bg-amber-50 border-amber-200' :
              reward.status === 'approved' ? 'bg-green-50 border-green-200' :
              'bg-red-50 border-red-200'
            }`}>
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="font-semibold text-gray-900">{reward.title}</h4>
                  <p className="text-sm text-gray-600 mt-1">Costo: {reward.cost} tokens</p>
                </div>
                <div className="flex items-center gap-2">
                  {reward.status === 'pending' && (
                    <>
                      <button
                        onClick={() => actions.updateRewardStatus(reward.id, 'approved')}
                        className="text-xs bg-green-500 text-white px-3 py-1.5 rounded hover:bg-green-600"
                      >
                        Aprobar
                      </button>
                      <button
                        onClick={() => actions.updateRewardStatus(reward.id, 'declined')}
                        className="text-xs bg-red-500 text-white px-3 py-1.5 rounded hover:bg-red-600"
                      >
                        Rechazar
                      </button>
                    </>
                  )}
                  {reward.status === 'approved' && (
                    <span className="text-xs bg-green-100 text-green-600 px-3 py-1.5 rounded">
                      <CheckCircle className="w-3 h-3 inline mr-1" />
                      Aprobado
                    </span>
                  )}
                  {reward.status === 'declined' && (
                    <span className="text-xs bg-red-100 text-red-600 px-3 py-1.5 rounded">
                      Rechazado
                    </span>
                  )}
                </div>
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
    <div className="space-y-4">
      {state.messages.length === 0 ? (
        <div className="text-center py-8 text-gray-500">
          <MessageSquare className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p className="text-sm">No hay mensajes familiares</p>
        </div>
      ) : (
        state.messages.map(message => (
          <div key={message.id} className="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h4 className="font-semibold text-gray-900">{message.title}</h4>
                  <span className="text-xs text-gray-500">{message.timestamp}</span>
                </div>
                <p className="text-sm text-gray-600">{message.text}</p>
                {message.badge && (
                  <span className="inline-block mt-2 text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded">
                    {message.badge}
                  </span>
                )}
                {message.reply && (
                  <div className="mt-2 text-sm text-gray-700 bg-white rounded p-2 border border-blue-100">
                    <span className="font-medium">Respuesta:</span> {message.reply}
                  </div>
                )}
              </div>
              {!message.claimed && (
                <button
                  onClick={() => actions.addXP(message.coinBonus, 'message_claim')}
                  className="text-xs bg-teal-500 text-white px-3 py-1.5 rounded hover:bg-teal-600 whitespace-nowrap"
                >
                  +{message.coinBonus} XP
                </button>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function AchievementsTab({ state, actions }: { state: GamificationState; actions: any }) {
  const unlockedMedals = state.medals.filter(m => m.unlocked);
  const lockedMedals = state.medals.filter(m => !m.unlocked);

  return (
    <div className="space-y-6">
      {/* Achievement Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-200">
          <div className="flex items-center gap-2 mb-1">
            <Trophy className="w-4 h-4 text-yellow-600" />
            <span className="text-xs text-yellow-700">Medallas</span>
          </div>
          <p className="text-xl font-bold text-yellow-700">{unlockedMedals.length}/{state.medals.length}</p>
        </div>
        
        <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
          <div className="flex items-center gap-2 mb-1">
            <Zap className="w-4 h-4 text-blue-600" />
            <span className="text-xs text-blue-700">XP Total</span>
          </div>
          <p className="text-xl font-bold text-blue-700">{state.totalXP}</p>
        </div>
        
        <div className="bg-green-50 rounded-lg p-3 border border-green-200">
          <div className="flex items-center gap-2 mb-1">
            <Flame className="w-4 h-4 text-green-600" />
            <span className="text-xs text-green-700">Mejor Racha</span>
          </div>
          <p className="text-xl font-bold text-green-700">{state.currentStreak} días</p>
        </div>
      </div>

      {/* Unlocked Medals */}
      {unlockedMedals.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Medallas Desbloqueadas</h4>
          <div className="grid grid-cols-2 gap-3">
            {unlockedMedals.map(medal => (
              <div key={medal.id} className="bg-gradient-to-br from-yellow-50 to-amber-50 rounded-lg p-4 border-2 border-yellow-300">
                <div className="flex items-center gap-3">
                  <div className="text-3xl">{medal.emoji}</div>
                  <div className="flex-1">
                    <h5 className="font-semibold text-gray-900">{medal.title}</h5>
                    <p className="text-xs text-gray-600 mt-1">{medal.description}</p>
                    <div className="flex items-center gap-1 mt-2">
                      <CheckCircle className="w-3 h-3 text-green-600" />
                      <span className="text-xs text-green-600">Completado</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Locked Medals */}
      {lockedMedals.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-3">Medallas por Desbloquear</h4>
          <div className="space-y-2">
            {lockedMedals.map(medal => (
              <div key={medal.id} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <div className="flex items-center gap-3">
                  <div className="text-3xl opacity-50 grayscale">{medal.emoji}</div>
                  <div className="flex-1">
                    <h5 className="font-semibold text-gray-700">{medal.title}</h5>
                    <p className="text-xs text-gray-500 mt-1">{medal.description}</p>
                    <div className="mt-2">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-gray-600">Progreso</span>
                        <span className="font-medium text-gray-700">{medal.current}/{medal.target}</span>
                      </div>
                      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-gradient-to-r from-teal-400 to-emerald-500 transition-all duration-500"
                          style={{ width: `${(medal.current / medal.target) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {state.medals.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          <Trophy className="w-12 h-12 mx-auto mb-3 text-gray-300" />
          <p className="text-sm">Completa desafíos para desbloquear medallas</p>
        </div>
      )}
    </div>
  );
}