/**
 * ChildDeviceManager Component
 * @ts-nocheck
 */
import { useState, useEffect } from 'react';
import { childDevicesApi, type ChildDevice } from '../../../lib/lib/api';

export function useChildDeviceManager(tenantId?: string) {
  const [childDevices, setChildDevices] = useState<ChildDevice[]>([]);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkRegistrationCode, setLinkRegistrationCode] = useState('');
  const [linkingDeviceId, setLinkingDeviceId] = useState<string | null>(null);
  const [childDevicesScreenTime, setChildDevicesScreenTime] = useState<Record<string, { total_minutes: number; session_count: number }>>({});

  const fetchChildDevices = async () => {
    try {
      const response = await childDevicesApi.list();
      if (response.data) {
        setChildDevices(response.data.devices);
      }
    } catch (err) {
      console.error('Failed to fetch child devices:', err);
    }
  };

  const handleLinkDevice = async (registrationCode: string) => {
    try {
      setLinkingDeviceId(registrationCode);
      const response = await childDevicesApi.linkByCode(registrationCode);
      if (response.data) {
        await fetchChildDevices();
        setShowLinkModal(false);
        setLinkRegistrationCode('');
      }
    } catch (err) {
      console.error('Failed to link device:', err);
    } finally {
      setLinkingDeviceId(null);
    }
  };

  const handleUnlinkDevice = async (deviceId: string) => {
    try {
      await childDevicesApi.delete(deviceId);
      await fetchChildDevices();
    } catch (err) {
      console.error('Failed to unlink device:', err);
    }
  };

  const fetchScreenTimeData = async () => {
    try {
      const screenTimeData: Record<string, { total_minutes: number; session_count: number }> = {};
      
      for (const device of childDevices) {
        const response = await childDevicesApi.getScreenTime(device.id);
        if (response.data) {
          screenTimeData[device.id] = response.data;
        }
      }
      
      setChildDevicesScreenTime(screenTimeData);
    } catch (err) {
      console.error('Failed to fetch screen time data:', err);
    }
  };

  useEffect(() => {
    fetchChildDevices();
  }, [tenantId]);

  useEffect(() => {
    if (childDevices.length > 0) {
      fetchScreenTimeData();
    }
  }, [childDevices]);

  return {
    childDevices,
    showLinkModal,
    setShowLinkModal,
    linkRegistrationCode,
    setLinkRegistrationCode,
    linkingDeviceId,
    childDevicesScreenTime,
    handleLinkDevice,
    handleUnlinkDevice,
    fetchChildDevices,
  };
}