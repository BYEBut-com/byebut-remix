/**
 * RewardNotificationSystem for Real-time Gamification Notifications
 *
 * Real-time notification system for gamification events:
 * - XP gains and level ups
 * - Coin rewards
 * - Challenge completions
 * - Medal unlocks
 * - Reward approvals
 * - Achievement milestones
 */

import { useState, useEffect, useCallback } from 'react';
import { Bell, Sparkles, Coins, Award, Gift, X, CheckCircle, AlertCircle } from 'lucide-react';

interface Notification {
  id: string;
  type:
    | 'xp_gain'
    | 'coin_reward'
    | 'level_up'
    | 'challenge_complete'
    | 'medal_unlock'
    | 'reward_approved'
    | 'achievement_milestone';
  title: string;
  message: string;
  amount?: number;
  icon?: string;
  timestamp: Date;
  action?: () => void;
  actionLabel?: string;
  read?: boolean;
}

interface RewardNotificationSystemProps {
  userId?: string;
  deviceId?: string;
}

export default function RewardNotificationSystem({
  userId,
  deviceId,
}: RewardNotificationSystemProps) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Datos reales: mensajes familiares sin leer y recompensas pendientes de
  // /api/simulator/*. Sin endpoint de eventos en tiempo real, se hace un
  // único fetch al montar (no se fabrican notificaciones).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [messagesRes, rewardsRes] = await Promise.all([
        fetch('/api/simulator/messages').catch(() => null),
        fetch('/api/simulator/rewards').catch(() => null),
      ]);
      if (cancelled) return;

      const real: Notification[] = [];

      if (messagesRes?.ok) {
        const data = await messagesRes.json().catch(() => null);
        const messages = Array.isArray(data?.messages) ? data.messages : [];
        for (const m of messages.filter((x: any) => !x.claimed).slice(0, 10)) {
          real.push({
            id: `msg-${m.id}`,
            type: m.coin_bonus ? 'coin_reward' : 'achievement_milestone',
            title: m.title || 'Mensaje familiar',
            message: m.text || '',
            amount: m.coin_bonus || undefined,
            icon: m.badge || '💬',
            timestamp: m.created_at ? new Date(m.created_at) : new Date(),
            read: false,
          });
        }
      }

      if (rewardsRes?.ok) {
        const data = await rewardsRes.json().catch(() => null);
        const rewards = Array.isArray(data?.rewards) ? data.rewards : [];
        for (const r of rewards.filter((x: any) => x.status === 'pending').slice(0, 5)) {
          real.push({
            id: `reward-${r.id}`,
            type: 'reward_approved',
            title: 'Recompensa pendiente',
            message: r.title || 'Hay una recompensa esperando aprobación',
            icon: '🎁',
            timestamp: new Date(),
            read: false,
          });
        }
      }

      real.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
      setNotifications(real);
      setUnreadCount(real.length);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, deviceId]);

  const markAsRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  }, []);

  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const getNotificationIcon = (type: Notification['type']) => {
    switch (type) {
      case 'xp_gain':
        return <Sparkles className="w-5 h-5 text-yellow-500" />;
      case 'coin_reward':
        return <Coins className="w-5 h-5 text-amber-500" />;
      case 'level_up':
        return <Award className="w-5 h-5 text-purple-500" />;
      case 'challenge_complete':
        return <CheckCircle className="w-5 h-5 text-green-500" />;
      case 'medal_unlock':
        return <Award className="w-5 h-5 text-blue-500" />;
      case 'reward_approved':
        return <Gift className="w-5 h-5 text-pink-500" />;
      case 'achievement_milestone':
        return <Sparkles className="w-5 h-5 text-teal-500" />;
      default:
        return <Bell className="w-5 h-5 text-gray-500" />;
    }
  };

  const getNotificationColor = (type: Notification['type']) => {
    switch (type) {
      case 'xp_gain':
        return 'bg-yellow-50 border-yellow-200';
      case 'coin_reward':
        return 'bg-amber-50 border-amber-200';
      case 'level_up':
        return 'bg-purple-50 border-purple-200';
      case 'challenge_complete':
        return 'bg-green-50 border-green-200';
      case 'medal_unlock':
        return 'bg-blue-50 border-blue-200';
      case 'reward_approved':
        return 'bg-pink-50 border-pink-200';
      case 'achievement_milestone':
        return 'bg-teal-50 border-teal-200';
      default:
        return 'bg-gray-50 border-gray-200';
    }
  };

  return (
    <>
      {/* Notification Bell Button */}
      <div className="relative">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="relative p-2 rounded-lg hover:bg-gray-100 transition-colors"
        >
          <Bell className="w-6 h-6 text-gray-600" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>

        {/* Notification Panel */}
        {isOpen && (
          <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
            {/* Header */}
            <div className="bg-gradient-to-r from-teal-500 to-emerald-500 p-4 text-white">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Notificaciones</h3>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllAsRead}
                      className="text-xs bg-white/20 hover:bg-white/30 px-2 py-1 rounded transition-colors"
                    >
                      Marcar todas como leídas
                    </button>
                  )}
                  <button
                    onClick={() => setIsOpen(false)}
                    className="hover:bg-white/20 p-1 rounded transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Notifications List */}
            <div className="max-h-96 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-gray-500">
                  <Bell className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                  <p className="text-sm">No hay notificaciones</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {notifications.map((notification) => (
                    <div
                      key={notification.id}
                      className={`p-4 hover:bg-gray-50 transition-colors cursor-pointer ${getNotificationColor(notification.type)}`}
                      onClick={() => {
                        markAsRead(notification.id);
                        notification.action?.();
                      }}
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0">
                          {getNotificationIcon(notification.type)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <h4 className="font-semibold text-gray-900 text-sm">
                              {notification.title}
                            </h4>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                removeNotification(notification.id);
                              }}
                              className="text-gray-400 hover:text-gray-600 ml-2"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-xs text-gray-600 mt-1">{notification.message}</p>
                          {notification.amount && (
                            <p className="text-sm font-bold text-gray-900 mt-1">
                              +{notification.amount}{' '}
                              {notification.type === 'xp_gain' ? 'XP' : 'Tokens'}
                            </p>
                          )}
                          <p className="text-xs text-gray-400 mt-2">
                            {formatTimeAgo(notification.timestamp)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 bg-gray-50 border-t border-gray-200">
              <button
                onClick={() => {
                  // Navigate to full notifications page
                  setIsOpen(false);
                }}
                className="w-full text-sm text-center text-teal-600 hover:text-teal-700 font-medium"
              >
                Ver todas las notificaciones
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Toast Notifications for important events */}
      {notifications.slice(0, 1).map(
        (notification) =>
          !notification.read && (
            <div
              key={`toast-${notification.id}`}
              className={`fixed bottom-4 right-4 max-w-sm p-4 rounded-xl shadow-2xl border-2 z-50 animate-in slide-in-from-bottom-4 duration-300 ${getNotificationColor(notification.type)}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 text-2xl">{notification.icon}</div>
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900">{notification.title}</h4>
                  <p className="text-sm text-gray-600 mt-1">{notification.message}</p>
                  {notification.amount && (
                    <p className="text-lg font-bold text-gray-900 mt-2">
                      +{notification.amount} {notification.type === 'xp_gain' ? 'XP' : 'Tokens'}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => {
                    markAsRead(notification.id);
                    removeNotification(notification.id);
                  }}
                  className="flex-shrink-0 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )
      )}
    </>
  );
}

function formatTimeAgo(date: Date): string {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) {
    return 'ahora mismo';
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `hace ${minutes} minuto${minutes > 1 ? 's' : ''}`;
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `hace ${hours} hora${hours > 1 ? 's' : ''}`;
  } else {
    const days = Math.floor(diffInSeconds / 86400);
    return `hace ${days} día${days > 1 ? 's' : ''}`;
  }
}
