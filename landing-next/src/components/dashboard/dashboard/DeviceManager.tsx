/**
 * DeviceManager Component
 * @ts-nocheck
 */
import { useState, useEffect } from 'react';
import { devicesApi, type Device } from '../../../lib/lib/api';

interface FamilyChild {
  id: string | number;
  name: string;
  age: number;
  screenTimeToday: number | null;
  screenTimeLimit: number | null;
  status: 'active' | 'paused';
  device: string;
  deviceId?: string;
  enforcementStatus?: 'pending' | 'active' | 'disabled' | 'error';
  lastSeenAt?: string | null;
  isTransitioning?: boolean;
}

export function useDeviceManager(tenantId?: string) {
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [children, setChildren] = useState<FamilyChild[]>([]);

  function mapDeviceToChild(d: Device, isTransitioning = false): FamilyChild {
    const typeLabel =
      d.device_type === 'android' ? 'Android'
      : d.device_type === 'ios' ? 'iOS'
      : d.device_type === 'desktop' ? 'Desktop'
      : d.device_type === 'web' ? 'Web'
      : 'Dispositivo';

    // Map enforcement_status from backend to frontend values
    const mappedEnforcementStatus: 'pending' | 'active' | 'disabled' | 'error' = 
      d.enforcement_status === 'locked' ? 'disabled' :
      d.enforcement_status === 'unlocked' ? 'active' :
      d.enforcement_status as 'pending' | 'active' | 'disabled' | 'error';

    return {
      id: d.id,
      name: d.device_name || 'Dispositivo sin nombre',
      age: 0,
      screenTimeToday: null,
      screenTimeLimit: null,
      status: d.is_active === false ? 'paused' : 'active',
      device: `${typeLabel} (${d.device_id})`,
      deviceId: d.device_id,
      enforcementStatus: mappedEnforcementStatus,
      lastSeenAt: d.last_seen_at,
      isTransitioning,
    };
  }

  function mapDeviceToChildForArray(d: Device): FamilyChild {
    return mapDeviceToChild(d, false);
  }

  const fetchDevices = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const response = await devicesApi.list();
      if (response.error) {
        setError(response.error);
      } else if (response.data) {
        const mappedChildren = response.data.devices.map(mapDeviceToChildForArray);
        setChildren(mappedChildren);
      }
    } catch (err) {
      setError('Failed to fetch devices');
      console.error('Device fetch error:', err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchDevices();
  };

  const handlePauseDevice = async (deviceId: string | number) => {
    try {
      await devicesApi.pause(deviceId.toString());
      await fetchDevices();
    } catch (err) {
      console.error('Failed to pause device:', err);
    }
  };

  const handleResumeDevice = async (deviceId: string | number) => {
    try {
      await devicesApi.resume(deviceId.toString());
      await fetchDevices();
    } catch (err) {
      console.error('Failed to resume device:', err);
    }
  };

  useEffect(() => {
    fetchDevices();
  }, [tenantId]);

  return {
    loading,
    isRefreshing,
    error,
    children,
    handleRefresh,
    handlePauseDevice,
    handleResumeDevice,
  };
}