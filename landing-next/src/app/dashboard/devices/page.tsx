'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Smartphone,
  Laptop,
  Tv,
  Tablet,
  RefreshCw,
  ArrowLeft,
  Wifi,
  WifiOff,
  HardDrive,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface DeviceItem {
  id: string;
  device_id: string;
  name?: string;
  device_type?: 'laptop' | 'tv' | 'tablet' | 'phone' | 'other';
  storage_mode?: 'local' | 'cloud' | 'hybrid';
  status?: string;
  last_seen?: string;
  updated_at?: string;
}

function getDeviceIcon(type?: string) {
  switch (type) {
    case 'laptop':
      return Laptop;
    case 'tv':
      return Tv;
    case 'tablet':
      return Tablet;
    default:
      return Smartphone;
  }
}

export default function DashboardDevicesPage() {
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/devices');
      if (!res.ok) {
        throw new Error(`No se pudieron cargar los dispositivos (${res.status})`);
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : Array.isArray(data?.devices) ? data.devices : [];
      setDevices(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar dispositivos');
      setDevices([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-emerald-400 transition-colors mb-2"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver al dashboard
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight text-white flex items-center gap-2.5">
              <Smartphone className="h-6 w-6 text-emerald-400" />
              Dispositivos
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Equipos vinculados a tu cuenta y su modo de almacenamiento.
            </p>
          </div>

          <button
            type="button"
            onClick={loadDevices}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-36 rounded-xl border border-zinc-800 bg-zinc-900/60 animate-pulse p-5"
              />
            ))}
          </div>
        ) : devices.length === 0 ? (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-10 text-center">
            <Smartphone className="mx-auto h-10 w-10 text-zinc-600 mb-3" />
            <h2 className="text-base font-medium text-zinc-200">No hay dispositivos vinculados</h2>
            <p className="text-sm text-zinc-400 mt-1">
              Cuando registres un equipo con tu cuenta, aparecerá acá con su estado en tiempo real.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {devices.map((device) => {
              const Icon = getDeviceIcon(device.device_type);
              const isOnline = device.status === 'online' || device.status === 'active';
              return (
                <div
                  key={device.id || device.device_id}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-5 hover:border-emerald-500/30 transition-colors space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg bg-emerald-500/10 p-2.5 text-emerald-400 border border-emerald-500/20">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-medium text-white text-sm">
                          {device.name || device.device_id}
                        </h3>
                        <p className="text-xs text-zinc-500 capitalize">
                          {device.device_type || 'dispositivo'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        isOnline
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                      }`}
                    >
                      {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                      {isOnline ? 'En línea' : 'Inactivo'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 text-xs text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <HardDrive className="h-3.5 w-3.5 text-zinc-500" />
                      Modo:{' '}
                      <strong className="text-zinc-200">{device.storage_mode || 'cloud'}</strong>
                    </span>
                    <span className="text-zinc-500 truncate max-w-[120px]">{device.device_id}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
