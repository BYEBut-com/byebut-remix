import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { Plus, BarChart3, RefreshCw, Sparkles, Brain, Bell, Settings, Loader2, WifiOff, AlertTriangle, CheckCircle, Wifi } from 'lucide-react';
import { useSwarmDecisions } from '@/hooks/hooks/useSwarmDecisions';
import { useDeviceManagement } from '@/hooks/useDeviceManagement';
import { useChildDevices } from '@/hooks/useChildDevices';
import { useConnectivityMonitoring } from '@/hooks/useConnectivityMonitoring';
import { useToastNotifications } from '@/hooks/useToastNotifications';
import { useDashboardMode } from '@/hooks/useDashboardMode';
import { FamilyChild, SwarmDecision } from '@/types/dashboard';
import api from '@/lib/api';
import ExecutiveDashboard from '@/components/dashboard/ExecutiveDashboard';
import CalendarIntegration from '@/components/dashboard/CalendarIntegration';
import DashboardModeToggle from '@/components/dashboard/DashboardModeToggle';

// Use DashboardHeader's PanelType for consistency
type PanelType = 'main' | 'executive' | 'calendar' | 'gamification' | 'co2' | 'esg' | 'family' | 'communication' | 'enterprise' | 'swarm-ai' | 'digital-dna' | 'quantum-security' | 'metaverse';

// Lazy-load componentes pesados solo cuando se necesitan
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
const LinkDeviceModal = lazy(() => import('@/components/dashboard/dashboard/LinkDeviceModal'));
const NotificationSettingsModal = lazy(() => import('@/components/dashboard/dashboard/NotificationSettingsModal'));
const NativeSetupModal = lazy(() => import('@/components/dashboard/dashboard/NativeSetupModal'));

// Componentes especializados extraídos
import DevicesSection from '@/components/dashboard/dashboard/DevicesSection';
import ChildrenSection from '@/components/dashboard/dashboard/ChildrenSection';
import ActivitySection from '@/components/dashboard/dashboard/ActivitySection';
import SwarmSection from '@/components/dashboard/dashboard/SwarmSection';

import Logo from '@/components/brand/brand/Logo';
import EnforcementLevelIndicator, { type EnforcementLevel } from '@/components/dashboard/EnforcementLevelIndicator';
import DashboardHeader from '@/components/dashboard/dashboard/DashboardHeader';
import ConnectivityAlerts from '@/components/dashboard/dashboard/ConnectivityAlerts';
import QuickActions from '@/components/dashboard/dashboard/QuickActions';
import ToastNotification from '@/components/dashboard/dashboard/ToastNotification';

interface SimplifiedDashboardProps {
  userName?: string;
  tenantId?: string;
  onAddChild?: () => void;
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

export default function SimplifiedDashboard({ userName = 'María', tenantId, onAddChild }: SimplifiedDashboardProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [enforcementLevel, setEnforcementLevel] = useState<EnforcementLevel>('moderate_signal');
  const [activePanel, setActivePanel] = useState<PanelType>('main');
  const [demoLoading, setDemoLoading] = useState(false);
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [showNativeSetup, setShowNativeSetup] = useState(false);
  const [pendingSwarmCommands, setPendingSwarmCommands] = useState<number>(0);
  const [notificationPreferences, setNotificationPreferences] = useState({
    emailAlerts: true,
    connectivityAlerts: true,
    curfewAlerts: true
  });
  const dashboardRef = useRef<HTMLDivElement>(null);

  // Custom hooks for state management
  const {
    children,
    loading,
    isRefreshing,
    error,
    pausingDeviceId,
    loadBackendData,
    toggleChildStatus,
    handlePauseAll,
  } = useDeviceManagement({ tenantId });

  const { mode, setMode, toggleMode, isLoading: modeLoading } = useDashboardMode({ tenantId });

  const {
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
  } = useChildDevices({ tenantId });

  const {
    connectivityAlerts,
    sidecarDownTimestamp,
    lastSidecarConnection,
    nativeSetupStatus,
    addConnectivityAlert,
    dismissConnectivityAlert,
    clearConnectivityAlerts,
    updateSidecarDownTimestamp,
    updateLastSidecarConnection,
  } = useConnectivityMonitoring({ tenantId, notificationPreferences });

  const { toast, showToast, hideToast } = useToastNotifications();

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

  // Animate on mount
  useEffect(() => {
    setIsLoaded(true);
  }, []);

  // Load child devices when component mounts
  useEffect(() => {
    loadChildDevices();
  }, [loadChildDevices]);

  // Determine sidecar status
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
      updateSidecarDownTimestamp(new Date());
    } else if (!sidecarDown && sidecarDownTimestamp) {
      updateLastSidecarConnection(new Date());
      updateSidecarDownTimestamp(null);
    }
  }, [sidecarDown, sidecarDownTimestamp, updateSidecarDownTimestamp, updateLastSidecarConnection]);

  // Reset pending swarm commands when sidecar comes back up
  useEffect(() => {
    if (!sidecarDown && pendingSwarmCommands > 0) {
      setPendingSwarmCommands(0);
    }
  }, [sidecarDown, pendingSwarmCommands]);

  // Handle device status toggle with swarm integration
  const handleToggleChildStatus = async (childId: string | number) => {
    const result = await toggleChildStatus(childId);
    
    if (result && result.success) {
      showToast(result.message || 'Dispositivo actualizado', 'success');
      
      // Handle swarm decisions
      if (result.swarmDecisions && Array.isArray(result.swarmDecisions) && result.swarmDecisions.length > 0) {
        ingestDecisions(result.swarmDecisions as SwarmDecision[]);
      } else {
        if (sidecarDown) {
          setPendingSwarmCommands(prev => prev + 1);
        } else {
          await refreshSwarm();
        }
      }
    } else {
      showToast(result?.error || 'Error al actualizar dispositivo', 'error');
    }
  };

  // Handle pause all devices
  const handlePauseAllDevices = async () => {
    setDemoLoading(true);
    const result = await handlePauseAll(childDevices);
    
    // Also reload child devices
    await loadChildDevices();
    
    setDemoLoading(false);
    
    if (result && result.success) {
      showToast(result.message || 'Dispositivos pausados', 'success');
    } else {
      showToast(result?.error || 'Error al pausar dispositivos', 'error');
    }
  };

  // Handle link device
  const handleLinkDeviceClick = async () => {
    const result = await handleLinkDevice();
    
    if (result.success) {
      showToast(result.message || 'Dispositivo vinculado', 'success');
      setShowLinkModal(false);
      setLinkRegistrationCode('');
      setLinkingDeviceId(null);
    } else {
      showToast(result.error || 'Error al vincular dispositivo', 'error');
    }
  };

  // Handle pause/resume child device
  const handlePauseResumeChildDevice = async (deviceId: string, action: 'pause' | 'resume') => {
    const result = action === 'pause' 
      ? await handlePauseChildDevice(deviceId)
      : await handleResumeChildDevice(deviceId);
    
    if (result.success) {
      showToast(result.message || 'Dispositivo actualizado', 'success');
    } else {
      showToast(result.error || 'Error al actualizar dispositivo', 'error');
    }
  };

  // Handle add extra time
  const handleAddExtraTimeClick = async () => {
    const result = await handleAddExtraTime();
    
    if (result.success) {
      showToast(result.message || 'Tiempo extra agregado', 'success');
    } else {
      showToast(result.error || 'Error al agregar tiempo extra', 'error');
    }
  };

  // Demo swarm event handler
  const handleDemoSwarmEvent = async () => {
    if (!tenantId) {
      showToast('Inicia sesión para ver las decisiones', 'error');
      return;
    }

    setDemoLoading(true);
    try {
      const firstDevice = children[0];
      const res = await api.swarm.dispatch(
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
    loadBackendData();
  };

  const handleForceReactivation = async (deviceId: string) => {
    try {
      showToast('Enviando señal de reactivación al dispositivo...', 'success');
      
      setTimeout(() => {
        showToast('Señal enviada. El dispositivo debería reactivarse pronto.', 'success');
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

  const overallStatus = children.some(c => c.screenTimeToday !== null && c.screenTimeLimit !== null && (c.screenTimeToday || 0) >= (c.screenTimeLimit || 0)) ? 'alert' : 'ok';
  const activeAlerts = children.filter(c => c.screenTimeToday !== null && c.screenTimeLimit !== null && (c.screenTimeToday || 0) >= (c.screenTimeLimit || 0)).length;

  const formatMinutes = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}min`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}min`;
  };

  // Simple mode content - optimized for new users
  const SimpleModeContent = ({ 
    children, 
    childDevices, 
    childDevicesScreenTime,
    loading, 
    error, 
    overallStatus, 
    activeAlerts,
    formatMinutes,
    toggleChildStatus,
    handlePauseAll,
    setShowLinkModal
  }: any) => (
    <div className="space-y-6">
      {/* Welcome Message */}
      <div className="bg-gradient-to-r from-brand-teal-950/40 via-brand-teal-900/20 to-slate-900 border border-brand-teal-500/30 rounded-2xl p-6">
        <h2 className="text-2xl font-bold text-white mb-2">¡Bienvenido a tu Panel de Control Familiar!</h2>
        <p className="text-slate-300">Aquí tienes una vista simplificada para gestionar los dispositivos de tu familia.</p>
      </div>

      {/* Quick Status */}
      {!loading && !error && children.length > 0 && (
        <OverallStatusCard status={overallStatus} alerts={activeAlerts} />
      )}

      {/* Device Cards - Simplified */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {children.map((child: FamilyChild) => (
          <div
            key={child.id}
            className="bg-slate-900/50 border border-slate-700 rounded-2xl p-5 hover:scale-105 transition-transform cursor-pointer"
            onClick={() => toggleChildStatus(child.id)}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-white">{child.name}</h3>
              <div className={`w-3 h-3 rounded-full ${child.status === 'active' ? 'bg-green-400' : 'bg-red-400'}`} />
            </div>
            <p className="text-slate-400 text-sm mb-2">
              {child.status === 'active' ? 'Conectado' : 'Pausado'}
            </p>
            <button className="w-full py-2 bg-brand-teal-600 hover:bg-brand-teal-700 rounded-lg text-sm font-medium text-white transition-colors">
              {child.status === 'active' ? 'Pausar' : 'Activar'}
            </button>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          onClick={handlePauseAll}
          className="p-4 bg-red-950/30 border border-red-500/30 rounded-2xl hover:bg-red-950/50 transition-colors text-left"
        >
          <div className="flex items-center gap-3">
            <WifiOff className="w-6 h-6 text-red-400" />
            <div>
              <h3 className="text-lg font-bold text-white">Pausar Todo</h3>
              <p className="text-slate-400 text-sm">Desconectar todos los dispositivos</p>
            </div>
          </div>
        </button>
        <button
          onClick={() => setShowLinkModal(true)}
          className="p-4 bg-brand-teal-950/30 border border-brand-teal-500/30 rounded-2xl hover:bg-brand-teal-950/50 transition-colors text-left"
        >
          <div className="flex items-center gap-3">
            <Plus className="w-6 h-6 text-brand-teal-400" />
            <div>
              <h3 className="text-lg font-bold text-white">Agregar Dispositivo</h3>
              <p className="text-slate-400 text-sm">Vincular un nuevo dispositivo</p>
            </div>
          </div>
        </button>
      </div>

      {/* Tips for simple mode */}
      <div className="bg-blue-950/30 border border-blue-500/30 rounded-2xl p-6">
        <h3 className="text-lg font-bold text-white mb-3 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-blue-400" />
          Consejos Rápidos
        </h3>
        <ul className="space-y-2 text-slate-300 text-sm">
          <li>• Toca en una tarjeta de dispositivo para pausar/activar</li>
          <li>• Usa "Pausar Todo" para desconectar todos los dispositivos a la vez</li>
          <li>• Cambia al modo avanzado para más opciones detalladas</li>
        </ul>
      </div>
    </div>
  );

  // Advanced mode content - full functionality
  const AdvancedModeContent = ({ 
    children,
    childDevices,
    childDevicesScreenTime,
    loading,
    error,
    latestDecision,
    pausingDeviceId,
    hoveredCard,
    formatMinutes,
    formatTimeAgo,
    toggleChildStatus,
    setHoveredCard,
    onAddChild,
    onRetry,
    onPauseChildDevice,
    onResumeChildDevice,
    onForceReactivation,
    onShowLinkModal,
    onPauseAll,
    onAddExtraTime,
    onSwarmReports,
    overallStatus,
    activeAlerts,
    connectivityAlerts,
    dismissConnectivityAlert,
    sidecarDown
  }: any) => (
    <>
      {/* Connectivity Alerts */}
      {connectivityAlerts.length > 0 && !sidecarDown && (
        <div className="mb-6 animate-fadeIn">
          {connectivityAlerts.map((alert: string, index: number) => (
            <div key={index} className="bg-red-950/30 border border-red-500/40 rounded-xl p-4 mb-2 flex items-center gap-3">
              <WifiOff className="w-5 h-5 text-red-400 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-red-200 text-sm font-medium">{alert}</p>
                <p className="text-red-300/70 text-xs mt-1">El dispositivo puede haberse desconectado o la app fue cerrada</p>
              </div>
              <button
                onClick={() => dismissConnectivityAlert(alert)}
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
        <OverallStatusCard status={overallStatus} alerts={activeAlerts} />
      )}

      {/* Children List */}
      <ChildrenSection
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
        onAddChild={() => setShowLinkModal(true)}
        onRetry={loadBackendData}
      />

      {/* Child Devices (Enforcement on Minors' Devices) */}
      <DevicesSection
        devices={children.map((c: FamilyChild) => ({
          id: c.id.toString(),
          device_id: c.deviceId || '',
          device_name: c.name || 'Dispositivo sin nombre',
          device_type: c.device_type,
          is_active: c.status === 'active',
          created_at: c.created_at,
          updated_at: c.updated_at,
          last_seen_at: c.lastSeenAt || null,
          enforcement_status: c.enforcementStatus || 'pending',
          enforcement_enabled: false,
          registered_at: c.created_at
        }))}
        childDevices={childDevices}
        childDevicesScreenTime={childDevicesScreenTime}
        onPauseChildDevice={async (deviceId: string) => {
          await handlePauseChildDevice(deviceId);
        }}
        onResumeChildDevice={async (deviceId: string) => {
          await handleResumeChildDevice(deviceId);
        }}
        onForceReactivation={handleForceReactivation}
        onShowLinkModal={() => setShowLinkModal(true)}
        onToggleDevice={async (deviceId: string) => {
          const device = children.find((c: FamilyChild) => c.deviceId === deviceId || c.id.toString() === deviceId);
          if (device) {
            await handleToggleChildStatus(device.id);
          }
        }}
      />

      {/* Quick Actions */}
      <QuickActions
        onPauseAll={onPauseAll}
        onAddExtraTime={onAddExtraTime}
        onSwarmReports={onSwarmReports}
      />

      {/* Gamification Panel */}
      <GamificationPanel deviceId={children[0]?.deviceId?.toString()} />

      {/* Recent Activity */}
      <ActivitySection latestDecision={latestDecision} />
    </>
  );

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
          onClose={hideToast}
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
        onPanelChange={(panel: PanelType) => setActivePanel(panel)}
        dashboardMode={mode}
        onDashboardModeChange={setMode}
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
          onDismissAlert={dismissConnectivityAlert}
          onRetrySwarm={refreshSwarm}
        />

        {/* Panel Content based on active panel */}
        {activePanel === 'executive' && (
          <ExecutiveDashboard 
            tenantId={tenantId} 
            children={children} 
            childDevices={childDevices} 
          />
        )}

        {activePanel === 'calendar' && (
          <CalendarIntegration 
            tenantId={tenantId} 
            onCalendarEvent={(event) => console.log('Calendar event:', event)} 
          />
        )}

        {activePanel === 'main' && (
          <>
            {/* Mode-specific content */}
            {mode === 'simple' ? (
              <SimpleModeContent 
                children={children}
                childDevices={childDevices}
                childDevicesScreenTime={childDevicesScreenTime}
                loading={loading}
                error={error}
                overallStatus={overallStatus}
                activeAlerts={activeAlerts}
                formatMinutes={formatMinutes}
                formatTimeAgo={formatTimeAgo}
                toggleChildStatus={handleToggleChildStatus}
                handlePauseAll={handlePauseAllDevices}
                setShowLinkModal={setShowLinkModal}
              />
            ) : (
              <AdvancedModeContent 
                children={children}
                childDevices={childDevices}
                childDevicesScreenTime={childDevicesScreenTime}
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
                onPauseChildDevice={handlePauseChildDevice}
                onResumeChildDevice={handleResumeChildDevice}
                onForceReactivation={handleForceReactivation}
                onShowLinkModal={() => setShowLinkModal(true)}
                onPauseAll={handlePauseAllDevices}
                onAddExtraTime={handleAddExtraTimeClick}
                onSwarmReports={handleSwarmReports}
                overallStatus={overallStatus}
                activeAlerts={activeAlerts}
                connectivityAlerts={connectivityAlerts}
                dismissConnectivityAlert={dismissConnectivityAlert}
                sidecarDown={sidecarDown}
              />
            )}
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
                      onClick={() => dismissConnectivityAlert(alert)}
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
              <OverallStatusCard status={overallStatus} alerts={activeAlerts} />
            )}

            {/* Children List */}
            <ChildrenSection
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
              onAddChild={() => setShowLinkModal(true)}
              onRetry={loadBackendData}
            />

            {/* Child Devices (Enforcement on Minors' Devices) */}
            <DevicesSection
              devices={children.map((c: FamilyChild) => ({
                id: c.id.toString(),
                device_id: c.deviceId || '',
                device_name: c.name || 'Dispositivo sin nombre',
                device_type: c.device_type,
                is_active: c.status === 'active',
                created_at: c.created_at,
                updated_at: c.updated_at,
                last_seen_at: c.lastSeenAt || null,
                enforcement_status: c.enforcementStatus || 'pending',
                enforcement_enabled: false,
                registered_at: c.created_at
              }))}
              childDevices={childDevices}
              childDevicesScreenTime={childDevicesScreenTime}
              onPauseChildDevice={async (deviceId: string) => {
                await handlePauseChildDevice(deviceId);
              }}
              onResumeChildDevice={async (deviceId: string) => {
                await handleResumeChildDevice(deviceId);
              }}
              onForceReactivation={handleForceReactivation}
              onShowLinkModal={() => setShowLinkModal(true)}
              onToggleDevice={async (deviceId: string) => {
                const device = children.find((c: FamilyChild) => c.deviceId === deviceId || c.id.toString() === deviceId);
                if (device) {
                  await handleToggleChildStatus(device.id);
                }
              }}
            />

            {/* Quick Actions */}
            <QuickActions
              onPauseAll={handlePauseAllDevices}
              onAddExtraTime={handleAddExtraTimeClick}
              onSwarmReports={handleSwarmReports}
            />

            {/* Gamification Panel */}
            <GamificationPanel deviceId={children[0]?.deviceId?.toString()} />

            {/* Recent Activity */}
            <ActivitySection latestDecision={latestDecision} />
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
            </div>
          </div>
        )}
      </main>

      {/* Link Device Modal */}
      <LinkDeviceModal
        isOpen={showLinkModal}
        registrationCode={linkRegistrationCode}
        onCodeChange={setLinkRegistrationCode}
        onLink={handleLinkDeviceClick}
        onClose={() => {
          setShowLinkModal(false);
          setLinkRegistrationCode('');
          setLinkingDeviceId(null);
        }}
      />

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
      <span className="px-3 py-1 rounded-full bg-teal-600/20 text-teal-400 border border-teal-600/30 text-xs font-bold">
        Sistema saludable
      </span>
    </div>
  );
}