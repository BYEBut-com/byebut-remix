/**
 * ChildProfileManager for Advanced Family Management
 *
 * Comprehensive profile management for multi-child families:
 * - Individual profile settings per child
 * - Custom permissions and notification preferences
 * - Avatar and theme customization
 * - Grade level and academic info
 * - Profile-specific rules and exceptions
 */

import { useState, useEffect, useCallback, memo } from 'react';
import {
  User,
  Settings,
  Bell,
  Shield,
  Edit,
  Plus,
  Trash2,
  Check,
  X,
  Camera,
  Palette,
  Star,
  Clock,
} from 'lucide-react';

interface ChildProfile {
  id: string;
  child_id: string;
  parent_user_id: string;
  display_name: string;
  avatar_emoji: string;
  theme_color: string;
  birth_date?: string;
  grade_level?: string;
  permissions: {
    can_request_extra_time: boolean;
    can_negotiate_curfew: boolean;
    can_see_family_stats: boolean;
    max_daily_screen_time_override: number;
  };
  notification_preferences: {
    curfew_reminders: boolean;
    screen_time_warnings: boolean;
    achievement_alerts: boolean;
    parent_check_ins: boolean;
  };
  is_active: boolean;
  created_at: string;
}

interface ChildProfileManagerProps {
  familyId?: string;
  userId?: string;
}

const AVATAR_OPTIONS = [
  '👦',
  '👧',
  '🧒',
  '👶',
  '🧑',
  '👴',
  '👵',
  '🐱',
  '🐶',
  '🦊',
  '🐸',
  '🦋',
  '🌟',
  '⭐',
  '🎯',
];
const THEME_COLORS = [
  '#6366f1',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#06b6d4',
  '#84cc16',
];

export default function ChildProfileManager({ familyId, userId }: ChildProfileManagerProps) {
  const [profiles, setProfiles] = useState<ChildProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingProfile, setEditingProfile] = useState<ChildProfile | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'profiles' | 'permissions' | 'notifications'>(
    'profiles'
  );

  const fetchProfiles = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch('/api/child-profiles', {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setProfiles(data.profiles || []);
      } else {
        // Mock data for development
        setMockProfiles();
      }
    } catch (error) {
      console.error('Error fetching profiles:', error);
      setMockProfiles();
    } finally {
      setLoading(false);
    }
  }, [familyId, userId]);

  useEffect(() => {
    fetchProfiles();
  }, [fetchProfiles]);

  const setMockProfiles = () => {
    setProfiles([
      {
        id: '1',
        child_id: 'child-1',
        parent_user_id: userId || 'user-1',
        display_name: 'Mateo',
        avatar_emoji: '👦',
        theme_color: '#6366f1',
        birth_date: '2015-05-15',
        grade_level: '6°',
        permissions: {
          can_request_extra_time: true,
          can_negotiate_curfew: false,
          can_see_family_stats: false,
          max_daily_screen_time_override: 30,
        },
        notification_preferences: {
          curfew_reminders: true,
          screen_time_warnings: true,
          achievement_alerts: true,
          parent_check_ins: true,
        },
        is_active: true,
        created_at: new Date().toISOString(),
      },
      {
        id: '2',
        child_id: 'child-2',
        parent_user_id: userId || 'user-1',
        display_name: 'Sofía',
        avatar_emoji: '👧',
        theme_color: '#ec4899',
        birth_date: '2018-08-20',
        grade_level: '3°',
        permissions: {
          can_request_extra_time: false,
          can_negotiate_curfew: false,
          can_see_family_stats: false,
          max_daily_screen_time_override: 0,
        },
        notification_preferences: {
          curfew_reminders: true,
          screen_time_warnings: true,
          achievement_alerts: true,
          parent_check_ins: false,
        },
        is_active: true,
        created_at: new Date().toISOString(),
      },
    ]);
  };

  const AVATAR_OPTIONS = [
    '👦',
    '👧',
    '🧒',
    '👶',
    '🧑',
    '👴',
    '👵',
    '🐱',
    '🐶',
    '🦊',
    '🐸',
    '🦋',
    '🌟',
    '⭐',
    '🎯',
  ];
  const THEME_COLORS = [
    '#6366f1',
    '#ec4899',
    '#10b981',
    '#f59e0b',
    '#ef4444',
    '#8b5cf6',
    '#06b6d4',
    '#84cc16',
  ];

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/3" />
          <div className="h-32 bg-gray-200 rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-500 to-purple-600 p-6 text-white">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <User className="w-5 h-5" />
            Perfiles de Hijos
          </h3>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Agregar Perfil
          </button>
        </div>

        <p className="text-sm text-white/80">
          Gestiona perfiles individuales con permisos y configuraciones personalizadas
        </p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <div className="flex">
          {[
            { id: 'profiles', label: 'Perfiles', icon: User },
            { id: 'permissions', label: 'Permisos', icon: Shield },
            { id: 'notifications', label: 'Notificaciones', icon: Bell },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-6 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'text-indigo-600 border-b-2 border-indigo-600 bg-indigo-50'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-6">
        {activeTab === 'profiles' && (
          <ProfilesTab
            profiles={profiles}
            onEdit={setEditingProfile}
            onDelete={handleDeleteProfile}
            onToggleActive={handleToggleActive}
          />
        )}
        {activeTab === 'permissions' && <PermissionsTab profiles={profiles} />}
        {activeTab === 'notifications' && <NotificationsTab profiles={profiles} />}
      </div>

      {/* Add/Edit Modal */}
      {showAddModal && (
        <ProfileModal
          profile={editingProfile}
          onSave={handleSaveProfile}
          onClose={() => {
            setShowAddModal(false);
            setEditingProfile(null);
          }}
        />
      )}
    </div>
  );

  function handleDeleteProfile(profileId: string) {
    if (confirm('¿Estás seguro de eliminar este perfil?')) {
      setProfiles((prev) => prev.filter((p) => p.id !== profileId));
    }
  }

  function handleToggleActive(profileId: string) {
    setProfiles((prev) =>
      prev.map((p) => (p.id === profileId ? { ...p, is_active: !p.is_active } : p))
    );
  }

  function handleSaveProfile(profile: Omit<ChildProfile, 'id' | 'created_at'>) {
    if (editingProfile) {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === editingProfile.id
            ? { ...profile, id: editingProfile.id, created_at: editingProfile.created_at }
            : p
        )
      );
    } else {
      const newProfile: ChildProfile = {
        ...profile,
        id: `profile-${Date.now()}`,
        created_at: new Date().toISOString(),
      };
      setProfiles((prev) => [...prev, newProfile]);
    }
    setShowAddModal(false);
    setEditingProfile(null);
  }
}

function ProfilesTab({
  profiles,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  profiles: ChildProfile[];
  onEdit: (profile: ChildProfile) => void;
  onDelete: (id: string) => void;
  onToggleActive: (id: string) => void;
}) {
  return (
    <div className="space-y-4">
      {profiles.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <User className="w-16 h-16 mx-auto mb-4 text-gray-300" />
          <p className="text-lg font-medium">No hay perfiles configurados</p>
          <p className="text-sm mt-2">Crea el primer perfil para empezar</p>
        </div>
      ) : (
        profiles.map((profile) => (
          <div
            key={profile.id}
            className={`border rounded-xl p-4 transition-all ${
              profile.is_active
                ? 'border-gray-200 bg-white hover:shadow-md'
                : 'border-gray-100 bg-gray-50 opacity-60'
            }`}
          >
            <div className="flex items-start gap-4">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl"
                style={{ backgroundColor: `${profile.theme_color}20` }}
              >
                {profile.avatar_emoji}
              </div>

              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-semibold text-gray-900">{profile.display_name}</h4>
                    <p className="text-sm text-gray-500">
                      {profile.grade_level && `${profile.grade_level} • `}
                      {profile.birth_date &&
                        new Date(profile.birth_date).toLocaleDateString('es-ES', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onToggleActive(profile.id)}
                      className={`p-2 rounded-lg transition-colors ${
                        profile.is_active
                          ? 'bg-green-100 text-green-600 hover:bg-green-200'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                      title={profile.is_active ? 'Desactivar' : 'Activar'}
                    >
                      {profile.is_active ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <X className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      onClick={() => onEdit(profile)}
                      className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors"
                      title="Editar"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDelete(profile.id)}
                      className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Quick Stats */}
                <div className="flex gap-4 mt-3">
                  <div className="flex items-center gap-2 text-xs text-gray-600">
                    <Shield className="w-3 h-3" />
                    <span>
                      {profile.permissions.can_request_extra_time
                        ? 'Puede pedir tiempo extra'
                        : 'Sin tiempo extra'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-600">
                    <Bell className="w-3 h-3" />
                    <span>
                      {Object.values(profile.notification_preferences).filter(Boolean).length}{' '}
                      notificaciones activas
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

function PermissionsTab({ profiles }: { profiles: ChildProfile[] }) {
  return (
    <div className="space-y-4">
      {profiles.map((profile) => (
        <div key={profile.id} className="border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-3 mb-4">
            <div className="text-2xl">{profile.avatar_emoji}</div>
            <h4 className="font-semibold text-gray-900">{profile.display_name}</h4>
          </div>

          <div className="space-y-3">
            <PermissionItem
              label="Puede pedir tiempo extra"
              value={profile.permissions.can_request_extra_time}
              icon={Clock}
            />
            <PermissionItem
              label="Puede negociar toque de queda"
              value={profile.permissions.can_negotiate_curfew}
              icon={Shield}
            />
            <PermissionItem
              label="Puede ver estadísticas familiares"
              value={profile.permissions.can_see_family_stats}
              icon={Star}
            />
            <div className="flex items-center justify-between py-2 border-b border-gray-100">
              <div className="flex items-center gap-2 text-sm text-gray-700">
                <Clock className="w-4 h-4" />
                <span>Override máximo de tiempo diario</span>
              </div>
              <span className="text-sm font-medium text-gray-900">
                {profile.permissions.max_daily_screen_time_override} min
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function PermissionItem({ label, value, icon: Icon }: any) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-gray-100">
      <div className="flex items-center gap-2 text-sm text-gray-700">
        <Icon className="w-4 h-4" />
        <span>{label}</span>
      </div>
      {value ? (
        <Check className="w-4 h-4 text-green-600" />
      ) : (
        <X className="w-4 h-4 text-gray-400" />
      )}
    </div>
  );
}

function NotificationsTab({ profiles }: { profiles: ChildProfile[] }) {
  return (
    <div className="space-y-4">
      {profiles.map((profile) => (
        <div key={profile.id} className="border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-3 mb-4">
            <div className="text-2xl">{profile.avatar_emoji}</div>
            <h4 className="font-semibold text-gray-900">{profile.display_name}</h4>
          </div>

          <div className="space-y-3">
            <NotificationItem
              label="Recordatorios de toque de queda"
              value={profile.notification_preferences.curfew_reminders}
            />
            <NotificationItem
              label="Alertas de tiempo de pantalla"
              value={profile.notification_preferences.screen_time_warnings}
            />
            <NotificationItem
              label="Alertas de logros"
              value={profile.notification_preferences.achievement_alerts}
            />
            <NotificationItem
              label="Controles parentales"
              value={profile.notification_preferences.parent_check_ins}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function NotificationItem({ label, value }: any) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-gray-100">
      <span className="text-sm text-gray-700">{label}</span>
      {value ? (
        <Check className="w-4 h-4 text-green-600" />
      ) : (
        <X className="w-4 h-4 text-gray-400" />
      )}
    </div>
  );
}

function ProfileModal({
  profile,
  onSave,
  onClose,
}: {
  profile: ChildProfile | null;
  onSave: (profile: Omit<ChildProfile, 'id' | 'created_at'>) => void;
  onClose: () => void;
}) {
  const [formData, setFormData] = useState<Omit<ChildProfile, 'id' | 'created_at'>>({
    child_id: profile?.child_id || '',
    parent_user_id: profile?.parent_user_id || '',
    display_name: profile?.display_name || '',
    avatar_emoji: profile?.avatar_emoji || '👦',
    theme_color: profile?.theme_color || '#6366f1',
    birth_date: profile?.birth_date,
    grade_level: profile?.grade_level,
    permissions: profile?.permissions || {
      can_request_extra_time: true,
      can_negotiate_curfew: false,
      can_see_family_stats: false,
      max_daily_screen_time_override: 30,
    },
    notification_preferences: profile?.notification_preferences || {
      curfew_reminders: true,
      screen_time_warnings: true,
      achievement_alerts: true,
      parent_check_ins: true,
    },
    is_active: profile?.is_active ?? true,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full mx-4">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-gray-900">
            {profile ? 'Editar Perfil' : 'Nuevo Perfil'}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Nombre</label>
            <input
              type="text"
              value={formData.display_name}
              onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Avatar</label>
            <div className="flex gap-2 flex-wrap">
              {AVATAR_OPTIONS.map((avatar) => (
                <button
                  key={avatar}
                  type="button"
                  onClick={() => setFormData({ ...formData, avatar_emoji: avatar })}
                  className={`w-10 h-10 rounded-lg text-2xl flex items-center justify-center transition-all ${
                    formData.avatar_emoji === avatar
                      ? 'bg-indigo-100 border-2 border-indigo-500'
                      : 'bg-gray-100 border border-gray-200 hover:bg-gray-200'
                  }`}
                >
                  {avatar}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Color del Tema</label>
            <div className="flex gap-2">
              {THEME_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setFormData({ ...formData, theme_color: color })}
                  className={`w-8 h-8 rounded-full transition-all ${
                    formData.theme_color === color
                      ? 'ring-2 ring-offset-2 ring-indigo-500'
                      : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Grado</label>
            <input
              type="text"
              value={formData.grade_level}
              onChange={(e) => setFormData({ ...formData, grade_level: e.target.value })}
              placeholder="Ej: 6°"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Fecha de Nacimiento
            </label>
            <input
              type="date"
              value={formData.birth_date}
              onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
            >
              Guardar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
