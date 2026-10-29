/**
 * AllDashboardSimplified - Versión refactorizada del dashboard principal
 * Usa componentes especializados para mejor arquitectura y mantenibilidad
 */

import { useState, useEffect, lazy, Suspense } from 'react';
import {
  BarChart3,
  RefreshCw,
  Sparkles,
  Brain,
  Bell,
  Settings,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import {
  devicesApi,
  childDevicesApi,
  screenTimeApi,
  type Device,
  type ChildDevice,
} from '@/lib/api';
import { useSwarmDecisions } from '@/hooks/hooks/useSwarmDecisions';
import type { FamilyChild } from '@/types/dashboard';

// Lazy-load componentes avanzados
const GamificationPanel = lazy(() => import('@/components/dashboard/dashboard/GamificationPanel'));
const CO2TrackingPanel = lazy(() => import('@/components/dashboard/dashboard/CO2TrackingPanel'));
const ESGDashboard = lazy(() => import('@/components/dashboard/dashboard/ESGDashboard'));
const AnalyticsReports = lazy(() => import('@/components/dashboard/dashboard/AnalyticsReports'));
const EnterpriseDashboard = lazy(
  () => import('@/components/dashboard/dashboard/EnterpriseDashboard')
);
const LinkDeviceModal = lazy(() => import('@/components/dashboard/dashboard/LinkDeviceModal'));

// Componentes especializados principales
import DevicesSection from '@/components/dashboard/dashboard/DevicesSection';
import ChildrenSection from '@/components/dashboard/dashboard/ChildrenSection';
import ActivitySection from '@/components/dashboard/dashboard/ActivitySection';
import SwarmSection from '@/components/dashboard/dashboard/SwarmSection';

import { Logo } from '@/components/brand';
import DashboardHeader from '@/components/dashboard/dashboard/DashboardHeader';
import ConnectivityAlerts from '@/components/dashboard/dashboard/ConnectivityAlerts';
import QuickActions from '@/components/dashboard/dashboard/QuickActions';
import ToastNotification from '@/components/dashboard/dashboard/ToastNotification';

interface ActivityLog {
  id: string | number;
  text: string;
  time: string;
  type: 'alert' | 'success' | 'info';
}

interface AllDashboardProps {
  userName?: string;
  tenantId?: string;
  onAddChild?: () => void;
}

type ActivePanel = 'main' | 'gamification' | 'co2' | 'esg' | 'enterprise' | 'analytics';

const PANEL_OPTIONS: { id: ActivePanel; label: string; icon: LucideIcon }[] = [
  { id: 'main', label: 'Principal', icon: BarChart3 },
  { id: 'gamification', label: 'Gamificación', icon: Sparkles },
  { id: 'co2', label: 'CO2', icon: Sparkles },
  { id: 'esg', label: 'ESG', icon: Sparkles },
  { id: 'enterprise', label: 'Enterprise', icon: Settings },
  { id: 'analytics', label: 'Analytics', icon: Brain },
];

function toFamilyChild(
  device: ChildDevice,
  screenTime: Record<string, { total_minutes: number; session_count: number }>
): FamilyChild {
  return {
    id: device.id,
    name: device.device_name,
    status: device.enforcement_status === 'paused' ? 'paused' : 'active',
    device: device.device_name,
    deviceId: device.device_id,
    enforcementStatus: device.enforcement_status === 'paused' ? 'disabled' : 'active',
    lastSeenAt: device.last_heartbeat_at,
    screenTimeToday: screenTime[device.device_id]?.total_minutes ?? null,
    screenTimeLimit: null,
  };
}

export default function AllDashboardSimplified({
  userName = 'María',
  tenantId,
  onAddChild,
}: AllDashboardProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [pendingSwarmCommands, setPendingSwarmCommands] = useState<number>(0);
  const [connectivityAlerts, setConnectivityAlerts] = useState<string[]>([]);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [activePanel, setActivePanel] = useState<ActivePanel>('main');

  // Device data
  const [devices, setDevices] = useState<Device[]>([]);
  const [childDevices, setChildDevices] = useState<ChildDevice[]>([]);
  const [childDevicesScreenTime, setChildDevicesScreenTime] = useState<
    Record<string, { total_minutes: number; session_count: number }>
  >({});

  // Activity logs
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);

  const {
    latestDecision,
    autonomyLevel,
    loading: swarmLoading,
    error: swarmError,
    refresh: refreshSwarm,
  } = useSwarmDecisions(tenantId);

  const sidecarDown =
    swarmError !== null &&
    (swarmError.toLowerCase().includes('no disponible') ||
      swarmError.toLowerCase().includes('unavailable') ||
      swarmError.toLowerCase().includes('not responding') ||
      swarmError.toLowerCase().includes('sidecar'));

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadBackendData = async () => {
    try {
      setIsRefreshing(true);
      setError(null);

      // Load regular devices
      const devicesRes = await devicesApi.list();
      if (!devicesRes.error && devicesRes.data?.devices) {
        setDevices(devicesRes.data.devices);
      }

      // Load child devices
      const childRes = await childDevicesApi.list();
      if (!childRes.error && childRes.data?.devices) {
        setChildDevices(childRes.data.devices);

        // Load screen time for each device
        const screenTimeData: Record<string, { total_minutes: number; session_count: number }> = {};
        for (const device of childRes.data.devices) {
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
      setError(err instanceof Error ? err.message : 'Error de conexión');
    } finally {
      setIsRefreshing(false);
      setLoading(false);
    }
  };

  const handleToggleDevice = async (deviceId: string) => {
    try {
      const device = devices.find((d) => d.id === deviceId);
      if (!device) return;

      const isPausing = device.is_active === false;
      const res = isPausing ? await devicesApi.resume(deviceId) : await devicesApi.pause(deviceId);

      if (res.error) {
        showToast(res.error || 'No se pudo actualizar el dispositivo', 'error');
        return;
      }

      showToast(isPausing ? 'Dispositivo reanudado' : 'Dispositivo pausado', 'success');
      await loadBackendData();
    } catch (err) {
      showToast('Error de conexión al dispositivo', 'error');
    }
  };

  const handlePauseChild = async (deviceId: string) => {
    try {
      const res = await childDevicesApi.pause(deviceId);
      if (res.error) {
        showToast(res.error || 'No se pudo pausar el dispositivo', 'error');
        return;
      }
      showToast('Dispositivo pausado correctamente', 'success');
      await loadBackendData();
    } catch (err) {
      showToast('Error al pausar dispositivo', 'error');
    }
  };

  const handleResumeChild = async (deviceId: string) => {
    try {
      const res = await childDevicesApi.resume(deviceId);
      if (res.error) {
        showToast(res.error || 'No se pudo reanudar el dispositivo', 'error');
        return;
      }
      showToast('Dispositivo reanudado correctamente', 'success');
      await loadBackendData();
    } catch (err) {
      showToast('Error al reanudar dispositivo', 'error');
    }
  };

  const handleAddChild = () => {
    onAddChild?.();
    // Alternative: navigate to child profile creation
    // router.push('/dashboard/children/new');
  };

  const handleLinkDevice = () => {
    setShowLinkModal(true);
  };

  useEffect(() => {
    loadBackendData();

    // Poll data every 10 seconds
    const pollInterval = setInterval(() => {
      loadBackendData();
    }, 10000);

    return () => clearInterval(pollInterval);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-orange-500 mx-auto mb-4" />
          <p className="text-slate-600 dark:text-slate-400">Cargando dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      {/* Header */}
      <DashboardHeader
        userName={userName}
        onRefresh={loadBackendData}
        isRefreshing={isRefreshing}
      />

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Connectivity Alerts */}
        {connectivityAlerts.length > 0 && (
          <ConnectivityAlerts
            connectivityAlerts={connectivityAlerts}
            onDismissAlert={(alert: string) =>
              setConnectivityAlerts((prev) => prev.filter((a) => a !== alert))
            }
          />
        )}

        {/* Quick Actions */}
        <QuickActions
          onAddChild={handleAddChild}
          onLinkDevice={handleLinkDevice}
          onRefresh={loadBackendData}
        />

        {/* Main Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Devices and Children */}
          <div className="lg:col-span-2 space-y-6">
            {/* Children Section (Primary for families) */}
            <ChildrenSection
              children={childDevices.map((device) => toFamilyChild(device, childDevicesScreenTime))}
              loading={loading}
              error={error}
              onAddChild={handleAddChild}
              onRetry={loadBackendData}
            />

            {/* Devices Section */}
            <DevicesSection
              devices={devices}
              childDevices={childDevices}
              childDevicesScreenTime={childDevicesScreenTime}
              loading={loading}
              error={error}
              onRefresh={loadBackendData}
              onToggleDevice={handleToggleDevice}
              onShowLinkModal={handleLinkDevice}
            />
          </div>

          {/* Right Column - Activity and Swarm */}
          <div className="space-y-6">
            {/* Activity Section */}
            <ActivitySection
              latestDecision={latestDecision}
              loading={loading}
              onRefresh={loadBackendData}
            />

            {/* Swarm Section (if tenantId exists) */}
            {tenantId && (
              <SwarmSection
                tenantId={tenantId}
                sidecarDown={sidecarDown}
                pendingCommands={pendingSwarmCommands}
              />
            )}
          </div>
        </div>

        {/* Advanced Panels (Lazy-loaded) */}
        {activePanel !== 'main' && (
          <div className="mt-8">
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
                </div>
              }
            >
              {activePanel === 'gamification' && <GamificationPanel />}
              {activePanel === 'co2' && <CO2TrackingPanel />}
              {activePanel === 'esg' && <ESGDashboard organizationId="default" />}
              {activePanel === 'enterprise' && <EnterpriseDashboard />}
              {activePanel === 'analytics' && <AnalyticsReports />}
            </Suspense>
          </div>
        )}

        {/* Panel Selector */}
        <div className="mt-8 flex flex-wrap gap-2 justify-center">
          {PANEL_OPTIONS.map((panel) => (
            <button
              key={panel.id}
              onClick={() => setActivePanel(panel.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${
                activePanel === panel.id
                  ? 'bg-orange-500 text-white'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <panel.icon className="w-4 h-4" />
              {panel.label}
            </button>
          ))}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <ToastNotification
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* Link Device Modal */}
      {showLinkModal && (
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
            </div>
          }
        >
          <LinkDeviceModal
            isOpen={showLinkModal}
            onClose={() => setShowLinkModal(false)}
            onLink={loadBackendData}
          />
        </Suspense>
      )}
    </div>
  );
}
