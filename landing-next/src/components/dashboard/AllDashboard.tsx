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
import {
  devicesApi,
  childDevicesApi,
  screenTimeApi,
  type Device,
  type ChildDevice,
} from '@/lib/api';
import api from '@/lib/api';
import { useSwarmDecisions } from '@/hooks/hooks/useSwarmDecisions';
import { useUserContext } from '@/hooks/useUserContext';
import { FamilyChild, SwarmDecision } from '@/types/dashboard';
import ExecutiveDashboard from '@/components/dashboard/ExecutiveDashboard';
import CalendarIntegration from '@/components/dashboard/CalendarIntegration';

// Contextual Theme System
import { ContextThemeProvider, useContextTheme } from '@/contexts/context-theme';
import ContextSelector from '@/components/dashboard/dashboard/ContextSelector';
import WellnessHeroPanel from '@/components/dashboard/dashboard/WellnessHeroPanel';
import ByeButEcosystemGateway from '@/components/dashboard/dashboard/ByeButEcosystemGateway';
import HabitsProgressVisual from '@/components/dashboard/dashboard/HabitsProgressVisual';
import OrganizationSynchronyPanel from '@/components/dashboard/dashboard/OrganizationSynchronyPanel';

// Local interface definitions for compatibility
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
import GlobalUniversalCheckoutModal from '@/components/payment/GlobalUniversalCheckoutModal';

// Componentes especializados extraídos
import DevicesSection from '@/components/dashboard/dashboard/DevicesSection';
import ChildrenSection from '@/components/dashboard/dashboard/ChildrenSection';
import ActivitySection from '@/components/dashboard/dashboard/ActivitySection';
import SwarmSection from '@/components/dashboard/dashboard/SwarmSection';
import AIInsightsPanel from '@/components/dashboard/dashboard/AIInsightsPanel';
import PrivacyConsentManager from '@/components/dashboard/dashboard/PrivacyConsentManager';
import DataAnalyticsDashboard from '@/components/dashboard/dashboard/DataAnalyticsDashboard';

import { Logo } from '@/components/brand';
import EnforcementLevelIndicator, {
  type EnforcementLevel,
} from '@/components/dashboard/EnforcementLevelIndicator';
import DashboardHeader from '@/components/dashboard/dashboard/DashboardHeader';
import ConnectivityAlerts from '@/components/dashboard/dashboard/ConnectivityAlerts';
import QuickActions from '@/components/dashboard/dashboard/QuickActions';
import ToastNotification from '@/components/dashboard/dashboard/ToastNotification';

function mapDeviceToChild(d: Device, isTransitioning = false): FamilyChild {
  const deviceType =
    d.device_type === 'android'
      ? ('android' as const)
      : d.device_type === 'ios'
        ? ('ios' as const)
        : d.device_type === 'desktop'
          ? ('windows' as const)
          : d.device_type === 'web'
            ? ('windows' as const)
            : ('windows' as const);

  return {
    id: d.id,
    child_name: d.device_name || 'Dispositivo sin nombre',
    name: d.device_name || 'Dispositivo sin nombre',
    age: 0,
    daily_limit_minutes: 0,
    is_paused: d.is_active === false,
    device_type: deviceType,
    curfew_enabled: false,
    app_limits_enabled: false,
    content_filtering_enabled: false,
    created_at: d.created_at || new Date().toISOString(),
    updated_at: d.updated_at || new Date().toISOString(),
    status: d.is_active === false ? 'paused' : 'active',
    enforcementStatus: d.enforcement_status,
    deviceId: d.device_id,
    device: `${deviceType} (${d.device_id})`,
    lastSeenAt: d.last_seen_at,
    isTransitioning,
  };
}

function mapDeviceToChildForArray(d: Device): FamilyChild {
  return mapDeviceToChild(d, false);
}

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

export default function AllDashboard(props: AllDashboardProps) {
  return (
    <ContextThemeProvider>
      <AllDashboardInner {...props} />
    </ContextThemeProvider>
  );
}

function AllDashboardInner({ userName = 'Usuario', tenantId, onAddChild }: AllDashboardProps) {
  const { config, isFirstVisit } = useContextTheme();
  const term = config.terminology;

  // Context detection for dashboard adaptation
  const {
    context,
    loading: contextLoading,
    isEnterprise,
    isFamily,
    isSchool,
    isGovernment,
  } = useUserContext();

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
    curfewAlerts: true,
  });
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [showNativeSetup, setShowNativeSetup] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [showContextSelector, setShowContextSelector] = useState(false);
  const [nativeSetupStatus, setNativeSetupStatus] = useState<
    Record<string, 'configured' | 'pending' | 'skipped'>
  >({});
  const [activePanel, setActivePanel] = useState<PanelType>('main');
  const dashboardRef = useRef<HTMLDivElement>(null);

  const [childDevices, setChildDevices] = useState<ChildDevice[]>([]);
  const [childDevicesScreenTime, setChildDevicesScreenTime] = useState<
    Record<string, { total_minutes: number; session_count: number }>
  >({});
  const [showLinkModal, setShowLinkModal] = useState<boolean>(false);
  const [linkRegistrationCode, setLinkRegistrationCode] = useState<string>('');
  const [linkingDeviceId, setLinkingDeviceId] = useState<string | null>(null);

  const {
    latestDecision,
    autonomyLevel,
    loading: swarmLoading,
    error: swarmError,
    refresh: refreshSwarm,
  } = useSwarmDecisions(tenantId);

  useEffect(() => {
    setIsLoaded(true);
  }, []);

  const loadBackendData = async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      const devices = await devicesApi.list();
      if (Array.isArray(devices)) {
        setChildren(devices.map(mapDeviceToChildForArray));
      }
    } catch {
      setError('No se pudieron cargar los dispositivos desde el backend');
    } finally {
      setIsRefreshing(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBackendData();
  }, []);

  const toggleChildStatus = async (childId: string | number) => {
    const child = children.find((c) => c.id === childId);
    if (!child) return;
    const newStatus = child.status === 'active' ? 'paused' : 'active';
    setChildren((prev) => prev.map((c) => (c.id === childId ? { ...c, status: newStatus } : c)));
    setToast({ message: `${term.memberLabel} actualizado`, type: 'success' });
  };

  const handlePauseAllDevices = () => {
    setChildren((prev) => prev.map((c) => ({ ...c, status: 'paused' })));
    setToast({ message: `Todos los ${term.deviceLabel}s pausados`, type: 'success' });
  };

  const handleAddExtraTimeClick = () => {
    setToast({ message: 'Tiempo adicional concedido', type: 'success' });
  };

  const sidecarDown = swarmError !== null;

  return (
    <div ref={dashboardRef} className="min-h-screen bg-[#070b14] text-slate-100 relative">
      {toast && (
        <ToastNotification
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <ContextSelector
        isOpen={isFirstVisit || showContextSelector}
        onClose={() => setShowContextSelector(false)}
        isFirstVisit={isFirstVisit}
      />

      <DashboardHeader
        userName={userName}
        isRefreshing={isRefreshing}
        enforcementLevel={enforcementLevel}
        onEnforcementLevelChange={setEnforcementLevel}
        onRefresh={loadBackendData}
        onAddChild={onAddChild || (() => setShowLinkModal(true))}
        onShowGDPRHub={() => {}}
        onShowNotificationSettings={() => setShowNotificationSettings(true)}
        onShowNativeSetup={() => setShowNativeSetup(true)}
        onShowSubscription={() => setShowSubscriptionModal(true)}
        onOpenContextSelector={() => setShowContextSelector(true)}
        activePanel={activePanel}
        onPanelChange={(panel: PanelType) => setActivePanel(panel)}
      />

      {/* Context-Aware Welcome Banner */}
      {!contextLoading && context && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div
            className={`rounded-xl p-6 ${
              isEnterprise
                ? 'bg-gradient-to-r from-blue-600 to-indigo-700'
                : isSchool
                  ? 'bg-gradient-to-r from-orange-500 to-amber-600'
                  : isGovernment
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-700'
                    : 'bg-gradient-to-r from-purple-600 to-pink-600'
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white mb-1">
                  {isEnterprise && 'Panel de Productividad Empresarial'}
                  {isSchool && 'Panel de Gestión Escolar'}
                  {isGovernment && 'Panel de Servicios Públicos'}
                  {isFamily && 'Panel de Bienestar Familiar'}
                </h2>
                <p className="text-white/90">
                  {isEnterprise && 'Optimiza la productividad de tu organización'}
                  {isSchool && 'Gestiona el uso de tecnología en el aula'}
                  {isGovernment && 'Mejora la atención ciudadana'}
                  {isFamily && 'Crea un equilibrio digital saludable para tu familia'}
                </p>
              </div>
              <div className="text-4xl">
                {isEnterprise && '🏢'}
                {isSchool && '🏫'}
                {isGovernment && '🏛️'}
                {isFamily && '👨‍👩‍👧‍👦'}
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <Suspense fallback={null}>
          <RewardNotificationSystem userId={tenantId} />
        </Suspense>

        <ConnectivityAlerts
          sidecarDown={sidecarDown}
          sidecarDownTimestamp={sidecarDownTimestamp}
          connectivityAlerts={connectivityAlerts}
          onDismissAlert={(a) => setConnectivityAlerts((prev) => prev.filter((x) => x !== a))}
          onRetrySwarm={refreshSwarm}
        />

        {activePanel === 'main' && (
          <>
            <WellnessHeroPanel
              userName={userName}
              streakDays={14}
              weeklyProgress={84}
              totalPoints={2350}
              completedToday={5}
              totalHabitsToday={6}
            />

            {/* Unified 4-Link Ecosystem Gateway (Serie A+++) */}
            <ByeButEcosystemGateway
              userName={userName}
              tenantId={tenantId}
              onNavigateToPanel={(panel) => setActivePanel(panel as PanelType)}
            />

            <QuickActions
              onPauseAll={handlePauseAllDevices}
              onAddExtraTime={handleAddExtraTimeClick}
              onSwarmReports={() => setActivePanel('executive')}
            />

            <HabitsProgressVisual />

            <OrganizationSynchronyPanel />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <ChildrenSection
                children={children}
                loading={loading}
                error={error}
                latestDecision={latestDecision}
                pausingDeviceId={pausingDeviceId}
                hoveredCard={hoveredCard}
                formatMinutes={(m) => `${m}m`}
                formatTimeAgo={formatTimeAgo}
                toggleChildStatus={toggleChildStatus}
                setHoveredCard={setHoveredCard}
                onAddChild={() => setShowLinkModal(true)}
                onRetry={loadBackendData}
              />

              <DevicesSection
                // @ts-ignore - FamilyChild to Device mapping compatibility
                devices={children.map((c: FamilyChild) => ({
                  id: c.id.toString(),
                  device_id: c.deviceId || '',
                  device_name: c.name || `${term.deviceLabel} sin nombre`,
                  device_type: c.device_type,
                  is_active: c.status === 'active',
                  created_at: c.created_at,
                  updated_at: c.updated_at,
                  last_seen_at: c.lastSeenAt || null,
                  enforcement_status: c.enforcementStatus || 'pending',
                  enforcement_enabled: false,
                  registered_at: c.created_at || new Date().toISOString(),
                }))}
                childDevices={childDevices}
                childDevicesScreenTime={childDevicesScreenTime}
                onPauseChildDevice={async () => {}}
                onResumeChildDevice={async () => {}}
                onForceReactivation={async () => {}}
                onShowLinkModal={() => setShowLinkModal(true)}
                onToggleDevice={async (id) => toggleChildStatus(id)}
              />
            </div>

            <GamificationPanel deviceId={children[0]?.deviceId?.toString()} />

            <ActivitySection latestDecision={latestDecision} />

            {/* AI Insights Panel - Context-Aware */}
            {!contextLoading && context && <AIInsightsPanel contextType={context.context_type} />}

            {/* Privacy Consent Manager - Data Compliance */}
            {!contextLoading && context && <PrivacyConsentManager />}

            {/* Data Analytics Dashboard - For Enterprise Users */}
            {!contextLoading &&
              context &&
              (context.context_type?.startsWith('Enterprise') ||
                context.context_type === 'School') && (
                <DataAnalyticsDashboard organizationId={tenantId} />
              )}
          </>
        )}

        {activePanel === 'executive' && (
          <ExecutiveDashboard tenantId={tenantId} children={children} childDevices={childDevices} />
        )}

        {activePanel === 'calendar' && (
          <CalendarIntegration tenantId={tenantId} onCalendarEvent={() => {}} />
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

      <LinkDeviceModal
        isOpen={showLinkModal}
        registrationCode={linkRegistrationCode}
        onCodeChange={setLinkRegistrationCode}
        onLink={() => setShowLinkModal(false)}
        onClose={() => setShowLinkModal(false)}
      />

      <NotificationSettingsModal
        isOpen={showNotificationSettings}
        preferences={notificationPreferences}
        onPreferencesChange={setNotificationPreferences}
        onSave={() => setShowNotificationSettings(false)}
        onClose={() => setShowNotificationSettings(false)}
      />

      <NativeSetupModal
        isOpen={showNativeSetup}
        childDevices={childDevices}
        nativeSetupStatus={nativeSetupStatus}
        onClose={() => setShowNativeSetup(false)}
        onConfigureDevice={() => {}}
      />

      {/* Global Universal Checkout Modal (Stripe + Pix + Solana Pay) */}
      <GlobalUniversalCheckoutModal
        isOpen={showSubscriptionModal}
        onClose={() => setShowSubscriptionModal(false)}
        userEmail="usuario@byebut.com"
      />
    </div>
  );
}
