'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { useI18nStore } from '@/contexts/i18n-store';
import { supabase } from '@/lib/supabase';
import { User, Bell, Shield, Globe, Save, Loader2, KeyRound } from 'lucide-react';
import { Button, Input, Label } from '@/components/ui';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';

interface NotificationPrefs {
  email_notifications: boolean;
  connectivity_alerts: boolean;
  screen_time_alerts: boolean;
}

const DEFAULT_PREFS: NotificationPrefs = {
  email_notifications: true,
  connectivity_alerts: true,
  screen_time_alerts: true,
};

export default function SettingsPage() {
  const { user, isAuthenticated } = useAuthStore();
  const { currentLang, setCurrentLang } = useI18nStore();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (user) {
      setDisplayName((user.user_metadata?.displayName as string) || '');
      const meta = user.user_metadata?.notification_prefs as Partial<NotificationPrefs> | undefined;
      setPrefs({ ...DEFAULT_PREFS, ...(meta || {}) });
    }
  }, [user]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0F19]">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debes iniciar sesión para acceder a los ajustes</p>
          <Link href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </Link>
        </div>
      </div>
    );
  }

  const handleSave = async () => {
    if (!supabase) {
      toast({
        title: 'Error',
        description: 'Supabase no está configurado',
        variant: 'destructive',
      });
      return;
    }
    setLoading(true);
    setSaved(false);
    try {
      const { error } = await supabase.auth.updateUser({
        data: {
          displayName: displayName.trim(),
          notification_prefs: prefs,
        },
      });
      if (error) throw error;
      setSaved(true);
      toast({
        title: 'Ajustes guardados',
        description: 'Tu perfil y preferencias fueron actualizados.',
      });
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      toast({
        title: 'No se pudo guardar',
        description: err instanceof Error ? err.message : 'Error desconocido',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async () => {
    if (!supabase) return;
    if (newPassword.length < 6) {
      toast({
        title: 'Contraseña muy corta',
        description: 'Debe tener al menos 6 caracteres.',
        variant: 'destructive',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        title: 'Las contraseñas no coinciden',
        description: 'Verificá que ambas sean iguales.',
        variant: 'destructive',
      });
      return;
    }
    setPasswordLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword('');
      setConfirmPassword('');
      toast({
        title: 'Contraseña actualizada',
        description: 'Tu contraseña fue cambiada correctamente.',
      });
    } catch (err) {
      toast({
        title: 'No se pudo cambiar la contraseña',
        description: err instanceof Error ? err.message : 'Error desconocido',
        variant: 'destructive',
      });
    } finally {
      setPasswordLoading(false);
    }
  };

  const togglePref = (key: keyof NotificationPrefs) =>
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="min-h-screen bg-[#0B0F19] py-8">
      <div className="max-w-4xl mx-auto px-4">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-100 mb-2">Ajustes</h1>
          <p className="text-slate-400">Configura tu cuenta y preferencias</p>
        </div>

        {/* Profile Section */}
        <div className="bg-[#151B2E] rounded-xl shadow-sm p-6 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <User className="w-5 h-5 text-slate-400" />
            <h2 className="text-xl font-semibold text-slate-100">Perfil</h2>
          </div>

          <div className="space-y-4">
            <div>
              <Label htmlFor="displayName">Nombre</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Tu nombre"
              />
            </div>

            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={user?.email || ''} disabled className="bg-[#0B0F19]" />
            </div>
          </div>
        </div>

        {/* Notifications Section */}
        <div className="bg-[#151B2E] rounded-xl shadow-sm p-6 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <Bell className="w-5 h-5 text-slate-400" />
            <h2 className="text-xl font-semibold text-slate-100">Notificaciones</h2>
          </div>

          <div className="space-y-4">
            {(
              [
                {
                  key: 'email_notifications' as const,
                  label: 'Notificaciones por email',
                  desc: 'Recibe actualizaciones sobre tus dispositivos',
                },
                {
                  key: 'connectivity_alerts' as const,
                  label: 'Alertas de conectividad',
                  desc: 'Notificaciones cuando un dispositivo se desconecta',
                },
                {
                  key: 'screen_time_alerts' as const,
                  label: 'Alertas de tiempo de pantalla',
                  desc: 'Notificaciones cuando se alcanza el límite',
                },
              ] as const
            ).map((item) => (
              <div key={item.key} className="flex items-center justify-between">
                <div>
                  <Label htmlFor={item.key} className="font-medium text-slate-100">
                    {item.label}
                  </Label>
                  <p className="text-sm text-slate-500">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  id={item.key}
                  checked={prefs[item.key]}
                  onChange={() => togglePref(item.key)}
                  className="w-5 h-5 rounded"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Security Section */}
        <div className="bg-[#151B2E] rounded-xl shadow-sm p-6 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <Shield className="w-5 h-5 text-slate-400" />
            <h2 className="text-xl font-semibold text-slate-100">Seguridad</h2>
          </div>

          <div className="space-y-4">
            <div>
              <Label htmlFor="newPassword">Nueva contraseña</Label>
              <Input
                id="newPassword"
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <div>
              <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Repetí la contraseña"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={handlePasswordChange}
                disabled={passwordLoading || !newPassword || !confirmPassword}
              >
                {passwordLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Actualizando...
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4 mr-2" />
                    Cambiar contraseña
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>

        {/* Language Section */}
        <div className="bg-[#151B2E] rounded-xl shadow-sm p-6 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <Globe className="w-5 h-5 text-slate-400" />
            <h2 className="text-xl font-semibold text-slate-100">Idioma</h2>
          </div>

          <div>
            <Label htmlFor="language">Idioma de la interfaz</Label>
            <select
              id="language"
              className="w-full mt-1 px-3 py-2 border border-white/[0.15] rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-[#0B0F19] text-slate-100"
              value={currentLang}
              onChange={(e) => setCurrentLang(e.target.value as 'es' | 'en' | 'pt')}
            >
              <option value="es">Español</option>
              <option value="en">English</option>
              <option value="pt">Português</option>
            </select>
            <p className="text-xs text-slate-500 mt-1">
              Se guarda en este dispositivo y se aplica al instante.
            </p>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end gap-3">
          <Link href="/dashboard">
            <Button variant="outline">Cancelar</Button>
          </Link>
          <Button onClick={handleSave} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Guardando...
              </>
            ) : saved ? (
              <>
                <Save className="w-4 h-4 mr-2" />
                Guardado
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Guardar cambios
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
