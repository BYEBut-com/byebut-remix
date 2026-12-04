'use client';

import { useEffect, useState } from 'react';
import { Settings, ChevronDown, AlertTriangle, TrendingUp, TrendingDown } from 'lucide-react';
import Link from 'next/link';
import { useAuthStore } from '@/contexts/auth-store';

interface Device {
  id: string;
  device_id: string;
  device_type: string;
}

interface BiologicalMetrics {
  atp_production: number;
  atp_trend: 'up' | 'down' | 'stable';
  membrane_integrity: number;
  oxidative_stress: number;
  apoptosis_risk: number;
}

interface Alert {
  id: string;
  type: 'warning' | 'critical' | 'info';
  title: string;
  description: string;
  timestamp: string;
}

export default function MobilePage() {
  const { user } = useAuthStore();
  const appRole = user?.app_metadata?.role as string | undefined;
  const isInternalAdmin = appRole === 'admin' || appRole === 'super_admin';
  const [devices, setDevices] = useState<Device[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>('');
  const [metrics, setMetrics] = useState<BiologicalMetrics | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [showDeviceMenu, setShowDeviceMenu] = useState(false);

  // Fetch devices
  useEffect(() => {
    const fetchDevices = async () => {
      try {
        const response = await fetch('/api/v1/devices', {
          credentials: 'include',
        });
        if (response.ok) {
          const data = await response.json();
          setDevices(data.devices || []);
          if (data.devices?.length > 0) {
            setSelectedDevice(data.devices[0].id);
          }
        } else if (response.status === 401) {
          // User not authenticated
          setOffline(false);
        }
      } catch (error) {
        console.error('[Mobile] Failed to fetch devices:', error);
        setOffline(true);
      } finally {
        setLoading(false);
      }
    };

    fetchDevices();
  }, []);

  // Fetch metrics for selected device
  useEffect(() => {
    if (!selectedDevice) return;

    const fetchMetrics = async () => {
      try {
        const response = await fetch(`/api/v1/biological/health/${selectedDevice}`, {
          credentials: 'include',
        });
        if (response.ok) {
          const data = await response.json();
          setMetrics({
            atp_production: data.atp_production || 0,
            atp_trend: data.atp_trend || 'stable',
            membrane_integrity: data.membrane_integrity || 0,
            oxidative_stress: data.oxidative_stress || 0,
            apoptosis_risk: data.apoptosis_risk || 0,
          });
          setAlerts(data.alerts?.slice(0, 5) || []);
          setOffline(false);
        } else {
          setOffline(true);
        }
      } catch (error) {
        console.error('[Mobile] Failed to fetch metrics:', error);
        setOffline(true);
      }
    };

    fetchMetrics();
    const interval = setInterval(fetchMetrics, 30000); // Refresh every 30s
    return () => clearInterval(interval);
  }, [selectedDevice]);

  // Handle online/offline
  useEffect(() => {
    const handleOnline = () => setOffline(false);
    const handleOffline = () => setOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const getMetricColor = (value: number, threshold: number) => {
    if (value > threshold) return 'text-red-500';
    if (value > threshold * 0.7) return 'text-yellow-500';
    return 'text-green-500';
  };

  const getTrendIcon = (trend: string) => {
    if (trend === 'up') return <TrendingUp className="w-4 h-4 text-green-500" />;
    if (trend === 'down') return <TrendingDown className="w-4 h-4 text-red-500" />;
    return <span className="w-4 h-4 text-zinc-400">—</span>;
  };

  if (loading) {
    return (
      <div className="flex flex-col h-screen bg-[#09090b] text-white">
        <div className="animate-pulse space-y-4 p-4">
          <div className="h-12 bg-gray-800 rounded" />
          <div className="h-24 bg-gray-800 rounded" />
          <div className="space-y-2">
            <div className="h-20 bg-gray-800 rounded" />
            <div className="h-20 bg-gray-800 rounded" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-[#09090b] text-white overflow-y-auto">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-[#09090b] border-b border-gray-800 px-4 py-3 flex items-center justify-between">
        <div className="text-xl font-bold">ByeBut</div>
        <div className="flex items-center gap-3">
          {isInternalAdmin && (
            <Link href="/admin/internal/settings">
              <button
                className="p-2 hover:bg-gray-900 rounded-lg transition-colors touch-target"
                aria-label="Settings"
              >
                <Settings className="w-5 h-5" />
              </button>
            </Link>
          )}
        </div>
      </header>

      {/* Offline Badge */}
      {offline && (
        <div className="bg-red-900/30 border-b border-red-700 px-4 py-2 text-sm text-red-200">
          📡 Offline — showing cached data
        </div>
      )}

      {/* Device Selector */}
      {devices.length > 0 && (
        <div className="px-4 py-3 border-b border-gray-800">
          <div className="relative">
            <button
              onClick={() => setShowDeviceMenu(!showDeviceMenu)}
              className="w-full flex items-center justify-between bg-gray-900 px-3 py-2 rounded-lg text-sm touch-target"
              aria-haspopup="listbox"
              aria-expanded={showDeviceMenu}
            >
              <span>
                {devices.find((d) => d.id === selectedDevice)?.device_type || 'Select Device'}
              </span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showDeviceMenu ? 'rotate-180' : ''}`}
              />
            </button>

            {showDeviceMenu && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-gray-900 border border-gray-800 rounded-lg overflow-hidden z-10">
                {devices.map((device) => (
                  <button
                    key={device.id}
                    onClick={() => {
                      setSelectedDevice(device.id);
                      setShowDeviceMenu(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                      selectedDevice === device.id
                        ? 'bg-blue-900/50 text-blue-200'
                        : 'hover:bg-gray-800'
                    }`}
                  >
                    {device.device_type} ({device.device_id})
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Quick Stats Grid */}
        {metrics && (
          <div className="grid grid-cols-2 gap-3">
            {/* ATP Production */}
            <div className="bg-gray-900 rounded-lg p-3 border border-gray-800">
              <div className="text-xs text-gray-400 mb-1">ATP Production</div>
              <div className="flex items-center justify-between">
                <div className="text-xl font-bold">{metrics.atp_production}%</div>
                {getTrendIcon(metrics.atp_trend)}
              </div>
            </div>

            {/* Membrane Integrity */}
            <div className="bg-gray-900 rounded-lg p-3 border border-gray-800">
              <div className="text-xs text-gray-400 mb-1">Membrane Integrity</div>
              <div
                className={`text-xl font-bold ${getMetricColor(100 - metrics.membrane_integrity, 30)}`}
              >
                {metrics.membrane_integrity}%
              </div>
            </div>

            {/* Oxidative Stress */}
            <div className="bg-gray-900 rounded-lg p-3 border border-gray-800">
              <div className="text-xs text-gray-400 mb-1">Oxidative Stress</div>
              <div className={`text-xl font-bold ${getMetricColor(metrics.oxidative_stress, 70)}`}>
                {metrics.oxidative_stress}%
                {metrics.oxidative_stress > 70 && (
                  <AlertTriangle className="w-4 h-4 inline ml-1 text-yellow-500" />
                )}
              </div>
            </div>

            {/* Apoptosis Risk */}
            <div className="bg-gray-900 rounded-lg p-3 border border-gray-800">
              <div className="text-xs text-gray-400 mb-1">Apoptosis Risk</div>
              <div className={`text-xl font-bold ${getMetricColor(metrics.apoptosis_risk, 80)}`}>
                {metrics.apoptosis_risk}%
                {metrics.apoptosis_risk > 80 && (
                  <AlertTriangle className="w-4 h-4 inline ml-1 text-red-500" />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Alert Feed */}
        {alerts.length > 0 && (
          <div>
            <h2 className="text-sm font-semibold text-gray-300 mb-2">Recent Alerts</h2>
            <div className="space-y-2">
              {alerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-3 rounded-lg border text-sm ${
                    alert.type === 'critical'
                      ? 'bg-red-900/20 border-red-800 text-red-200'
                      : alert.type === 'warning'
                        ? 'bg-yellow-900/20 border-yellow-800 text-yellow-200'
                        : 'bg-blue-900/20 border-blue-800 text-blue-200'
                  }`}
                >
                  <div className="font-semibold">{alert.title}</div>
                  <div className="text-xs opacity-80">{alert.description}</div>
                  <div className="text-xs opacity-60 mt-1">{alert.timestamp}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CTA */}
        <Link href="/dashboard/enterprise">
          <button className="w-full bg-emerald-500 hover:bg-blue-700 text-white font-semibold py-3 rounded-lg transition-colors touch-target mt-4">
            View Full Dashboard
          </button>
        </Link>
      </div>

      {/* CSS for touch targets */}
      <style jsx>{`
        @supports (padding: max(0px)) {
          .touch-target {
            padding: max(8px, calc((44px - 1em) / 2));
            min-width: 44px;
            min-height: 44px;
          }
        }
      `}</style>
    </div>
  );
}
