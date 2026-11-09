import { useState, useCallback, useEffect } from 'react';
import { childDevicesApi, screenTimeApi, type ChildDevice } from '@/lib/api';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useAuthStore } from '@/contexts/auth-store';

interface UseChildDevicesProps {
  tenantId?: string;
}

interface UseChildDevicesReturn {
  childDevices: ChildDevice[];
  childDevicesScreenTime: Record<string, { total_minutes: number; session_count: number }>;
  showLinkModal: boolean;
  linkRegistrationCode: string;
  linkingDeviceId: string | null;
  loadChildDevices: () => Promise<void>;
  handleLinkDevice: () => Promise<{ success: boolean; message?: string; error?: string }>;
  handlePauseChildDevice: (
    deviceId: string
  ) => Promise<{ success: boolean; message?: string; error?: string }>;
  handleResumeChildDevice: (
    deviceId: string
  ) => Promise<{ success: boolean; message?: string; error?: string }>;
  handleAddExtraTime: () => Promise<{ success: boolean; message?: string; error?: string }>;
  setShowLinkModal: (show: boolean) => void;
  setLinkRegistrationCode: (code: string) => void;
  setLinkingDeviceId: (id: string | null) => void;
}

export function useChildDevices({ tenantId }: UseChildDevicesProps = {}): UseChildDevicesReturn {
  const [childDevices, setChildDevices] = useState<ChildDevice[]>([]);
  const [childDevicesScreenTime, setChildDevicesScreenTime] = useState<
    Record<string, { total_minutes: number; session_count: number }>
  >({});
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkRegistrationCode, setLinkRegistrationCode] = useState('');
  const [linkingDeviceId, setLinkingDeviceId] = useState<string | null>(null);

  const loadChildDevices = useCallback(async () => {
    try {
      const res = await childDevicesApi.list();
      if (!res.error && res.data?.devices) {
        setChildDevices(res.data.devices);

        // Load screen time for each device
        const screenTimeData: Record<string, { total_minutes: number; session_count: number }> = {};
        for (const device of res.data.devices) {
          try {
            const screenTimeRes = await screenTimeApi.getToday(device.device_id);
            if (!screenTimeRes.error && screenTimeRes.data) {
              screenTimeData[device.device_id] = {
                total_minutes: screenTimeRes.data.total_minutes,
                session_count: screenTimeRes.data.session_count,
              };
            }
          } catch (err) {
            console.error(`Failed to load screen time for device ${device.device_id}:`, err);
          }
        }
        setChildDevicesScreenTime(screenTimeData);
      }
    } catch (err) {
      console.error('Failed to load child devices:', err);
    }
  }, []);

  const handleLinkDevice = useCallback(async () => {
    if (!linkRegistrationCode.trim()) {
      return { success: false, error: 'Ingresa un código de registro de 6 caracteres' };
    }

    try {
      const res = await childDevicesApi.linkByCode(linkRegistrationCode.trim());
      if (res.error) {
        return { success: false, error: res.error || 'Código de registro inválido o expirado' };
      }

      await loadChildDevices();
      return { success: true, message: 'Dispositivo vinculado correctamente' };
    } catch (err) {
      return { success: false, error: 'Error al vincular dispositivo' };
    }
  }, [linkRegistrationCode, loadChildDevices]);

  const handlePauseChildDevice = useCallback(
    async (deviceId: string) => {
      try {
        const res = await childDevicesApi.pause(deviceId);
        if (res.error) {
          return { success: false, error: res.error || 'No se pudo pausar el dispositivo' };
        }

        await loadChildDevices();
        return { success: true, message: 'Dispositivo pausado correctamente' };
      } catch (err) {
        return { success: false, error: 'Error al pausar dispositivo' };
      }
    },
    [loadChildDevices]
  );

  const handleResumeChildDevice = useCallback(
    async (deviceId: string) => {
      try {
        const res = await childDevicesApi.resume(deviceId);
        if (res.error) {
          return { success: false, error: res.error || 'No se pudo reanudar el dispositivo' };
        }

        await loadChildDevices();
        return { success: true, message: 'Dispositivo reanudado correctamente' };
      } catch (err) {
        return { success: false, error: 'Error al reanudar dispositivo' };
      }
    },
    [loadChildDevices]
  );

  const handleAddExtraTime = useCallback(async () => {
    if (childDevices.length === 0) {
      return {
        success: false,
        error: 'No hay dispositivos de menores vinculados para agregar tiempo extra',
      };
    }

    const targetDevice = childDevices[0];

    try {
      const res = await childDevicesApi.addExtraTime(targetDevice.id);
      if (res.error) {
        return { success: false, error: res.error || 'No se pudo agregar tiempo extra' };
      }

      await loadChildDevices();
      return {
        success: true,
        message: `Se agregaron ${res.data?.extra_minutes || 30} minutos de tiempo extra`,
      };
    } catch (err) {
      return { success: false, error: 'Error al agregar tiempo extra' };
    }
  }, [childDevices, loadChildDevices]);

  // WebSocket unificado para sincronización instantánea de políticas y estado de bloqueo
  const wsUrl =
    process.env.NEXT_PUBLIC_WS_URL ||
    (typeof window !== 'undefined'
      ? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.hostname}:8082`
      : 'ws://localhost:8082');

  const session = useAuthStore((s) => s.session);
  const { on, off } = useWebSocket({
    url: wsUrl,
    token: session?.access_token,
    accountId: session?.user?.id,
    autoReconnect: true,
  });

  useEffect(() => {
    const handlePolicyUpdate = (payload: any) => {
      if (!payload) return;
      const { deviceId, childDeviceId, action, enforcement_status } = payload;
      // Actualización optimista inmediata en memoria
      setChildDevices((prev) =>
        prev.map((d) => {
          if (d.id === childDeviceId || d.device_id === deviceId) {
            return {
              ...d,
              enforcement_status:
                enforcement_status ||
                (action === 'block_now' || action === 'bedtime_mode' ? 'paused' : 'active'),
            };
          }
          return d;
        })
      );
      // Reconciliación en segundo plano
      loadChildDevices();
    };

    on('device_policy_update', handlePolicyUpdate);
    on('enforcement_status_changed', handlePolicyUpdate);

    return () => {
      off('device_policy_update', handlePolicyUpdate);
      off('enforcement_status_changed', handlePolicyUpdate);
    };
  }, [on, off, loadChildDevices]);

  return {
    childDevices,
    childDevicesScreenTime,
    showLinkModal,
    linkRegistrationCode,
    linkingDeviceId,
    loadChildDevices,
    handleLinkDevice,
    handlePauseChildDevice,
    handleResumeChildDevice,
    handleAddExtraTime,
    setShowLinkModal,
    setLinkRegistrationCode,
    setLinkingDeviceId,
  };
}
