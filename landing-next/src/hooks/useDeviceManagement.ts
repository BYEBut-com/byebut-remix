import { useState, useEffect, useCallback } from 'react';
import { devicesApi, type Device } from '@/lib/api';
import { FamilyChild } from '@/types/dashboard';
import { useRealTimeUpdates } from './useRealTimeUpdates';

interface UseDeviceManagementProps {
  tenantId?: string;
  enableWebSocket?: boolean;
}

interface UseDeviceManagementReturn {
  children: FamilyChild[];
  loading: boolean;
  isRefreshing: boolean;
  error: string | null;
  pausingDeviceId: string | number | null;
  isRealTimeEnabled: boolean;
  loadBackendData: () => Promise<void>;
  toggleChildStatus: (
    childId: string | number
  ) => Promise<
    { success: boolean; error?: string; message?: string; swarmDecisions?: any[] } | undefined
  >;
  handlePauseAll: (
    childDevices: any[]
  ) => Promise<{ success: boolean; error?: string; message?: string }>;
}

function mapDeviceToChild(d: Device, isTransitioning = false): FamilyChild {
  const deviceType =
    d.device_type === 'android'
      ? ('android' as const)
      : d.device_type === 'ios'
        ? ('ios' as const)
        : d.device_type === 'desktop'
          ? ('windows' as const)
          : d.device_type === 'web'
            ? ('windows' as const)
            : ('windows' as const);

  return {
    id: d.id,
    child_name: d.device_name || 'Dispositivo sin nombre',
    name: d.device_name || 'Dispositivo sin nombre',
    age: 0,
    daily_limit_minutes: 0,
    is_paused: d.is_active === false,
    device_type: deviceType,
    curfew_enabled: false,
    app_limits_enabled: false,
    content_filtering_enabled: false,
    created_at: d.created_at || new Date().toISOString(),
    updated_at: d.updated_at || new Date().toISOString(),
    status: d.is_active === false ? 'paused' : 'active',
    enforcementStatus: d.enforcement_status,
    deviceId: d.device_id,
    device: `${deviceType} (${d.device_id})`,
    lastSeenAt: d.last_seen_at,
    isTransitioning,
  };
}

export function useDeviceManagement({
  tenantId,
  enableWebSocket = false,
}: UseDeviceManagementProps = {}): UseDeviceManagementReturn {
  const [children, setChildren] = useState<FamilyChild[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [pausingDeviceId, setPausingDeviceId] = useState<string | number | null>(null);

  // Real-time updates via WebSocket
  const { isConnected: isRealTimeEnabled } = useRealTimeUpdates({
    tenantId,
    enabled: enableWebSocket,
  });

  const loadBackendData = useCallback(async () => {
    try {
      setIsRefreshing(true);
      setError(null);

      const res = await devicesApi.list();

      if (res.error || res.status >= 400) {
        setError(res.error || 'No se pudieron cargar los dispositivos');
        setChildren([]);
        return;
      }

      const devices = res.data?.devices;
      if (!Array.isArray(devices) || devices.length === 0) {
        setChildren([]);
      } else {
        setChildren(devices.map((d: Device) => mapDeviceToChild(d, false)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión');
      setChildren([]);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const toggleChildStatus = useCallback(
    async (childId: string | number) => {
      const targetChild = children.find((c) => c.id === childId);
      if (!targetChild || pausingDeviceId !== null) {
        return { success: false, error: 'Dispositivo no encontrado o ya en proceso' };
      }

      const isPausing = targetChild.status === 'active';
      setPausingDeviceId(childId);

      // Optimistic UI update
      const optimisticStatus = isPausing ? 'paused' : 'active';
      const optimisticEnforcementStatus = isPausing ? 'disabled' : 'active';
      setChildren((prev) =>
        prev.map((child) =>
          child.id === childId
            ? {
                ...child,
                status: optimisticStatus as 'active' | 'paused',
                enforcementStatus: optimisticEnforcementStatus,
                isTransitioning: true,
              }
            : child
        )
      );

      try {
        const res = isPausing
          ? await devicesApi.pause(String(childId))
          : await devicesApi.resume(String(childId));

        if (res.error || !res.data?.device) {
          // Revert optimistic update on error
          setChildren((prev) =>
            prev.map((child) =>
              child.id === childId
                ? {
                    ...child,
                    status: targetChild.status,
                    enforcementStatus: targetChild.enforcementStatus,
                    isTransitioning: false,
                  }
                : child
            )
          );
          return { success: false, error: res.error || 'No se pudo actualizar el dispositivo' };
        }

        // Reconcile with real backend state
        setChildren((prev) =>
          prev.map((child) =>
            child.id === childId ? mapDeviceToChild(res.data!.device, false) : child
          )
        );

        return {
          success: true,
          swarmDecisions: res.data?.swarm_decisions,
          message: isPausing
            ? `Internet pausado en ${targetChild.name}`
            : `Internet reanudado en ${targetChild.name}`,
        };
      } catch {
        // Revert optimistic update on error
        setChildren((prev) =>
          prev.map((child) =>
            child.id === childId
              ? {
                  ...child,
                  status: targetChild.status,
                  enforcementStatus: targetChild.enforcementStatus,
                  isTransitioning: false,
                }
              : child
          )
        );
        return { success: false, error: 'Error de conexión con el servidor' };
      } finally {
        setPausingDeviceId(null);
      }
    },
    [children, pausingDeviceId]
  );

  const handlePauseAll = useCallback(
    async (childDevices: any[]) => {
      const activeDevices = children.filter((c) => c.status === 'active');
      const activeChildDevices = childDevices.filter((d: any) => d.enforcement_status === 'active');

      if (activeDevices.length === 0 && activeChildDevices.length === 0) {
        return { success: false, error: 'No hay dispositivos activos para pausar' };
      }

      let successCount = 0;
      let errorCount = 0;

      // Pausar dispositivos regulares
      for (const child of activeDevices) {
        try {
          const res = await devicesApi.pause(String(child.id));
          if (!res.error && res.data?.device) {
            successCount++;
            setChildren((prev) =>
              prev.map((c) => (c.id === child.id ? mapDeviceToChild(res.data!.device) : c))
            );
          } else {
            errorCount++;
          }
        } catch {
          errorCount++;
        }
      }

      // Pausar dispositivos de menores
      for (const device of activeChildDevices) {
        try {
          const res = await devicesApi.pause(device.id);
          if (!res.error) {
            successCount++;
          } else {
            errorCount++;
          }
        } catch {
          errorCount++;
        }
      }

      if (errorCount === 0) {
        return { success: true, message: `Internet pausado en ${successCount} dispositivo(s)` };
      } else if (successCount > 0) {
        return {
          success: true,
          message: `Pausado en ${successCount} dispositivo(s), ${errorCount} error(es)`,
        };
      } else {
        return { success: false, error: 'No se pudo pausar ningún dispositivo' };
      }
    },
    [children]
  );

  // Initial load and polling
  useEffect(() => {
    loadBackendData();

    // Poll devices every 30 seconds (optimized from 10 seconds)
    // Only poll if WebSocket is not enabled or not connected
    const pollInterval = setInterval(() => {
      if (!isRealTimeEnabled) {
        loadBackendData();
      }
    }, 30000);

    return () => clearInterval(pollInterval);
  }, [loadBackendData, isRealTimeEnabled]);

  return {
    children,
    loading,
    isRefreshing,
    error,
    pausingDeviceId,
    isRealTimeEnabled,
    loadBackendData,
    toggleChildStatus,
    handlePauseAll,
  };
}
