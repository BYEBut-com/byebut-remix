'use client';

import { useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { User, Bell, Shield, Globe, Palette, Save, Loader2 } from 'lucide-react';
import { Button, Input, Label } from '@/components/ui';
import Link from 'next/link';

export default function SettingsPage() {
  const { user, isAuthenticated } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);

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
    setLoading(true);
    setSaved(false);
    // Simulate API call
    await new Promise((resolve) => setTimeout(resolve, 1000));
    setLoading(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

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
                defaultValue={user?.user_metadata?.displayName || ''}
                placeholder="Tu nombre"
              />
            </div>

            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                defaultValue={user?.email || ''}
                disabled
                className="bg-[#0B0F19]"
              />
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
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="emailNotifications" className="font-medium text-slate-100">
                  Notificaciones por email
                </Label>
                <p className="text-sm text-slate-500">
                  Recibe actualizaciones sobre tus dispositivos
                </p>
              </div>
              <input
                type="checkbox"
                id="emailNotifications"
                name="emailNotifications"
                defaultChecked
                className="w-5 h-5 rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="connectivityAlerts" className="font-medium text-slate-100">
                  Alertas de conectividad
                </Label>
                <p className="text-sm text-slate-500">
                  Notificaciones cuando un dispositivo se desconecta
                </p>
              </div>
              <input
                type="checkbox"
                id="connectivityAlerts"
                name="connectivityAlerts"
                defaultChecked
                className="w-5 h-5 rounded"
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="screenTimeAlerts" className="font-medium text-slate-100">
                  Alertas de tiempo de pantalla
                </Label>
                <p className="text-sm text-slate-500">Notificaciones cuando se alcanza el límite</p>
              </div>
              <input
                type="checkbox"
                id="screenTimeAlerts"
                name="screenTimeAlerts"
                defaultChecked
                className="w-5 h-5 rounded"
              />
            </div>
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
              <Label htmlFor="currentPassword">Contraseña actual</Label>
              <Input id="currentPassword" type="password" placeholder="••••••••" />
            </div>

            <div>
              <Label htmlFor="newPassword">Nueva contraseña</Label>
              <Input id="newPassword" type="password" placeholder="••••••••" />
            </div>

            <div>
              <Label htmlFor="confirmPassword">Confirmar contraseña</Label>
              <Input id="confirmPassword" type="password" placeholder="••••••••" />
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
              className="w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              defaultValue="es"
            >
              <option value="es">Español</option>
              <option value="en">English</option>
              <option value="pt">Português</option>
            </select>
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
