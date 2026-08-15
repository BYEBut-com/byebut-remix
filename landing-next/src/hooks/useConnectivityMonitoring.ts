import { useState, useEffect, useCallback } from 'react';

interface UseConnectivityMonitoringProps {
  tenantId?: string;
  notificationPreferences?: {
    emailAlerts: boolean;
    connectivityAlerts: boolean;
    curfewAlerts: boolean;
  };
}

interface UseConnectivityMonitoringReturn {
  connectivityAlerts: string[];
  sidecarDownTimestamp: Date | null;
  lastSidecarConnection: Date | null;
  nativeSetupStatus: Record<string, 'configured' | 'pending' | 'skipped'>;
  addConnectivityAlert: (alert: string) => void;
  dismissConnectivityAlert: (alert: string) => void;
  clearConnectivityAlerts: () => void;
  updateSidecarDownTimestamp: (timestamp: Date | null) => void;
  updateLastSidecarConnection: (timestamp: Date | null) => void;
}

export function useConnectivityMonitoring({ 
  tenantId, 
  notificationPreferences = { emailAlerts: true, connectivityAlerts: true, curfewAlerts: true }
}: UseConnectivityMonitoringProps = {}): UseConnectivityMonitoringReturn {
  const [connectivityAlerts, setConnectivityAlerts] = useState<string[]>([]);
  const [sidecarDownTimestamp, setSidecarDownTimestamp] = useState<Date | null>(null);
  const [lastSidecarConnection, setLastSidecarConnection] = useState<Date | null>(null);
  const [nativeSetupStatus, setNativeSetupStatus] = useState<Record<string, 'configured' | 'pending' | 'skipped'>>({});

  const addConnectivityAlert = useCallback((alert: string) => {
    setConnectivityAlerts(prev => {
      if (!prev.includes(alert)) {
        return [...prev, alert];
      }
      return prev;
    });
  }, []);

  const dismissConnectivityAlert = useCallback((alert: string) => {
    setConnectivityAlerts(prev => prev.filter(a => a !== alert));
  }, []);

  const clearConnectivityAlerts = useCallback(() => {
    setConnectivityAlerts([]);
  }, []);

  const updateSidecarDownTimestamp = useCallback((timestamp: Date | null) => {
    setSidecarDownTimestamp(timestamp);
  }, []);

  const updateLastSidecarConnection = useCallback((timestamp: Date | null) => {
    setLastSidecarConnection(timestamp);
  }, []);

  // Poll heartbeat status for connectivity alerts (optimized from 30s to 60s)
  useEffect(() => {
    if (!tenantId || !notificationPreferences.connectivityAlerts) return;

    const pollHeartbeatStatus = async () => {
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
          
          // Check for critical/offline devices and create alerts
          const newAlerts: string[] = [];
          devices.forEach((device: any) => {
            if (device.heartbeat_status === 'critical' || device.heartbeat_status === 'offline') {
              const alertMsg = `${device.device_name} (${device.device_id}) está ${device.heartbeat_status === 'critical' ? 'crítico' : 'desconectado'}`;
              addConnectivityAlert(alertMsg);
            }
          });

          // Auto-dismiss alerts after 10 seconds
          if (newAlerts.length > 0) {
            setTimeout(() => {
              newAlerts.forEach(alert => dismissConnectivityAlert(alert));
            }, 10000);
          }
        }
      } catch (err) {
        console.error('Failed to poll heartbeat status:', err);
      }
    };

    // Poll every 60 seconds (optimized from 30 seconds)
    const interval = setInterval(pollHeartbeatStatus, 60000);
    pollHeartbeatStatus(); // Initial check

    return () => clearInterval(interval);
  }, [tenantId, notificationPreferences.connectivityAlerts, addConnectivityAlert, dismissConnectivityAlert]);

  // Check native setup status periodically (5 minutes is reasonable)
  useEffect(() => {
    if (!tenantId) return;

    const checkNativeSetupStatus = async () => {
      try {
        const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
        const token = localStorage.getItem('token');
        
        if (!token) return;

        const response = await fetch(`${backendUrl}/api/child-devices`, {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (response.ok) {
          const data = await response.json();
          const devices = data.devices || [];
          
          // Update native setup status based on device data
          const newStatus: Record<string, 'configured' | 'pending' | 'skipped'> = {};
          devices.forEach((device: any) => {
            if (device.native_setup_configured) {
              newStatus[device.id] = 'configured';
            } else if (device.native_setup_skipped) {
              newStatus[device.id] = 'skipped';
            } else {
              newStatus[device.id] = 'pending';
            }
          });
          
          setNativeSetupStatus(newStatus);
        }
      } catch (err) {
        console.error('Failed to check native setup status:', err);
      }
    };

    // Check every 5 minutes
    const interval = setInterval(checkNativeSetupStatus, 5 * 60 * 1000);
    checkNativeSetupStatus(); // Initial check

    return () => clearInterval(interval);
  }, [tenantId]);

  return {
    connectivityAlerts,
    sidecarDownTimestamp,
    lastSidecarConnection,
    nativeSetupStatus,
    addConnectivityAlert,
    dismissConnectivityAlert,
    clearConnectivityAlerts,
    updateSidecarDownTimestamp,
    updateLastSidecarConnection,
  };
}