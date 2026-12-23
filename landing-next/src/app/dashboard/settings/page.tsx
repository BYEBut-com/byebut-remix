'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Settings, ArrowLeft, Shield, HardDrive, Bell, Check } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

type StorageMode = 'local' | 'cloud' | 'hybrid';

interface UserSettings {
  storageMode: StorageMode;
  ecoAlerts: boolean;
  weeklyDigest: boolean;
}

export default function DashboardSettingsPage() {
  const [settings, setSettings] = useState<UserSettings>({
    storageMode: 'cloud',
    ecoAlerts: true,
    weeklyDigest: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadSettings() {
      setLoading(true);
      try {
        const res = await authenticatedFetch('/api/v1/user/preferences');
        if (res.ok) {
          const data = await res.json();
          if (active && data) {
            setSettings({
              storageMode: data.storageMode || 'cloud',
              ecoAlerts: typeof data.ecoAlerts === 'boolean' ? data.ecoAlerts : true,
              weeklyDigest: typeof data.weeklyDigest === 'boolean' ? data.weeklyDigest : false,
            });
          }
        }
      } catch {
        // Fallback to local defaults when preferences endpoint is unavailable
      } finally {
        if (active) setLoading(false);
      }
    }
    loadSettings();
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await authenticatedFetch('/api/v1/user/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      if (!res.ok) {
        throw new Error(`No se pudieron guardar los cambios (${res.status})`);
      }
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar preferencias');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-emerald-400 transition-colors mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al dashboard
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-white flex items-center gap-2.5">
            <Settings className="h-6 w-6 text-emerald-400" />
            Configuración
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Preferencias de tu cuenta, privacidad y almacenamiento.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-5">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <HardDrive className="h-5 w-5 text-emerald-400" />
              <div>
                <h2 className="text-sm font-medium text-white">Modo de almacenamiento</h2>
                <p className="text-xs text-zinc-400">
                  Elegí cómo se procesan y sincronizan los datos de tus dispositivos.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  { id: 'local', title: 'Local', desc: 'Procesamiento local sin egreso' },
                  { id: 'cloud', title: 'Cloud', desc: 'Sincronizado en la nube' },
                  { id: 'hybrid', title: 'Híbrido', desc: 'Local encriptado + sync selectiva' },
                ] as const
              ).map((mode) => {
                const selected = settings.storageMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    disabled={loading}
                    onClick={() => setSettings((prev) => ({ ...prev, storageMode: mode.id }))}
                    className={`rounded-lg border p-3.5 text-left transition-all ${
                      selected
                        ? 'border-emerald-500/60 bg-emerald-500/10 text-white'
                        : 'border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    <div className="text-sm font-medium">{mode.title}</div>
                    <div className="text-xs text-zinc-400 mt-1">{mode.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <Bell className="h-5 w-5 text-emerald-400" />
              <div>
                <h2 className="text-sm font-medium text-white">Notificaciones</h2>
                <p className="text-xs text-zinc-400">Controlá qué alertas querés recibir.</p>
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3.5 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-zinc-200">Alertas de huella CO₂</div>
                <div className="text-xs text-zinc-400">
                  Avisos cuando un equipo supera el consumo habitual.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.ecoAlerts}
                disabled={loading}
                onChange={(e) => setSettings((prev) => ({ ...prev, ecoAlerts: e.target.checked }))}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>

            <label className="flex items-center justify-between gap-4 rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-3.5 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-zinc-200">Resumen semanal</div>
                <div className="text-xs text-zinc-400">
                  Reporte semanal de tiempo de pantalla y puntos ecológicos.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.weeklyDigest}
                disabled={loading}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, weeklyDigest: e.target.checked }))
                }
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="inline-flex items-center gap-1.5 text-xs text-zinc-500">
              <Shield className="h-3.5 w-3.5 text-emerald-500/70" />
              Tus preferencias están protegidas por tu sesión.
            </div>
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors"
            >
              {savedNotice ? (
                <>
                  <Check className="h-4 w-4" />
                  Guardado
                </>
              ) : saving ? (
                'Guardando...'
              ) : (
                'Guardar cambios'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
