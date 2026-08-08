/**
 * GamificationPanel for FamilyDashboard
 * 
 * Displays gamification elements powered by real device data:
 * - XP and level progression
 * - Current streak
 * - Active challenges
 * - Recent family messages
 * - Reward requests
 */

import { useState } from 'react';
import { Sparkles, Award, Coins, Flame, MessageSquare, Gift, CheckCircle, Clock, TrendingUp } from 'lucide-react';
import { useGamification } from '../../../hooks/hooks/useGamification';
import type { GamificationState } from '../../../lib/lib/gamification/types';

interface GamificationPanelProps {
  deviceId?: string;
}

export default function GamificationPanel({ deviceId }: GamificationPanelProps) {
  const { state, loading, error, actions } = useGamification({ deviceId });
  const [activeTab, setActiveTab] = useState<'overview' | 'challenges' | 'rewards' | 'messages'>('overview');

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
          </div>
          
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3">
            <div className="flex items-center gap-2 mb-1">
              <Coins className="w-4 h-4" />
              <span className="text-xs text-white/80">GuardTokens</span>
            </div>
            <p className="text-2xl font-bold">{state.totalCoins}</p>
          </div>
          
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-3">
            <div className="flex items-center gap-2 mb-1">
              <Flame className="w-4 h-4" />
              <span className="text-xs text-white/80">Racha Actual</span>
            </div>
            <p className="text-2xl font-bold">{state.currentStreak} días</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <div className="flex">
          {[
            { id: 'overview', label: 'Resumen', icon: TrendingUp },
            { id: 'challenges', label: 'Desafíos', icon: Award },
            { id: 'rewards', label: 'Recompensas', icon: Gift },
            { id: 'messages', label: 'Mensajes', icon: MessageSquare }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-6 py-3 text-sm font-medium transition-colors ${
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
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {activeTab === 'overview' && (
          <OverviewTab state={state} actions={actions} />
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
      </div>
    </div>
  );
}

function OverviewTab({ state, actions }: { state: GamificationState; actions: any }) {
  const activeChallenges = state.challenges.filter(c => c.status === 'active');
  const pendingRewards = state.rewards.filter(r => r.status === 'pending');
  const recentMessages = state.messages.slice(0, 3);

  return (
    <div className="space-y-6">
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
        state.challenges.map(challenge => (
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
        ))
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
        state.rewards.map(reward => (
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
        ))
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