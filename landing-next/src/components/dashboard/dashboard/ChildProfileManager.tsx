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

import { useState, useEffect, useCallback } from 'react';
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
import { authenticatedFetch } from '@/lib/api';
import { useConfirm } from '@/components/ui/confirm-dialog';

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

export default function ChildProfileManager(_props: ChildProfileManagerProps) {
  const confirm = useConfirm();
  const [profiles, setProfiles] = useState<ChildProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingProfile, setEditingProfile] = useState<ChildProfile | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [activeTab, setActiveTab] = useState<'profiles' | 'permissions' | 'notifications'>(
    'profiles'
  );

  const fetchProfiles = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await authenticatedFetch('/api/v1/child-profiles');

      if (response.ok) {
        const data = await response.json();
        setProfiles(Array.isArray(data?.profiles) ? data.profiles : []);
      } else {
        setProfiles([]);
        setError('No se pudieron cargar los perfiles. Verifica tu conexión y vuelve a intentar.');
      }
    } catch {
      setProfiles([]);
      setError('No se pudieron cargar los perfiles. Verifica tu conexión y vuelve a intentar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfiles();
  }, [fetchProfiles]);

  if (loading) {
    return (
      <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-white/[0.08] rounded w-1/3" />
          <div className="h-32 bg-white/[0.08] rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-600 to-purple-700 p-6 text-white">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <User className="w-5 h-5" />
            Perfiles y Dispositivos Conectados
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

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-4 bg-red-500/10 px-6 py-4 text-sm text-red-300"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchProfiles}
            className="shrink-0 font-semibold underline underline-offset-2"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-white/[0.08]">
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
                  ? 'text-indigo-300 border-b-2 border-indigo-400 bg-indigo-500/10'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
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
            onEdit={(p) => {
              setEditingProfile(p);
              setShowAddModal(true);
            }}
            onDelete={handleDeleteProfile}
            onToggleActive={(p) => void handleToggleActive(p)}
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

  async function handleDeleteProfile(profileId: string) {
    const ok = await confirm({
      title: 'Eliminar perfil',
      message: '¿Estás seguro de eliminar este perfil?',
      confirmLabel: 'Eliminar',
      cancelLabel: 'Cancelar',
      destructive: true,
    });
    if (!ok) return;
    try {
      const res = await authenticatedFetch(`/api/v1/child-profiles/${profileId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setProfiles((prev) => prev.filter((p) => p.id !== profileId));
      } else {
        setError('No se pudo eliminar el perfil. Intentá de nuevo.');
      }
    } catch {
      setError('No se pudo eliminar el perfil. Verificá tu conexión.');
    }
  }

  async function handleToggleActive(profile: ChildProfile) {
    const next = !profile.is_active;
    try {
      const res = await authenticatedFetch(`/api/v1/child-profiles/${profile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: next }),
      });
      if (res.ok) {
        setProfiles((prev) =>
          prev.map((p) => (p.id === profile.id ? { ...p, is_active: next } : p))
        );
      }
    } catch {
      // Error de red: no cambiar el estado local.
    }
  }

  async function handleSaveProfile(profile: Omit<ChildProfile, 'id' | 'created_at'>) {
    try {
      if (editingProfile) {
        const res = await authenticatedFetch(`/api/v1/child-profiles/${editingProfile.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(profile),
        });
        if (!res.ok) throw new Error('update failed');
        const data = await res.json();
        const updated = data?.profile ?? data;
        setProfiles((prev) =>
          prev.map((p) =>
            p.id === editingProfile.id ? { ...p, ...updated, id: editingProfile.id } : p
          )
        );
      } else {
        const res = await authenticatedFetch('/api/v1/child-profiles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(profile),
        });
        if (!res.ok) throw new Error('create failed');
        const data = await res.json();
        const created = data?.profile ?? data;
        if (created?.id) {
          setProfiles((prev) => [...prev, created as ChildProfile]);
        } else {
          await fetchProfiles();
        }
      }
      setShowAddModal(false);
      setEditingProfile(null);
    } catch {
      setError('No se pudo guardar el perfil. Intentá de nuevo.');
    }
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
  onToggleActive: (profile: ChildProfile) => void;
}) {
  return (
    <div className="space-y-4">
      {profiles.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <User className="w-16 h-16 mx-auto mb-4 text-slate-600" />
          <p className="text-lg font-medium text-slate-300">No hay perfiles configurados</p>
          <p className="text-sm mt-2 text-slate-500">Crea el primer perfil para empezar</p>
        </div>
      ) : (
        profiles.map((profile) => (
          <div
            key={profile.id}
            className={`border rounded-xl p-4 transition-all ${
              profile.is_active
                ? 'border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.04]'
                : 'border-white/[0.05] bg-white/[0.01] opacity-60'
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
                    <h4 className="font-semibold text-white">{profile.display_name}</h4>
                    <p className="text-sm text-slate-500">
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
                      onClick={() => onToggleActive(profile)}
                      className={`p-2 rounded-lg transition-colors ${
                        profile.is_active
                          ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                          : 'bg-white/[0.08] text-slate-300 hover:bg-white/[0.12]'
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
                      className="p-2 bg-blue-500/15 text-blue-300 rounded-lg hover:bg-blue-500/25 transition-colors"
                      title="Editar"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onDelete(profile.id)}
                      className="p-2 bg-red-500/15 text-red-300 rounded-lg hover:bg-red-500/25 transition-colors"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Quick Stats */}
                <div className="flex gap-4 mt-3">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Shield className="w-3 h-3" />
                    <span>
                      {profile.permissions.can_request_extra_time
                        ? 'Puede pedir tiempo extra'
                        : 'Sin tiempo extra'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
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
        <div key={profile.id} className="border border-white/[0.08] rounded-xl p-4 bg-white/[0.02]">
          <div className="flex items-center gap-3 mb-4">
            <div className="text-2xl">{profile.avatar_emoji}</div>
            <h4 className="font-semibold text-white">{profile.display_name}</h4>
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
            <div className="flex items-center justify-between py-2 border-b border-white/[0.05]">
              <div className="flex items-center gap-2 text-sm text-slate-300">
                <Clock className="w-4 h-4" />
                <span>Override máximo de tiempo diario</span>
              </div>
              <span className="text-sm font-medium text-white">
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
    <div className="flex items-center justify-between py-2 border-b border-white/[0.05]">
      <div className="flex items-center gap-2 text-sm text-slate-300">
        <Icon className="w-4 h-4" />
        <span>{label}</span>
      </div>
      {value ? (
        <Check className="w-4 h-4 text-emerald-400" />
      ) : (
        <X className="w-4 h-4 text-slate-600" />
      )}
    </div>
  );
}

function NotificationsTab({ profiles }: { profiles: ChildProfile[] }) {
  return (
    <div className="space-y-4">
      {profiles.map((profile) => (
        <div key={profile.id} className="border border-white/[0.08] rounded-xl p-4 bg-white/[0.02]">
          <div className="flex items-center gap-3 mb-4">
            <div className="text-2xl">{profile.avatar_emoji}</div>
            <h4 className="font-semibold text-white">{profile.display_name}</h4>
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
    <div className="flex items-center justify-between py-2 border-b border-white/[0.05]">
      <span className="text-sm text-slate-300">{label}</span>
      {value ? (
        <Check className="w-4 h-4 text-emerald-400" />
      ) : (
        <X className="w-4 h-4 text-slate-600" />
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
      <div className="bg-[#151B2E] rounded-2xl p-6 max-w-md w-full mx-4 border border-white/[0.08]">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-xl font-bold text-white">
            {profile ? 'Editar Perfil' : 'Nuevo Perfil'}
          </h3>
          <button onClick={onClose} className="text-slate-500 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2" htmlFor="fld-nombre">
              Nombre
            </label>
            <input
              id="fld-nombre"
              type="text"
              value={formData.display_name}
              onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
              className="w-full px-3 py-2 border border-white/[0.12] rounded-lg bg-white/[0.04] text-white placeholder:text-slate-500 focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              required
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-300 mb-2">Avatar</span>
            <div className="flex gap-2 flex-wrap">
              {AVATAR_OPTIONS.map((avatar) => (
                <button
                  key={avatar}
                  type="button"
                  onClick={() => setFormData({ ...formData, avatar_emoji: avatar })}
                  className={`w-10 h-10 rounded-lg text-2xl flex items-center justify-center transition-all ${
                    formData.avatar_emoji === avatar
                      ? 'bg-indigo-500/20 border-2 border-indigo-400'
                      : 'bg-white/[0.06] border border-white/[0.08] hover:bg-white/[0.1]'
                  }`}
                >
                  {avatar}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-300 mb-2">Color del Tema</span>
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
            <label className="block text-sm font-medium text-slate-300 mb-2" htmlFor="fld-grado">
              Grado
            </label>
            <input
              id="fld-grado"
              type="text"
              value={formData.grade_level}
              onChange={(e) => setFormData({ ...formData, grade_level: e.target.value })}
              placeholder="Ej: 6°"
              className="w-full px-3 py-2 border border-white/[0.12] rounded-lg bg-white/[0.04] text-white placeholder:text-slate-500 focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          <div>
            <label
              className="block text-sm font-medium text-slate-300 mb-2"
              htmlFor="fld-fecha-de-nacimiento"
            >
              Fecha de Nacimiento
            </label>
            <input
              id="fld-fecha-de-nacimiento"
              type="date"
              value={formData.birth_date}
              onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
              className="w-full px-3 py-2 border border-white/[0.12] rounded-lg bg-white/[0.04] text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-white/[0.12] rounded-lg text-slate-300 hover:bg-white/[0.03] transition-colors"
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
