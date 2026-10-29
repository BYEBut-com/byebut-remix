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

  // Simulate real-time notifications (in production, this would use WebSocket or Server-Sent Events)
  useEffect(() => {
    const mockNotifications: Notification[] = [
      {
        id: '1',
        type: 'xp_gain',
        title: '¡XP Ganado!',
        message: 'Has completado el desafío de tiempo de pantalla',
        amount: 50,
        icon: '⭐',
        timestamp: new Date(Date.now() - 5 * 60 * 1000),
      },
      {
        id: '2',
        type: 'coin_reward',
        title: 'GuardTokens Recibidos',
        message: 'Recompensa por comportamiento positivo',
        amount: 10,
        icon: '🪙',
        timestamp: new Date(Date.now() - 15 * 60 * 1000),
      },
      {
        id: '3',
        type: 'level_up',
        title: '¡Nivel Subido!',
        message: 'Tu familia ha alcanzado el nivel 5',
        icon: '🎉',
        timestamp: new Date(Date.now() - 30 * 60 * 1000),
      },
    ];

    setNotifications(mockNotifications);
    setUnreadCount(mockNotifications.length);

    // Simulate real-time updates
    const interval = setInterval(() => {
      if (Math.random() > 0.7) {
        const newNotification = generateRandomNotification();
        addNotification(newNotification);
      }
    }, 30000); // Check every 30 seconds

    return () => clearInterval(interval);
  }, [userId, deviceId]);

  const generateRandomNotification = (): Notification => {
    const types: Notification['type'][] = [
      'xp_gain',
      'coin_reward',
      'challenge_complete',
      'medal_unlock',
    ];
    const type = types[Math.floor(Math.random() * types.length)];

    const baseNotification = {
      id: `notif-${Date.now()}`,
      timestamp: new Date(),
    };

    switch (type) {
      case 'xp_gain':
        return {
          ...baseNotification,
          type: 'xp_gain',
          title: '¡XP Ganado!',
          message: 'Has respetado el tiempo de pantalla hoy',
          amount: Math.floor(Math.random() * 30) + 10,
          icon: '⭐',
        };
      case 'coin_reward':
        return {
          ...baseNotification,
          type: 'coin_reward',
          title: 'GuardTokens Recibidos',
          message: 'Recompensa por cumplir con el toque de queda',
          amount: Math.floor(Math.random() * 15) + 5,
          icon: '🪙',
        };
      case 'challenge_complete':
        return {
          ...baseNotification,
          type: 'challenge_complete',
          title: '¡Desafío Completado!',
          message: 'Has completado el desafío familiar',
          icon: '🏆',
        };
      case 'medal_unlock':
        return {
          ...baseNotification,
          type: 'medal_unlock',
          title: '¡Medalla Desbloqueada!',
          message: 'Has desbloqueado una nueva medalla de logro',
          icon: '🎖️',
        };
      default:
        return baseNotification as any;
    }
  };

  const addNotification = useCallback((notification: Notification) => {
    setNotifications((prev) => [notification, ...prev]);
    setUnreadCount((prev) => prev + 1);

    // Play sound effect (optional)
    if (typeof Audio !== 'undefined') {
      const audio = new Audio('/sounds/notification.mp3');
      audio.volume = 0.3;
      audio.play().catch(() => {}); // Ignore autoplay errors
    }
  }, []);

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
