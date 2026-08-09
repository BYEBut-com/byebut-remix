import { useState, useEffect } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

interface ConnectivityManagerProps {
  tenantId?: string;
  notificationPreferences?: {
    emailAlerts: boolean;
    connectivityAlerts: boolean;
    curfewAlerts: boolean;
  };
  onConnectivityAlertsChange?: (alerts: string[]) => void;
}

export function useConnectivityManager({ tenantId, notificationPreferences, onConnectivityAlertsChange }: ConnectivityManagerProps) {
  const [connectivityAlerts, setConnectivityAlerts] = useState<string[]>([]);
  const [sidecarDownTimestamp, setSidecarDownTimestamp] = useState<Date | null>(null);
  const [lastSidecarConnection, setLastSidecarConnection] = useState<Date | null>(null);

  const pollHeartbeatStatus = async () => {
    if (!tenantId || !notificationPreferences?.connectivityAlerts) return;

    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const token = localStorage.getItem('token');
      
      if (!token) return;

      const response = await fetch(`${backendUrl}/api/heartbeat/status`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        const devices = data.devices || [];
        
        const newAlerts: string[] = [];
        devices.forEach((device: any) => {
          if (device.heartbeat_status === 'critical' || device.heartbeat_status === 'offline') {
            const alertMsg = `${device.device_name} (${device.device_id}) está ${device.heartbeat_status === 'critical' ? 'crítico' : 'desconectado'}`;
            if (!connectivityAlerts.includes(alertMsg)) {
              newAlerts.push(alertMsg);
            }
          }
        });

        if (newAlerts.length > 0) {
          setConnectivityAlerts(prev => [...prev, ...newAlerts]);
          onConnectivityAlertsChange?.([...connectivityAlerts, ...newAlerts]);
        }
      }
    } catch (err) {
      console.error('Failed to poll heartbeat status:', err);
    }
  };

  useEffect(() => {
    if (!tenantId || !notificationPreferences?.connectivityAlerts) return;

    const interval = setInterval(pollHeartbeatStatus, 60000); // Poll every minute
    return () => clearInterval(interval);
  }, [tenantId, notificationPreferences?.connectivityAlerts]);

  return {
    connectivityAlerts,
    setConnectivityAlerts,
    sidecarDownTimestamp,
    setSidecarDownTimestamp,
    lastSidecarConnection,
    setLastSidecarConnection,
  };
}