'use client';

import { useEffect, useState } from 'react';
import { Smartphone, Tablet, Monitor, Tv, Gamepad2, Circle, AlertCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useRealtime } from '@/hooks/useRealtime';
import type { RealtimeEvent } from '@/types/realtime';

interface Device {
  device_id: string;
  device_name: string;
  device_type: 'phone' | 'tablet' | 'computer' | 'smart_tv' | 'console' | 'laptop' | 'tv' | 'other';
  status: 'online' | 'offline' | 'locked' | 'suspended' | 'restricted';
  last_seen: string | null;
}

// Mock data fallback when API fails
const MOCK_DEVICES: Device[] = [
  {
    device_id: 'mock-1',
    device_name: 'iPhone de Juan',
    device_type: 'phone',
    status: 'online',
    last_seen: new Date().toISOString(),
  },
  {
    device_id: 'mock-2',
    device_name: 'iPad Sala',
    device_type: 'tablet',
    status: 'offline',
    last_seen: new Date(Date.now() - 3600000).toISOString(),
  },
];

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
  offline: 'text-[#6B7280]',
  locked: 'text-[#C9A227]',
  suspended: 'text-[#C9A227]',
  restricted: 'text-[#C9A227]',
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
export function DeviceStatusWidget({ accountId }: { accountId?: string }) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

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

  // Initial fetch of devices (Requirement 4.4: Initial load)
  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!apiUrl || !accountId) {
      setLoading(false);
      setError(true);
      setDevices(MOCK_DEVICES);
      return;
    }
    fetch(`${apiUrl}/api/dashboard/devices?account_id=${accountId}`)
      .then((r) => {
        if (!r.ok) throw new Error('API error');
        return r.json();
      })
      .then((data) => {
        if (data?.devices) {
          setDevices(data.devices);
        } else {
          setError(true);
          setDevices(MOCK_DEVICES);
        }
      })
      .catch((err) => {
        console.error('[DeviceStatusWidget] Error fetching devices:', err);
        setError(true);
        setDevices(MOCK_DEVICES); // Fallback to mock data
      })
      .finally(() => setLoading(false));
  }, [accountId]);

  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-10 w-full rounded-md" />
        ))}
      </div>
    );
  }

  if (devices.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[80px] text-center gap-2">
        <Smartphone className="h-8 w-8 text-[#6B7280]" />
        <p className="text-sm text-[#6B7280]">No hay dispositivos registrados aún.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-2" aria-label="Device list">
      {/* Error Banner */}
      {error && (
        <li className="flex items-center gap-2 text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded">
          <AlertCircle className="w-3 h-3" />
          <span>[DEMO] Datos ilustrativos; sin conexión al backend.</span>
        </li>
      )}

      {/* Connection Status Indicator */}
      <li className="flex items-center justify-between text-xs mb-3 px-1 py-1">
        <span className="text-[#6B7280]">Actualizaciones en tiempo real</span>
        <span
          className={`flex items-center gap-1 ${isConnected ? 'text-[#10B981]' : 'text-[#C9A227]'}`}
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
            className="flex items-center gap-3 rounded-md border border-[#E2E8F0] px-3 py-2 hover:border-[#1A5F1A]/30 transition-colors"
          >
            <Icon className="h-4 w-4 shrink-0 text-[#6B7280]" aria-hidden="true" />
            <span className="flex-1 text-sm font-medium truncate text-[#0D1117]">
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
