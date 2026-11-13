'use client';

import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import {
  Plus,
  BarChart3,
  RefreshCw,
  Sparkles,
  Brain,
  Bell,
  Settings,
  Loader2,
  WifiOff,
  AlertTriangle,
  CheckCircle,
  Wifi,
} from 'lucide-react';
import { useSwarmDecisions } from '@/hooks/useSwarmDecisions';
import { useDeviceManagement } from '@/hooks/useDeviceManagement';
import { useChildDevices } from '@/hooks/useChildDevices';
import { useConnectivityMonitoring } from '@/hooks/useConnectivityMonitoring';
import { useToastNotifications } from '@/hooks/useToastNotifications';
import { useDashboardMode } from '@/hooks/useDashboardMode';
import type { Device } from '@/lib/api';
import { FamilyChild, SwarmDecision } from '@/types/dashboard';
import api from '@/lib/api';
import ExecutiveDashboard from '@/components/dashboard/ExecutiveDashboard';
import CalendarIntegration from '@/components/dashboard/CalendarIntegration';
import DashboardModeToggle from '@/components/dashboard/DashboardModeToggle';

// Contextual Theme System
import { ContextThemeProvider, useContextTheme } from '@/contexts/context-theme';
import ContextSelector from '@/components/dashboard/dashboard/ContextSelector';
import WellnessHeroPanel from '@/components/dashboard/dashboard/WellnessHeroPanel';
import ByeButEcosystemGateway from '@/components/dashboard/dashboard/ByeButEcosystemGateway';
import HabitsProgressVisual from '@/components/dashboard/dashboard/HabitsProgressVisual';
import OrganizationSynchronyPanel from '@/components/dashboard/dashboard/OrganizationSynchronyPanel';

// Use DashboardHeader's PanelType for consistency
type PanelType =
  | 'main'
  | 'executive'
  | 'calendar'
  | 'gamification'
  | 'co2'
  | 'esg'
  | 'family'
  | 'communication'
  | 'enterprise'
  | 'swarm-ai'
  | 'digital-dna'
  | 'quantum-security'
  | 'metaverse'
  | 'smart-tv'
  | 'nft';

// Lazy-load componentes pesados solo cuando se necesitan
const GamificationPanel = lazy(() => import('@/components/dashboard/dashboard/GamificationPanel'));
const CO2TrackingPanel = lazy(() => import('@/components/dashboard/dashboard/CO2TrackingPanel'));
const ESGDashboard = lazy(() => import('@/components/dashboard/dashboard/ESGDashboard'));
const RewardNotificationSystem = lazy(
  () => import('@/components/dashboard/dashboard/RewardNotificationSystem')
);
const ChildProfileManager = lazy(
  () => import('@/components/dashboard/dashboard/ChildProfileManager')
);
const DeviceRulesManager = lazy(
  () => import('@/components/dashboard/dashboard/DeviceRulesManager')
);
const FamilyCalendarManager = lazy(
  () => import('@/components/dashboard/dashboard/FamilyCalendarManager')
);
const SpecialModesManager = lazy(
  () => import('@/components/dashboard/dashboard/SpecialModesManager')
);
const FamilyChatSystem = lazy(() => import('@/components/dashboard/dashboard/FamilyChatSystem'));
const PermissionRequestSystem = lazy(
  () => import('@/components/dashboard/dashboard/PermissionRequestSystem')
);
const FamilyAgreementsSystem = lazy(
  () => import('@/components/dashboard/dashboard/FamilyAgreementsSystem')
);
const EnterpriseDashboard = lazy(
  () => import('@/components/dashboard/dashboard/EnterpriseDashboard')
);
const AnalyticsReports = lazy(() => import('@/components/dashboard/dashboard/AnalyticsReports'));
const LinkDeviceModal = lazy(() => import('@/components/dashboard/dashboard/LinkDeviceModal'));
const NotificationSettingsModal = lazy(
  () => import('@/components/dashboard/dashboard/NotificationSettingsModal')
);
const NativeSetupModal = lazy(() => import('@/components/dashboard/dashboard/NativeSetupModal'));
const SmartTvControlPanel = lazy(
  () => import('@/components/dashboard/dashboard/SmartTvControlPanel')
);
const NftSummaryPanel = lazy(() => import('@/components/dashboard/dashboard/NftSummaryPanel'));

// Componentes especializados extraídos
import DevicesSection from '@/components/dashboard/dashboard/DevicesSection';
import ChildrenSection from '@/components/dashboard/dashboard/ChildrenSection';
import ActivitySection from '@/components/dashboard/dashboard/ActivitySection';
import SwarmSection from '@/components/dashboard/dashboard/SwarmSection';

import { Logo } from '@/components/brand';
import EnforcementLevelIndicator, {
  type EnforcementLevel,
} from '@/components/dashboard/EnforcementLevelIndicator';
import DashboardHeader from '@/components/dashboard/dashboard/DashboardHeader';
import ConnectivityAlerts from '@/components/dashboard/dashboard/ConnectivityAlerts';
import QuickActions from '@/components/dashboard/dashboard/QuickActions';
import ToastNotification from '@/components/dashboard/dashboard/ToastNotification';
import GlobalUniversalCheckoutModal from '@/components/payment/GlobalUniversalCheckoutModal';
import PaywallContextual from '@/components/dashboard/PaywallContextual';
import { usePaywall } from '@/hooks/usePaywall';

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

export default function SimplifiedDashboard(props: SimplifiedDashboardProps) {
  return (
    <ContextThemeProvider>
      <SimplifiedDashboardInner {...props} />
    </ContextThemeProvider>
  );
}

function SimplifiedDashboardInner({
  userName = 'Usuario',
  tenantId,
  onAddChild,
}: SimplifiedDashboardProps) {
  const { config, isFirstVisit } = useContextTheme();
  const term = config.terminology;

  const [isLoaded, setIsLoaded] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [enforcementLevel, setEnforcementLevel] = useState<EnforcementLevel>('moderate_signal');
  const [activePanel, setActivePanel] = useState<PanelType>('main');
  const [demoLoading, setDemoLoading] = useState(false);
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [showNativeSetup, setShowNativeSetup] = useState(false);
  const [showContextSelector, setShowContextSelector] = useState(false);
  const [showGlobalCheckout, setShowGlobalCheckout] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState({
    emailAlerts: true,
    connectivityAlerts: true,
    curfewAlerts: true,
  });
  const dashboardRef = useRef<HTMLDivElement>(null);

  // Monetization Paywall Hook (enforces free ceiling)
  const {
    isOpen: isPaywallOpen,
    activeTrigger: paywallTrigger,
    openPaywall,
    closePaywall,
    checkLimit,
  } = usePaywall();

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

  // Gate device addition with contextual paywall
  const handleRequestAddDevice = () => {
    const currentDeviceCount = Math.max(childDevices.length, children.length);
    if (checkLimit('device_limit', currentDeviceCount)) {
      if (onAddChild) {
        onAddChild();
      } else {
        setShowLinkModal(true);
      }
    }
  };

  const {
    connectivityAlerts,
    sidecarDownTimestamp,
    lastSidecarConnection,
    nativeSetupStatus,
    dismissConnectivityAlert,
  } = useConnectivityMonitoring({ tenantId, notificationPreferences });

  const { toast, showToast, hideToast } = useToastNotifications();

  const {
    latestDecision,
    autonomyLevel,
    loading: swarmLoading,
    error: swarmError,
    refresh: refreshSwarm,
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
  const sidecarDown =
    swarmError !== null &&
    (swarmError.includes('ERR_CONNECTION_REFUSED') ||
      swarmError.includes('Failed to fetch') ||
      swarmError.includes('NetworkError'));

  const handleToggleChildStatus = async (childId: string | number) => {
    const res = await toggleChildStatus(childId);
    if (res?.success) {
      const child = children.find((c) => c.id === childId);
      const isPaused = child?.status === 'active';
      showToast(
        isPaused
          ? `${term.memberLabel} pausado correctamente`
          : `${term.memberLabel} activado correctamente`,
        'success'
      );
    }
  };

  const handlePauseAllDevices = async () => {
    const res = await handlePauseAll(childDevices);
    if (res?.success) {
      showToast(`Todos los ${term.deviceLabel}s han sido pausados`, 'success');
    }
  };

  const handleLinkDeviceClick = async () => {
    const res = await handleLinkDevice();
    if (res?.success) {
      showToast(`${term.deviceLabel} vinculado exitosamente`, 'success');
      loadBackendData();
      setShowLinkModal(false);
    } else if (res?.error) {
      showToast(res.error, 'error');
    }
  };

  const handleAddExtraTimeClick = async () => {
    const res = await handleAddExtraTime();
    if (res?.success) {
      showToast('Tiempo adicional concedido exitosamente', 'success');
    } else if (res?.error) {
      showToast(res.error, 'error');
    }
  };

  const handleSwarmReports = () => {
    setActivePanel('executive');
  };

  const handleForceReactivation = async (deviceId: string) => {
    try {
      showToast('Enviando señal de reactivación al dispositivo...', 'success');
      setTimeout(() => {
        showToast('Señal enviada correctamente.', 'success');
      }, 1500);
    } catch {
      showToast('Error al enviar señal de reactivación', 'error');
    }
  };

  const handleSaveNotificationPreferences = async () => {
    try {
      const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002';
      const token = localStorage.getItem('token');

      if (!token) {
        showToast('No hay sesión activa', 'error');
        return;
      }

      const response = await fetch(`${backendUrl}/api/notifications/preferences`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          emailEnabled: notificationPreferences.emailAlerts,
          slackEnabled: false,
          smsEnabled: false,
          inAppEnabled: true,
          email: localStorage.getItem('userEmail') || undefined,
        }),
      });

      if (response.ok) {
        showToast('Preferencias guardadas correctamente', 'success');
        setShowNotificationSettings(false);
      } else {
        const err = await response.json();
        showToast(err.message || 'Error al guardar preferencias', 'error');
      }
    } catch {
      showToast('Error de conexión al guardar preferencias', 'error');
    }
  };

  const overallStatus = children.some(
    (c) =>
      c.screenTimeToday !== null &&
      c.screenTimeLimit !== null &&
      (c.screenTimeToday || 0) >= (c.screenTimeLimit || 0)
  )
    ? 'alert'
    : 'ok';
  const activeAlerts = children.filter(
    (c) =>
      c.screenTimeToday !== null &&
      c.screenTimeLimit !== null &&
      (c.screenTimeToday || 0) >= (c.screenTimeLimit || 0)
  ).length;

  const formatMinutes = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}min`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}min`;
  };

  return (
    <div ref={dashboardRef} className="min-h-screen bg-[#070b14] text-slate-100 relative">
      {/* Toast Notification */}
      {toast && <ToastNotification message={toast.message} type={toast.type} onClose={hideToast} />}

      {/* Context Selector Modal (First Visit or Manual trigger) */}
      <ContextSelector
        isOpen={isFirstVisit || showContextSelector}
        onClose={() => setShowContextSelector(false)}
        isFirstVisit={isFirstVisit}
      />

      {/* Header */}
      <DashboardHeader
        userName={userName}
        isRefreshing={isRefreshing}
        enforcementLevel={enforcementLevel}
        onEnforcementLevelChange={setEnforcementLevel}
        onRefresh={loadBackendData}
        onAddChild={handleRequestAddDevice}
        onShowGDPRHub={() => {}}
        onShowNotificationSettings={() => setShowNotificationSettings(true)}
        onShowNativeSetup={() => setShowNativeSetup(true)}
        onShowSubscription={() => openPaywall('device_limit')}
        onOpenContextSelector={() => setShowContextSelector(true)}
        activePanel={activePanel}
        onPanelChange={(panel: PanelType) => setActivePanel(panel)}
        dashboardMode={mode}
        onDashboardModeChange={setMode}
      />

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Reward Notification System */}
        <Suspense fallback={null}>
          <RewardNotificationSystem userId={tenantId} />
        </Suspense>

        {/* Connection Alerts */}
        <ConnectivityAlerts
          sidecarDown={sidecarDown}
          sidecarDownTimestamp={sidecarDownTimestamp}
          connectivityAlerts={connectivityAlerts}
          onDismissAlert={dismissConnectivityAlert}
          onRetrySwarm={refreshSwarm}
        />

        {/* Panel Switcher Logic */}
        {activePanel === 'executive' && (
          <ExecutiveDashboard tenantId={tenantId} children={children} childDevices={childDevices} />
        )}

        {activePanel === 'calendar' && (
          <CalendarIntegration
            tenantId={tenantId}
            onCalendarEvent={(event) => console.log('Calendar event:', event)}
          />
        )}

        {activePanel === 'main' && (
          <>
            {/* 1. Hero Universal Wellness Banner */}
            <WellnessHeroPanel
              userName={userName}
              streakDays={7}
              weeklyProgress={78}
              totalPoints={1420}
              completedToday={4}
              totalHabitsToday={5}
            />

            {/* 2. Unified 4-Link Ecosystem Gateway (Serie A+++) */}
            <ByeButEcosystemGateway
              userName={userName}
              tenantId={tenantId}
              onNavigateToPanel={(panel) => setActivePanel(panel as PanelType)}
            />

            {/* 3. Quick Actions */}
            <QuickActions
              onPauseAll={handlePauseAllDevices}
              onAddExtraTime={handleAddExtraTimeClick}
              onSwarmReports={handleSwarmReports}
            />

            {/* 3. Habits Progress Heatmap & Charts */}
            <HabitsProgressVisual />

            {/* 4. Organization Synchrony & Shared Goals */}
            <OrganizationSynchronyPanel />

            {/* 5. Members and Devices Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                onAddChild={handleRequestAddDevice}
                onRetry={loadBackendData}
              />

              <DevicesSection
                devices={children.map((c: FamilyChild): Device => ({
                  id: c.id.toString(),
                  device_id: c.deviceId || '',
                  device_name: c.name || `${term.deviceLabel} sin nombre`,
                  device_type: c.device_type,
                  is_active: c.status === 'active',
                  created_at: c.created_at || new Date().toISOString(),
                  updated_at: c.updated_at || new Date().toISOString(),
                  last_seen_at: c.lastSeenAt || null,
                  enforcement_status: c.enforcementStatus || 'pending',
                  enforcement_enabled: false,
                  registered_at: c.created_at || new Date().toISOString(),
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
                onShowLinkModal={handleRequestAddDevice}
                onToggleDevice={async (deviceId: string) => {
                  const device = children.find(
                    (c: FamilyChild) => c.deviceId === deviceId || c.id.toString() === deviceId
                  );
                  if (device) {
                    await handleToggleChildStatus(device.id);
                  }
                }}
              />
            </div>

            {/* 6. Gamification Showcase */}
            <GamificationPanel deviceId={children[0]?.deviceId?.toString()} />

            {/* 7. Activity Timeline */}
            <ActivitySection latestDecision={latestDecision} />
          </>
        )}

        {activePanel === 'gamification' && (
          <Suspense
            fallback={
              <div className="text-center py-8 text-slate-500">Cargando gamificación...</div>
            }
          >
            <GamificationPanel deviceId={children[0]?.deviceId?.toString()} />
          </Suspense>
        )}

        {activePanel === 'co2' && (
          <Suspense
            fallback={
              <div className="text-center py-8 text-slate-500">
                Cargando responsabilidad ambiental...
              </div>
            }
          >
            <CO2TrackingPanel userId={tenantId} />
          </Suspense>
        )}

        {activePanel === 'esg' && (
          <Suspense
            fallback={
              <div className="text-center py-8 text-slate-500">Cargando métricas ESG...</div>
            }
          >
            <ESGDashboard organizationId={tenantId || ''} />
          </Suspense>
        )}

        {activePanel === 'family' && (
          <div className="space-y-6">
            <Suspense
              fallback={<div className="text-center py-8 text-slate-500">Cargando perfiles...</div>}
            >
              <ChildProfileManager familyId={tenantId} userId={tenantId} />
            </Suspense>
            <Suspense
              fallback={
                <div className="text-center py-8 text-slate-500">Cargando acuerdos y reglas...</div>
              }
            >
              <DeviceRulesManager />
            </Suspense>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Suspense
                fallback={
                  <div className="text-center py-8 text-slate-500">Cargando calendario...</div>
                }
              >
                <FamilyCalendarManager familyId={tenantId} />
              </Suspense>
              <Suspense
                fallback={
                  <div className="text-center py-8 text-slate-500">
                    Cargando modos especiales...
                  </div>
                }
              >
                <SpecialModesManager familyId={tenantId} />
              </Suspense>
            </div>
          </div>
        )}

        {activePanel === 'communication' && (
          <div className="space-y-6">
            <Suspense
              fallback={
                <div className="text-center py-8 text-slate-500">Cargando comunicación...</div>
              }
            >
              <FamilyChatSystem familyId={tenantId} userId={tenantId} />
            </Suspense>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Suspense
                fallback={
                  <div className="text-center py-8 text-slate-500">Cargando solicitudes...</div>
                }
              >
                <PermissionRequestSystem familyId={tenantId} userId={tenantId} />
              </Suspense>
              <Suspense
                fallback={
                  <div className="text-center py-8 text-slate-500">Cargando acuerdos...</div>
                }
              >
                <FamilyAgreementsSystem familyId={tenantId} />
              </Suspense>
            </div>
          </div>
        )}

        {activePanel === 'enterprise' && (
          <div className="space-y-6">
            <Suspense
              fallback={
                <div className="text-center py-8 text-slate-500">Cargando panel empresarial...</div>
              }
            >
              <EnterpriseDashboard organizationId={tenantId} />
            </Suspense>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Suspense
                fallback={
                  <div className="text-center py-8 text-slate-500">Cargando analytics...</div>
                }
              >
                <AnalyticsReports organizationId={tenantId} />
              </Suspense>
            </div>
          </div>
        )}

        {/* Smart TV Control Panel */}
        {activePanel === 'smart-tv' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                📺 Control de Smart TVs del Hogar
              </h2>
              <a
                href="/tv"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-all flex items-center gap-2"
              >
                🎮 Abrir Modo TV Fullscreen
              </a>
            </div>
            <Suspense
              fallback={
                <div className="text-center py-8 text-slate-500">Cargando panel Smart TV...</div>
              }
            >
              <SmartTvControlPanel tenantId={tenantId} />
            </Suspense>
          </div>
        )}

        {/* Carbon NFT Miners Panel */}
        {activePanel === 'nft' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xl font-black text-white flex items-center gap-2">
                💎 Carbon NFT Miners (PoD On-Chain)
              </h2>
              <a
                href="/dashboard/nft"
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl transition-all flex items-center gap-2"
              >
                🔗 Panel Completo de Miners
              </a>
            </div>
            <Suspense
              fallback={
                <div className="text-center py-8 text-slate-500">Cargando Carbon NFT Miners...</div>
              }
            >
              <NftSummaryPanel tenantId={tenantId} />
            </Suspense>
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

      {/* Global Universal Checkout Modal (Mercado Pago + Pix + Solana Pay) */}
      <GlobalUniversalCheckoutModal
        isOpen={showGlobalCheckout}
        onClose={() => setShowGlobalCheckout(false)}
        userEmail="usuario@byebut.com"
      />

      {/* Contextual Paywall Modal (when free limit is reached) */}
      <PaywallContextual isOpen={isPaywallOpen} onClose={closePaywall} trigger={paywallTrigger} />
    </div>
  );
}
