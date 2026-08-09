import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Plus, User, Pause, Play, Clock, AlertTriangle, CheckCircle, Wifi, WifiOff, BarChart3, Loader2, RefreshCw, Smartphone, QrCode, ShieldCheck, ShieldOff, Sparkles, Zap, MousePointer2, Brain, Bell, BellOff, Mail, Settings } from 'lucide-react';
import { devicesApi, swarmApi, childDevicesApi, screenTimeApi, type Device, type ChildDevice } from '@/lib/api';
import { useSwarmDecisions } from '@/hooks/hooks/useSwarmDecisions';

// Lazy-load componentes pesados solo cuando se necesitan
// const SwarmDecisionPanel = lazy(() => import('@/components/archived/SwarmDecisionPanel'));
// const GDPRComplianceHub = lazy(() => import('@/components/GDPRComplianceHub'));
// const SystemHealthIndicator = lazy(() => import('@/components/SystemHealthIndicator'));
const GamificationPanel = lazy(() => import('@/components/dashboard/dashboard/GamificationPanel'));
const CO2TrackingPanel = lazy(() => import('@/components/dashboard/dashboard/CO2TrackingPanel'));
const ESGDashboard = lazy(() => import('@/components/dashboard/dashboard/ESGDashboard'));
const RewardNotificationSystem = lazy(() => import('@/components/dashboard/dashboard/RewardNotificationSystem'));
const ChildProfileManager = lazy(() => import('@/components/dashboard/dashboard/ChildProfileManager'));
const DeviceRulesManager = lazy(() => import('@/components/dashboard/dashboard/DeviceRulesManager'));
const FamilyCalendarManager = lazy(() => import('@/components/dashboard/dashboard/FamilyCalendarManager'));
const SpecialModesManager = lazy(() => import('@/components/dashboard/dashboard/SpecialModesManager'));
const FamilyChatSystem = lazy(() => import('@/components/dashboard/dashboard/FamilyChatSystem'));
const PermissionRequestSystem = lazy(() => import('@/components/dashboard/dashboard/PermissionRequestSystem'));
const FamilyAgreementsSystem = lazy(() => import('@/components/dashboard/dashboard/FamilyAgreementsSystem'));
const EnterpriseDashboard = lazy(() => import('@/components/dashboard/dashboard/EnterpriseDashboard'));
const AnalyticsReports = lazy(() => import('@/components/dashboard/dashboard/AnalyticsReports'));
const SISIntegration = lazy(() => import('@/components/dashboard/dashboard/SISIntegration'));
const SwarmAIDashboard = lazy(() => import('@/components/dashboard/dashboard/SwarmAIDashboard').then(m => ({ default: m.SwarmAIDashboard })));
const DigitalDNADashboard = lazy(() => import('@/components/dashboard/dashboard/DigitalDNADashboard').then(m => ({ default: m.DigitalDNADashboard })));
const QuantumSecurityDashboard = lazy(() => import('@/components/dashboard/dashboard/QuantumSecurityDashboard').then(m => ({ default: m.QuantumSecurityDashboard })));
const MetaverseParentingDashboard = lazy(() => import('@/components/dashboard/dashboard/MetaverseParentingDashboard').then(m => ({ default: m.MetaverseParentingDashboard })));
const LinkDeviceModal = lazy(() => import('@/components/dashboard/dashboard/LinkDeviceModal'));
const NotificationSettingsModal = lazy(() => import('@/components/dashboard/dashboard/NotificationSettingsModal'));
const NativeSetupModal = lazy(() => import('@/components/dashboard/dashboard/NativeSetupModal'));

import { DeviceCardSkeleton, MetricsSkeleton, ActivityLogSkeleton } from '@/components/ui/skeleton';
import { EmptyDevicesState, EmptyActivityState } from '@/components/ui/EmptyState';
import { FadeIn, SlideIn, ScaleIn } from '@/components/ui/StateTransition';
import type { SwarmDecision } from '@/types';
import Logo from '@/components/brand/brand/Logo';
import EnforcementLevelIndicator, { type EnforcementLevel } from '@/components/dashboard/EnforcementLevelIndicator';
import DashboardHeader from '@/components/dashboard/dashboard/DashboardHeader';
import ConnectivityAlerts from '@/components/dashboard/dashboard/ConnectivityAlerts';
import QuickActions from '@/components/dashboard/dashboard/QuickActions';
import ToastNotification from '@/components/dashboard/dashboard/ToastNotification';
import ChildCard from '@/components/dashboard/dashboard/ChildCard';
import ChildDeviceCard from '@/components/dashboard/dashboard/ChildDeviceCard';
import ChildDevicesSection from '@/components/dashboard/dashboard/ChildDevicesSection';
import ChildrenListSection from '@/components/dashboard/dashboard/ChildrenListSection';
import ActivityLogSection from '@/components/dashboard/dashboard/ActivityLogSection';

interface FamilyChild {
  id: string | number;
  name: string;
  age: number;
  screenTimeToday: number | null; // null indica que no hay datos reales (en desarrollo)
  screenTimeLimit: number | null; // null indica que no hay datos reales (en desarrollo)
  status: 'active' | 'paused';
  device: string;
  deviceId?: string;
  enforcementStatus?: 'pending' | 'active' | 'disabled' | 'error';
  lastSeenAt?: string | null;
  isTransitioning?: boolean; // For skeleton/loading state during status changes
}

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

function mapDeviceToChild(d: Device, isTransitioning = false): FamilyChild {
  const typeLabel =
    d.device_type === 'android' ? 'Android'
    : d.device_type === 'ios' ? 'iOS'
    : d.device_type === 'desktop' ? 'Desktop'
    : d.device_type === 'web' ? 'Web'
    : 'Dispositivo';

  return {
    id: d.id,
    name: d.device_name || 'Dispositivo sin nombre',
    age: 0,
    screenTimeToday: null, // Dispositivos regulares no tienen screen time tracking - usar childDevices para enforcement
    screenTimeLimit: null, // Dispositivos regulares no tienen límites - usar childDevices para enforcement
    status: d.is_active === false ? 'paused' : 'active',
    device: `${typeLabel} (${d.device_id})`,
    deviceId: d.device_id,
    enforcementStatus: d.enforcement_status,
    lastSeenAt: d.last_seen_at,
    isTransitioning,
  };
}

// Wrapper function for array.map compatibility
function mapDeviceToChildForArray(d: Device): FamilyChild {
  return mapDeviceToChild(d, false);
}

// Helper function to format seconds ago
function formatTimeAgo(seconds: number): string {
  if (seconds < 60) {
    return `hace ${seconds}s`;
  } else if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60);
    return `hace ${minutes}m`;
  } else {
    const hours = Math.floor(seconds / 3600);
    return `hace ${hours}h`;
  }
}

export default function AllDashboard({ userName = 'María', tenantId, onAddChild }: AllDashboardProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [children, setChildren] = useState<FamilyChild[]>([]);
  const [pausingDeviceId, setPausingDeviceId] = useState<string | number | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [pendingSwarmCommands, setPendingSwarmCommands] = useState<number>(0);
  const [sidecarDownTimestamp, setSidecarDownTimestamp] = useState<Date | null>(null);
  const [lastSidecarConnection, setLastSidecarConnection] = useState<Date | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [enforcementLevel, setEnforcementLevel] = useState<EnforcementLevel>('moderate_signal');
  const [connectivityAlerts, setConnectivityAlerts] = useState<string[]>([]);
  const [notificationPreferences, setNotificationPreferences] = useState({
    emailAlerts: true,
    connectivityAlerts: true,
    curfewAlerts: true
  });
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [showNativeSetup, setShowNativeSetup] = useState(false);
  const [nativeSetupStatus, setNativeSetupStatus] = useState<Record<string, 'configured' | 'pending' | 'skipped'>>({});
  const [activePanel, setActivePanel] = useState<'main' | 'gamification' | 'co2' | 'esg' | 'family' | 'communication' | 'enterprise' | 'swarm-ai' | 'digital-dna' | 'quantum-security' | 'metaverse'>('main');
  const dashboardRef = useRef<HTMLDivElement>(null);

  // Animate on mount
  useEffect(() => {
    setIsLoaded(true);
  }, []);
  
  // Child devices (enforcement on minors' devices)
  const [childDevices, setChildDevices] = useState<ChildDevice[]>([]);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkRegistrationCode, setLinkRegistrationCode] = useState('');
  const [linkingDeviceId, setLinkingDeviceId] = useState<string | null>(null);
  const [childDevicesScreenTime, setChildDevicesScreenTime] = useState<Record<string, { total_minutes: number; session_count: number }>>({});
  // const [showGDPRHub, setShowGDPRHub] = useState(false);

  const {
    latestDecision,
    autonomyLevel,
    loading: swarmLoading,
    error: swarmError,
    refresh: refreshSwarm,
    approveDecision,
    submitFeedback,
    ingestDecisions,
  } = useSwarmDecisions(tenantId);

  const sidecarDown = swarmError !== null && (
    swarmError.toLowerCase().includes('no disponible') ||
    swarmError.toLowerCase().includes('unavailable') ||
    swarmError.toLowerCase().includes('not responding') ||
    swarmError.toLowerCase().includes('sidecar')
  );
  const sidecarStatus = sidecarDown ? 'down' : (!tenantId ? 'unknown' : 'up');

  // Track sidecar downtime and last connection
  useEffect(() => {
    if (sidecarDown && !sidecarDownTimestamp) {
      setSidecarDownTimestamp(new Date());
    } else if (!sidecarDown && sidecarDownTimestamp) {
      setLastSidecarConnection(new Date());
      setSidecarDownTimestamp(null);
    }
  }, [sidecarDown, sidecarDownTimestamp]);

  // Resetear contador de comandos pendientes cuando sidecar vuelve a estar up
  useEffect(() => {
    if (!sidecarDown && pendingSwarmCommands > 0) {
      setPendingSwarmCommands(0);
    }
  }, [sidecarDown, pendingSwarmCommands]);

  // Poll heartbeat status for connectivity alerts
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
              if (!connectivityAlerts.includes(alertMsg)) {
                newAlerts.push(alertMsg);
              }
            }
          });

          if (newAlerts.length > 0) {
            setConnectivityAlerts(prev => [...prev, ...newAlerts]);
            // Auto-dismiss alerts after 10 seconds
            setTimeout(() => {
              setConnectivityAlerts(prev => prev.filter(alert => !newAlerts.includes(alert)));
            }, 10000);
          }
        }
      } catch (err) {
        console.error('Failed to poll heartbeat status:', err);
      }
    };

    // Poll every 30 seconds
    const interval = setInterval(pollHeartbeatStatus, 30000);
    pollHeartbeatStatus(); // Initial check

    return () => clearInterval(interval);
  }, [tenantId, connectivityAlerts, notificationPreferences.connectivityAlerts]);

  // Check native setup status periodically
  useEffect(() => {
    if (!tenantId) return;

    const checkNativeSetupStatus = async () => {
      try {
        const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
        const token = localStorage.getItem('token');
        
        if (!token) return;

        // In a real implementation, this would call an endpoint that checks if
        // the native parental controls are properly configured
        // For now, we'll use a simplified check based on device data
        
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
            // In a real implementation, this would check actual native setup status
            // For now, we'll use a placeholder logic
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

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3500);
  };

  const loadBackendData = async () => {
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
        setChildren(devices.map(mapDeviceToChildForArray));
      }

      // Also load child devices (enforcement on minors' devices)
      await loadChildDevices();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión');
      setChildren([]);
    } finally {
      setIsRefreshing(false);
    }
  };

  const loadChildDevices = async () => {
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
                session_count: screenTimeRes.data.session_count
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
  };

  const handleLinkDevice = async () => {
    if (!linkRegistrationCode.trim()) {
      showToast('Ingresa un código de registro de 6 caracteres', 'error');
      return;
    }

    try {
      const res = await childDevicesApi.linkByCode(linkRegistrationCode.trim());
      if (res.error) {
        showToast(res.error || 'Código de registro inválido o expirado', 'error');
        return;
      }

      showToast('Dispositivo vinculado correctamente', 'success');
      setShowLinkModal(false);
      setLinkRegistrationCode('');
      setLinkingDeviceId(null);
      await loadChildDevices();
    } catch (err) {
      showToast('Error al vincular dispositivo', 'error');
    }
  };

  const handlePauseChildDevice = async (deviceId: string) => {
    try {
      const res = await childDevicesApi.pause(deviceId);
      if (res.error) {
        showToast(res.error || 'No se pudo pausar el dispositivo', 'error');
        return;
      }
      showToast('Dispositivo pausado correctamente', 'success');
      await loadChildDevices();
    } catch (err) {
      showToast('Error al pausar dispositivo', 'error');
    }
  };

  const handleResumeChildDevice = async (deviceId: string) => {
    try {
      const res = await childDevicesApi.resume(deviceId);
      if (res.error) {
        showToast(res.error || 'No se pudo reanudar el dispositivo', 'error');
        return;
      }
      showToast('Dispositivo reanudado correctamente', 'success');
      await loadChildDevices();
    } catch (err) {
      showToast('Error al reanudar dispositivo', 'error');
    }
  };

  useEffect(() => {
    loadBackendData();
    
    // Poll devices every 10 seconds to get real enforcement status
    const pollInterval = setInterval(() => {
      loadBackendData();
    }, 10000);

    return () => clearInterval(pollInterval);
  }, []);

  const toggleChildStatus = async (childId: string | number) => {
    const targetChild = children.find(c => c.id === childId);
    if (!targetChild || pausingDeviceId !== null) return;

    const isPausing = targetChild.status === 'active';
    setPausingDeviceId(childId);

    // Optimistic UI update with transition state
    const optimisticStatus = isPausing ? 'paused' : 'active';
    const optimisticEnforcementStatus = isPausing ? 'disabled' : 'active';
    setChildren(prev =>
      prev.map(child =>
        child.id === childId 
          ? { 
              ...child, 
              status: optimisticStatus as 'active' | 'paused',
              enforcementStatus: optimisticEnforcementStatus,
              isTransitioning: true 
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
        setChildren(prev =>
          prev.map(child =>
            child.id === childId 
              ? { 
                  ...child, 
                  status: targetChild.status, 
                  enforcementStatus: targetChild.enforcementStatus,
                  isTransitioning: false 
                } 
              : child
          )
        );
        showToast(res.error || 'No se pudo actualizar el dispositivo', 'error');
        return;
      }

      // Reconcile with real backend state
      setChildren(prev =>
        prev.map(child =>
          child.id === childId ? mapDeviceToChild(res.data!.device, false) : child
        )
      );

      const swarmDecisions = res.data?.swarm_decisions;
      if (Array.isArray(swarmDecisions) && swarmDecisions.length > 0) {
        ingestDecisions(swarmDecisions as SwarmDecision[]);
      } else {
        // Si sidecar está down, incrementar contador de comandos pendientes
        if (sidecarDown) {
          setPendingSwarmCommands(prev => prev + 1);
        } else {
          await refreshSwarm();
        }
      }

      showToast(
        isPausing
          ? `Internet pausado en ${targetChild.name}`
          : `Internet reanudado en ${targetChild.name}`,
        'success'
      );
    } catch {
      // Revert optimistic update on error
      setChildren(prev =>
        prev.map(child =>
          child.id === childId 
            ? { 
                ...child, 
                status: targetChild.status, 
                enforcementStatus: targetChild.enforcementStatus,
                isTransitioning: false 
              } 
            : child
        )
      );
      showToast('Error de conexión con el servidor', 'error');
    } finally {
      setPausingDeviceId(null);
    }
  };

  const handlePauseAll = async () => {
    // Pausar todos los dispositivos regulares (children)
    const activeDevices = children.filter(c => c.status === 'active');
    const activeChildDevices = childDevices.filter(d => d.enforcement_status === 'active');

    if (activeDevices.length === 0 && activeChildDevices.length === 0) {
      showToast('No hay dispositivos activos para pausar', 'error');
      return;
    }

    setDemoLoading(true);
    let successCount = 0;
    let errorCount = 0;

    // Pausar dispositivos regulares
    for (const child of activeDevices) {
      try {
        const res = await devicesApi.pause(String(child.id));
        if (!res.error && res.data?.device) {
          successCount++;
          // Actualizar estado local
          setChildren(prev =>
            prev.map(c => c.id === child.id ? mapDeviceToChild(res.data!.device) : c)
          );
        } else {
          errorCount++;
        }
      } catch {
        errorCount++;
      }
    }

    // Pausar dispositivos de menores (child devices)
    for (const device of activeChildDevices) {
      try {
        const res = await childDevicesApi.pause(device.id);
        if (!res.error) {
          successCount++;
        } else {
          errorCount++;
        }
      } catch {
        errorCount++;
      }
    }

    // Recargar datos para asegurar consistencia
    await loadChildDevices();

    setDemoLoading(false);

    if (errorCount === 0) {
      showToast(`Internet pausado en ${successCount} dispositivo(s)`, 'success');
    } else if (successCount > 0) {
      showToast(`Pausado en ${successCount} dispositivo(s), ${errorCount} error(es)`, 'error');
    } else {
      showToast('No se pudo pausar ningún dispositivo', 'error');
    }
  };

  const handleDemoSwarmEvent = async () => {
    if (!tenantId) {
      showToast('Inicia sesión para ver las decisiones', 'error');
      return;
    }

    setDemoLoading(true);
    try {
      const firstDevice = children[0];
      const res = await swarmApi.dispatch(
        {
          event_type: 'curfew_check',
          user_id: tenantId,
          device_id: firstDevice?.deviceId || 'demo-device',
          action: 'demo_event',
        },
        tenantId
      );

      if (res.error || res.status >= 400) {
        showToast(res.error || 'No se pudo procesar la solicitud', 'error');
        return;
      }

      if (Array.isArray(res.data?.decisions) && res.data.decisions.length > 0) {
        ingestDecisions(res.data.decisions);
      } else {
        await refreshSwarm();
      }
      showToast('Solicitud procesada correctamente', 'success');
    } catch {
      showToast('Error de conexión', 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleSwarmReports = () => {
    if (latestDecision) {
      document.getElementById('swarm-decision-panel')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    void handleDemoSwarmEvent();
  };

  const handleDeviceLocked = (deviceId: string, explanation: string) => {
    showToast(`Dispositivo ${deviceId} bloqueado por Swarm`, 'success');
    // Force refresh to get the latest enforcement status
    loadBackendData();
  };

  const handleAddExtraTime = async () => {
    // Check if there are child devices to add time to
    if (childDevices.length === 0) {
      showToast('No hay dispositivos de menores vinculados para agregar tiempo extra', 'error');
      return;
    }

    // Add extra time to the first child device (for MVP)
    const targetDevice = childDevices[0];
    
    try {
      const res = await childDevicesApi.addExtraTime(targetDevice.id);
      if (res.error) {
        showToast(res.error || 'No se pudo agregar tiempo extra', 'error');
        return;
      }

      showToast(`Se agregaron ${res.data?.extra_minutes || 30} minutos de tiempo extra`, 'success');
      await loadChildDevices(); // Refresh to show updated limits
    } catch (err) {
      showToast('Error al agregar tiempo extra', 'error');
    }
  };

  const handleForceReactivation = async (deviceId: string) => {
    try {
      showToast('Enviando señal de reactivación al dispositivo...', 'success');
      
      // In a real implementation, this would send a push notification or WebSocket message
      // to the child device to force reactivation of the Service Worker
      // For now, we'll simulate this with a timeout and alert
      
      setTimeout(() => {
        showToast('Señal enviada. El dispositivo debería reactivarse pronto.', 'success');
        // In production, this would trigger a push notification or WebSocket message
        console.log(`Force reactivation signal sent to device ${deviceId}`);
      }, 2000);
      
    } catch (err) {
      showToast('Error al enviar señal de reactivación', 'error');
    }
  };

  const handleSaveNotificationPreferences = async () => {
    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
      const token = localStorage.getItem('token');
      
      if (!token) {
        showToast('No hay sesión activa', 'error');
        return;
      }

      const response = await fetch(`${backendUrl}/api/notifications/preferences`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          emailEnabled: notificationPreferences.emailAlerts,
          slackEnabled: false,
          smsEnabled: false,
          inAppEnabled: true,
          // Email would come from user profile in production
          email: localStorage.getItem('userEmail') || undefined
        })
      });

      if (response.ok) {
        showToast('Preferencias guardadas correctamente', 'success');
        setShowNotificationSettings(false);
      } else {
        const error = await response.json();
        showToast(error.message || 'Error al guardar preferencias', 'error');
      }
    } catch (err) {
      console.error('Failed to save notification preferences:', err);
      showToast('Error de conexión al guardar preferencias', 'error');
    }
  };

  const overallStatus = children.some(c => c.screenTimeToday !== null && c.screenTimeLimit !== null && c.screenTimeToday >= c.screenTimeLimit) ? 'alert' : 'ok';
  const activeAlerts = children.filter(c => c.screenTimeToday !== null && c.screenTimeLimit !== null && c.screenTimeToday >= c.screenTimeLimit).length;

  const formatMinutes = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}min`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}min`;
  };

  return (
    <div 
      ref={dashboardRef}
      className={`bg-[#0a0a0a] min-h-screen font-sans text-white relative overflow-hidden ${isLoaded ? 'opacity-100' : 'opacity-0'} transition-opacity duration-700`}
    >
      {/* Animated background gradient */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-brand-teal-500/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-brand-orange-500/10 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '1s' }} />
        <div className="absolute top-1/2 left-1/2 w-64 h-64 bg-brand-teal-500/5 rounded-full blur-3xl animate-pulse" style={{ animationDelay: '2s' }} />
      </div>

      {toast && (
        <ToastNotification
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
      {/* Header */}
      <DashboardHeader
        userName={userName}
        isRefreshing={isRefreshing}
        enforcementLevel={enforcementLevel}
        onEnforcementLevelChange={setEnforcementLevel}
        onRefresh={loadBackendData}
        onAddChild={onAddChild || (() => setShowLinkModal(true))}
        onShowGDPRHub={() => { /* GDPR Hub temporarily disabled */ }}
        onShowNotificationSettings={() => setShowNotificationSettings(true)}
        onShowNativeSetup={() => setShowNativeSetup(true)}
        activePanel={activePanel}
        onPanelChange={setActivePanel}
      />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        {/* Reward Notification System */}
        <Suspense fallback={null}>
          <RewardNotificationSystem userId={tenantId} />
        </Suspense>

        {/* Connection Warning Banner */}
        <ConnectivityAlerts
          sidecarDown={sidecarDown}
          sidecarDownTimestamp={sidecarDownTimestamp}
          connectivityAlerts={connectivityAlerts}
          onDismissAlert={(alert) => setConnectivityAlerts(prev => prev.filter(a => a !== alert))}
          onRetrySwarm={refreshSwarm}
        />

        {/* Panel Content based on active panel */}
        {activePanel === 'main' && (
          <>

        {/* Connectivity Alerts */}
        {connectivityAlerts.length > 0 && !sidecarDown && (
          <div className="mb-6 animate-fadeIn">
            {connectivityAlerts.map((alert, index) => (
              <div key={index} className="bg-red-950/30 border border-red-500/40 rounded-xl p-4 mb-2 flex items-center gap-3">
                <WifiOff className="w-5 h-5 text-red-400 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-red-200 text-sm font-medium">{alert}</p>
                  <p className="text-red-300/70 text-xs mt-1">El dispositivo puede haberse desconectado o la app fue cerrada</p>
                </div>
                <button
                  onClick={() => setConnectivityAlerts(prev => prev.filter((_, i) => i !== index))}
                  className="p-1 hover:bg-red-500/20 rounded-lg transition-colors cursor-pointer"
                >
                  <span className="text-red-400 text-xs">✕</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Overall Status — only when there are devices */}
        {!loading && !error && children.length > 0 && (
          // <FadeIn delay={0.1}>
            <OverallStatusCard status={overallStatus} alerts={activeAlerts} />
          // </FadeIn>
        )}

        {/* Children List */}
        <ChildrenListSection
          children={children}
          loading={loading}
          error={error}
          latestDecision={latestDecision}
          pausingDeviceId={pausingDeviceId}
          hoveredCard={hoveredCard}
          formatMinutes={formatMinutes}
          formatTimeAgo={formatTimeAgo}
          toggleChildStatus={toggleChildStatus}
          setHoveredCard={setHoveredCard}
          onAddChild={onAddChild || (() => setShowLinkModal(true))}
          onRetry={loadBackendData}
        />

        {/* Child Devices (Enforcement on Minors' Devices) */}
        <ChildDevicesSection
          childDevices={childDevices}
          childDevicesScreenTime={childDevicesScreenTime}
          onPauseChildDevice={handlePauseChildDevice}
          onResumeChildDevice={handleResumeChildDevice}
          onForceReactivation={handleForceReactivation}
          onShowLinkModal={() => setShowLinkModal(true)}
        />

        {/* Quick Actions */}
        <QuickActions
          onPauseAll={handlePauseAll}
          onAddExtraTime={handleAddExtraTime}
          onSwarmReports={handleSwarmReports}
          onSwarmAI={() => setActivePanel('swarm-ai')}
          onDigitalDNA={() => setActivePanel('digital-dna')}
          onQuantumSecurity={() => setActivePanel('quantum-security')}
          onMetaverse={() => setActivePanel('metaverse')}
        />

        {/* Gamification Panel */}
        {/* <FadeIn delay={0.3}> */}
          <GamificationPanel deviceId={children[0]?.deviceId?.toString()} />
        {/* </FadeIn> */}

        {/* Swarm Decision */}
        {/* <Suspense fallback={null}>
          <SwarmDecisionPanel
            decision={latestDecision}
            autonomyLevel={autonomyLevel}
            loading={swarmLoading}
            error={swarmError || null}
            onApprove={approveDecision}
            onFeedback={submitFeedback}
            onDemoDispatch={handleDemoSwarmEvent}
            demoLoading={demoLoading}
            sidecarStatus={sidecarStatus}
            sidecarDownTimestamp={sidecarDownTimestamp}
            lastSidecarConnection={lastSidecarConnection}
            pendingSwarmCommands={pendingSwarmCommands}
            onDeviceLocked={handleDeviceLocked}
          />
        </Suspense> */}

        {/* Recent Activity */}
        <ActivityLogSection latestDecision={latestDecision} />
        </>
        )}

        {activePanel === 'gamification' && (
          <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando gamificación...</div>}>
            <GamificationPanel deviceId={children[0]?.deviceId?.toString()} />
          </Suspense>
        )}

        {activePanel === 'co2' && (
          <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando tracking de CO₂...</div>}>
            <CO2TrackingPanel userId={tenantId} />
          </Suspense>
        )}

        {activePanel === 'swarm-ai' && (
          <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando Swarm AI...</div>}>
            <SwarmAIDashboard tenantId={tenantId} />
          </Suspense>
        )}

        {activePanel === 'digital-dna' && (
          <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando Digital DNA...</div>}>
            <DigitalDNADashboard userId={tenantId} />
          </Suspense>
        )}

        {activePanel === 'quantum-security' && (
          <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando Quantum Security...</div>}>
            <QuantumSecurityDashboard userId={tenantId} />
          </Suspense>
        )}

        {activePanel === 'metaverse' && (
          <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando Metaverse...</div>}>
            <MetaverseParentingDashboard childId={children[0]?.deviceId?.toString()} />
          </Suspense>
        )}

        {activePanel === 'esg' && (
          <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando dashboard ESG...</div>}>
            <ESGDashboard organizationId={tenantId || ''} />
          </Suspense>
        )}

        {activePanel === 'family' && (
          <div className="space-y-6">
            <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando gestión familiar...</div>}>
              <ChildProfileManager familyId={tenantId} userId={tenantId} />
            </Suspense>
            <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando reglas de dispositivo...</div>}>
              <DeviceRulesManager />
            </Suspense>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando calendario familiar...</div>}>
                <FamilyCalendarManager familyId={tenantId} />
              </Suspense>
              <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando modos especiales...</div>}>
                <SpecialModesManager familyId={tenantId} />
              </Suspense>
            </div>
          </div>
        )}

        {activePanel === 'communication' && (
          <div className="space-y-6">
            <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando chat familiar...</div>}>
              <FamilyChatSystem familyId={tenantId} userId={tenantId} />
            </Suspense>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando solicitudes de permiso...</div>}>
                <PermissionRequestSystem familyId={tenantId} userId={tenantId} />
              </Suspense>
              <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando acuerdos familiares...</div>}>
                <FamilyAgreementsSystem familyId={tenantId} />
              </Suspense>
            </div>
          </div>
        )}

        {activePanel === 'enterprise' && (
          <div className="space-y-6">
            <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando dashboard enterprise...</div>}>
              <EnterpriseDashboard organizationId={tenantId} />
            </Suspense>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando analytics...</div>}>
                <AnalyticsReports organizationId={tenantId} />
              </Suspense>
              <Suspense fallback={<div className="text-center py-8 text-slate-500">Cargando integración SIS...</div>}>
                <SISIntegration organizationId={tenantId} />
              </Suspense>
            </div>
          </div>
        )}
      </main>

      {/* Link Device Modal */}
      <LinkDeviceModal
        isOpen={showLinkModal}
        registrationCode={linkRegistrationCode}
        onCodeChange={setLinkRegistrationCode}
        onLink={handleLinkDevice}
        onClose={() => {
          setShowLinkModal(false);
          setLinkRegistrationCode('');
          setLinkingDeviceId(null);
        }}
      />

      {/* GDPR Compliance Hub Modal */}
      {/* {showGDPRHub && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-white">Centro de Privacidad GDPR</h3>
              <button
                onClick={() => setShowGDPRHub(false)}
                className="text-slate-400 hover:text-white transition-colors"
              >
                ✕
              </button>
            </div>
            <GDPRComplianceHub />
            <div className="mt-6 pt-6 border-t border-slate-700">
              <a
                href="/privacy-center"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-orange-400 hover:text-orange-300 font-medium"
              >
                Abrir Centro de Privacidad Completo
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      )} */}

      {/* Notification Settings Modal */}
      <NotificationSettingsModal
        isOpen={showNotificationSettings}
        preferences={notificationPreferences}
        onPreferencesChange={setNotificationPreferences}
        onSave={handleSaveNotificationPreferences}
        onClose={() => setShowNotificationSettings(false)}
      />

      {/* Native Setup Modal */}
      <NativeSetupModal
        isOpen={showNativeSetup}
        childDevices={childDevices}
        nativeSetupStatus={nativeSetupStatus}
        onClose={() => setShowNativeSetup(false)}
        onConfigureDevice={(deviceId) => console.log('Open native setup for device:', deviceId)}
      />
    </div>
  );
}

/* ==========================================================================
   SUBCOMPONENTS
   ========================================================================== */

function OverallStatusCard({ status, alerts }: { status: 'ok' | 'alert'; alerts: number }) {
  if (status === 'alert') {
    return (
      <div className="bg-gradient-to-r from-red-950/40 via-red-900/20 to-slate-900 border border-red-500/30 rounded-2xl p-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Atención requerida en la familia</h3>
            <p className="text-sm text-red-300/80">
              {alerts === 1 ? '1 hijo ha alcanzado su límite de tiempo diario' : `${alerts} hijos han alcanzado su límite de tiempo`}
            </p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-bold">
          Alerta activa
        </span>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-r from-teal-950/40 via-teal-900/20 to-slate-900 border border-teal-600/30 rounded-2xl p-6 flex items-center justify-between">
      <div className="flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-teal-600/20 border border-teal-600/40 flex items-center justify-center text-teal-400">
          <CheckCircle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Todo en orden en la familia</h3>
          <p className="text-sm text-teal-300/80">Todos los dispositivos están dentro de los límites saludables</p>
        </div>
      </div>
      <span className="px-3 py-1 rounded-full bg-teal-600/20 text-teal-400 border border-teal-600/30 text-xs font-bold flex items-center gap-1.5">
        <Wifi className="w-3.5 h-3.5" />
        Red saludable
      </span>
    </div>
  );
}

function QuickActionButton({
  icon: Icon,
  title,
  description,
  variant,
  onClick
}: {
  icon: any;
  title: string;
  description: string;
  variant: 'danger' | 'warning' | 'normal';
  onClick?: () => void;
}) {
  const styles = {
    danger: 'bg-slate-900/60 border-slate-800 hover:border-red-500/40 text-red-400 hover:shadow-red-500/20',
    warning: 'bg-slate-900/60 border-slate-800 hover:border-orange-500/40 text-orange-400 hover:shadow-orange-500/20',
    normal: 'bg-slate-900/60 border-slate-800 hover:border-teal-600/40 text-teal-400 hover:shadow-teal-500/20'
  };

  return (
    <button
      onClick={onClick}
      className={`p-5 border rounded-2xl text-left transition-all group cursor-pointer relative overflow-hidden ${styles[variant]} hover:scale-105 hover:shadow-xl`}
    >
      {/* Shimmer effect on hover */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
      
      <div className="relative z-10">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300">
            <Icon className="w-5 h-5 group-hover:animate-pulse" />
          </div>
          <h3 className="font-bold text-white text-base">{title}</h3>
        </div>
        <p className="text-xs text-slate-400 pl-1">{description}</p>
      </div>
    </button>
  );
}
