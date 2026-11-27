'use client';

import { useEffect, useState } from 'react';
import { Smartphone, Tablet, Monitor, Tv, Gamepad2, Circle, AlertCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useRealtime } from '@/hooks/useRealtime';
import { useAuth } from '@/contexts/AuthContext';
import { useResolvedAccountId } from '@/hooks/useResolvedAccountId';
import type { RealtimeEvent } from '@/types/realtime';

interface Device {
  device_id: string;
  device_name: string;
  device_type: 'phone' | 'tablet' | 'computer' | 'smart_tv' | 'console' | 'laptop' | 'tv' | 'other';
  status: 'online' | 'offline' | 'locked' | 'suspended' | 'restricted';
  last_seen: string | null;
}

// Shape devuelto por GET /api/v1/devices/list (user-scoped, owner_id)
interface DeviceListItem {
  device_id?: string;
  id?: string;
  device_name?: string;
  name?: string;
  device_type?: string;
  status?: string;
  last_heartbeat?: string | null;
  last_seen?: string | null;
}

function normalizeDevice(d: DeviceListItem): Device {
  const deviceType = (d.device_type ?? 'other') as Device['device_type'];
  const status = (d.status ?? 'offline') as Device['status'];
  return {
    device_id: d.device_id ?? d.id ?? '',
    device_name: d.device_name ?? d.name ?? 'Dispositivo',
    device_type: deviceType in DEVICE_ICONS ? deviceType : 'other',
    status: status in STATUS_COLOR ? status : 'offline',
    last_seen: d.last_seen ?? d.last_heartbeat ?? null,
  };
}

const DEVICE_ICONS: Record<Device['device_type'], React.ElementType> = {
  phone: Smartphone,
  tablet: Tablet,
  computer: Monitor,
  laptop: Monitor,
  smart_tv: Tv,
  tv: Tv,
  console: Gamepad2,
  other: Monitor,
};

const STATUS_COLOR: Record<Device['status'], string> = {
  online: 'text-[#10B981]',
  offline: 'text-slate-500',
  locked: 'text-amber-400',
  suspended: 'text-amber-400',
  restricted: 'text-amber-400',
};

/**
 * DeviceStatusWidget - Real-time Device Monitoring
 *
 * Displays a list of registered devices with their current status (online/offline/restricted).
 * Subscribes to WebSocket device_status events for real-time updates.
 *
 * **Requirements Implemented:**
 * - Requirement 7.4: Subscribe to device_status_update events
 * - Requirement 7.8: Automatic WebSocket reconnection
 *
 * **Event Flow:**
 * 1. Component mounts → initial fetch from API
 * 2. useRealtime connects to WebSocket
 * 3. WebSocket server broadcasts device_status_update events
 * 4. onEvent callback updates device status in state without re-fetching
 */
export function DeviceStatusWidget({ accountId: accountIdProp }: { accountId?: string }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const { session } = useAuth();
  const accessToken = session?.access_token;
  const { accountId, loading: accountLoading } = useResolvedAccountId(accountIdProp);

  // Subscribe to real-time device status updates (Requirement 7.4)
  const { isConnected } = useRealtime({
    accountId: accountId || '',
    onEvent: (event: RealtimeEvent) => {
      // Handle device_status_update events
      if (event.type === 'device_status_update') {
        const { device_id, status, last_seen } = event.data;

        // Update specific device in local state
        setDevices((prev) =>
          prev.map((device) =>
            device.device_id === device_id
              ? { ...device, status, last_seen: last_seen || new Date().toISOString() }
              : device
          )
        );
      }
    },
  });

  // Initial fetch de dispositivos (user-scoped, owner_id — mismo endpoint
  // que /admin/internal/devices). No depende de accounts: un usuario sin cuenta
  // igual ve sus dispositivos registrados.
  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiUrl || !accessToken) {
      setLoading(false);
      setError(true);
      setDevices([]);
      return;
    }
    fetch(`${apiUrl}/api/v1/devices/list?limit=20`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => {
        if (!r.ok) throw new Error('API error');
        return r.json();
      })
      .then((data) => {
        const list: DeviceListItem[] = Array.isArray(data?.devices) ? data.devices : [];
        setDevices(list.map(normalizeDevice).filter((d) => d.device_id));
        setError(false);
      })
      .catch((err) => {
        console.error('[DeviceStatusWidget] Error fetching devices:', err);
        setError(true);
        setDevices([]);
      })
      .finally(() => setLoading(false));
  }, [accessToken]);

  if (loading || accountLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-10 w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (devices.length === 0) {
    const message = !accessToken
      ? 'Iniciá sesión para ver tus dispositivos.'
      : error
        ? 'No se pudieron cargar los dispositivos.'
        : 'No hay dispositivos registrados aún.';
    return (
      <div className="flex flex-col items-center justify-center min-h-[80px] text-center gap-2">
        <Smartphone className="h-8 w-8 text-slate-500" />
        <p className="text-sm text-slate-400">{message}</p>
      </div>
    );
  }

  return (
    <ul className="space-y-2" aria-label="Device list">
      {/* Error Banner */}
      {error && (
        <li className="flex items-center gap-2 text-xs text-amber-400 bg-amber-500/10 px-2 py-1 rounded">
          <AlertCircle className="w-3 h-3" />
          <span>Datos posiblemente desactualizados — reconectando con el servidor.</span>
        </li>
      )}

      {/* Connection Status Indicator */}
      <li className="flex items-center justify-between text-xs mb-3 px-1 py-1">
        <span className="text-slate-500">Actualizaciones en tiempo real</span>
        <span
          className={`flex items-center gap-1 ${isConnected ? 'text-emerald-400' : 'text-amber-400'}`}
        >
          <Circle className="h-2 w-2 fill-current" aria-hidden="true" />
          {isConnected ? 'Conectado' : 'Conectando...'}
        </span>
      </li>

      {/* Device List */}
      {devices.map((d) => {
        const Icon = DEVICE_ICONS[d.device_type] ?? Smartphone;
        return (
          <li
            key={d.device_id}
            className="flex items-center gap-3 rounded-md border border-white/[0.08] bg-[#0F1422] px-3 py-2 hover:border-emerald-500/30 transition-colors"
          >
            <Icon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="flex-1 text-sm font-medium truncate text-slate-200">
              {d.device_name}
            </span>
            <span className={`flex items-center gap-1 text-xs ${STATUS_COLOR[d.status]}`}>
              <Circle className="h-2 w-2 fill-current" aria-hidden="true" />
              {d.status === 'online'
                ? 'En línea'
                : d.status === 'offline'
                  ? 'Desconectado'
                  : 'Restringido'}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
