'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuthStore } from '@/contexts/auth-store';
import { authenticatedFetch } from '@/lib/api';

interface Device {
  // DTO core — Ticket 1.3
  id: string;
  device_id: string;
  created_at: string;
  last_heartbeat_at?: string;
  // Extended fields
  name?: string;
  device_type?: string;
  platform?: string;
  status?: string;
  // DevicesList helpers (key/fecha/online) — returned by API
  key: string; // == device_id
  fecha: string; // == created_at
  online: boolean; // derived from status === 'online'
}

export default function DevicesListClient({ userId }: { userId: string }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const { session } = useAuthStore();

  const REFRESH_INTERVAL_MS = 30_000; // refrescar cada 30s

  useEffect(() => {
    const fetchDevices = async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);

        // No fetchear antes de hidratar el store
        if (!session?.access_token) {
          return;
        }

        // Llamar API Express (authenticatedFetch resuelve base URL + auth)
        const response = await authenticatedFetch('/api/v1/devices/list', {
          method: 'GET',
        });

        if (!response.ok) {
          throw new Error(`Error ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        setDevices(Array.isArray(data) ? data : data.devices || data.data || []);
        setLastRefresh(new Date());
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Error al cargar dispositivos';
        // Solo mostrar error en carga inicial, no en refrescos silenciosos
        if (!silent) setError(message);
        console.error('Error fetching devices:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    };

    if (!session?.access_token) return;

    // Carga inicial
    fetchDevices(false);

    // Refresh automático cada 30s (silent — no muestra spinner)
    const interval = setInterval(() => fetchDevices(true), REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [session?.access_token]);

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'Nunca';
    const date = new Date(dateString);
    return date.toLocaleString('es-ES');
  };

  // Usa el flag `online` devuelto directamente por el API (DTO Ticket 1.3)
  // Fallback: recalcula desde last_heartbeat_at si online no está definido
  const getOnlineStatus = (device: Device) => {
    if (typeof device.online === 'boolean') {
      return device.online ? '🟢 En línea' : '🔴 Sin conexión';
    }
    if (!device.last_heartbeat_at) return '🔴 Sin conexión';
    const diffMinutes = (Date.now() - new Date(device.last_heartbeat_at).getTime()) / 60000;
    return diffMinutes < 2 ? '🟢 En línea' : '🔴 Sin conexión';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-400"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-4 text-red-300">
        <p className="font-medium">Error</p>
        <p className="text-sm">{error}</p>
      </div>
    );
  }

  if (devices.length === 0) {
    return (
      <div className="rounded-lg border border-white/[0.08] bg-[#151B2E] p-8 text-center">
        <p className="text-slate-400">No hay dispositivos registrados</p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-white/[0.08] bg-[#151B2E] overflow-hidden">
      {/* Header con último refresh */}
      <div className="bg-white/[0.03] px-6 py-2 border-b border-white/[0.08] flex items-center justify-between">
        <span className="text-xs text-slate-500">
          {lastRefresh
            ? `Actualizado ${lastRefresh.toLocaleTimeString('es-ES')} · se refresca cada 30s`
            : 'Actualizando...'}
        </span>
      </div>
      <table className="min-w-full divide-y divide-white/[0.06]">
        <thead className="bg-white/[0.03]">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
              Nombre
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
              Plataforma
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
              Último heartbeat
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
              Estado
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-slate-400 uppercase tracking-wider">
              Registrado
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {devices.map((device) => (
            <tr
              key={device.key || device.device_id}
              className="hover:bg-white/[0.03] transition-colors"
            >
              <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-200">
                <Link
                  href={`/admin/internal/devices/${device.device_id}`}
                  className="text-emerald-400 hover:text-emerald-300 hover:underline"
                >
                  {device.name || device.device_id.substring(0, 8)}
                </Link>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">
                {device.device_type || device.platform || 'Desconocido'}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">
                {formatDate(device.last_heartbeat_at)}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">
                {getOnlineStatus(device)}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-400">
                {formatDate(device.fecha || device.created_at)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
