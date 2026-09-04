'use client';

import { useEffect, useState } from 'react';
import { Smartphone, Tablet, Monitor, Tv, Gamepad2, Circle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useRealtime } from '@/hooks/useRealtime';
import type { RealtimeEvent } from '@/types/realtime';

interface Device {
  device_id: string;
  device_name: string;
  device_type: 'phone' | 'tablet' | 'computer' | 'smart_tv' | 'console';
  status: 'online' | 'offline' | 'restricted';
  last_seen: string | null;
}

const DEVICE_ICONS: Record<Device['device_type'], React.ElementType> = {
  phone: Smartphone,
  tablet: Tablet,
  computer: Monitor,
  smart_tv: Tv,
  console: Gamepad2,
};

const STATUS_COLOR: Record<Device['status'], string> = {
  online: 'text-green-500',
  offline: 'text-muted-foreground',
  restricted: 'text-amber-500',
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
      return;
    }
    fetch(`${apiUrl}/api/dashboard/devices?account_id=${accountId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.devices) setDevices(data.devices);
      })
      .catch(() => {})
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
        <Smartphone className="h-8 w-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">No devices registered yet.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-2" aria-label="Device list">
      {/* Connection Status Indicator */}
      <li className="flex items-center justify-between text-xs mb-3 px-1 py-1">
        <span className="text-muted-foreground">Real-time Updates</span>
        <span className={`flex items-center gap-1 ${isConnected ? 'text-green-500' : 'text-yellow-500'}`}>
          <Circle className="h-2 w-2 fill-current" aria-hidden="true" />
          {isConnected ? 'Connected' : 'Connecting...'}
        </span>
      </li>

      {/* Device List */}
      {devices.map((d) => {
        const Icon = DEVICE_ICONS[d.device_type] ?? Smartphone;
        return (
          <li
            key={d.device_id}
            className="flex items-center gap-3 rounded-md border px-3 py-2"
          >
            <Icon
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="flex-1 text-sm font-medium truncate">
              {d.device_name}
            </span>
            <span
              className={`flex items-center gap-1 text-xs ${STATUS_COLOR[d.status]}`}
            >
              <Circle className="h-2 w-2 fill-current" aria-hidden="true" />
              {d.status}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
