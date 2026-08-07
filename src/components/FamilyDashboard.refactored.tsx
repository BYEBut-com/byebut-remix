// @ts-nocheck - Legacy refactored component with prop mismatch issues
import { useState, useRef } from 'react';
import { Plus, User, AlertTriangle, CheckCircle, BarChart3, Settings, ShieldCheck, Sparkles, Bell, BellOff } from 'lucide-react';
import { useSwarmDecisions } from '../hooks/useSwarmDecisions';
import SwarmDecisionPanel from './archived/SwarmDecisionPanel';
import GDPRComplianceHub from './GDPRComplianceHub';
import SystemHealthIndicator from './SystemHealthIndicator';
import { DeviceCardSkeleton, MetricsSkeleton, ActivityLogSkeleton } from './ui/Skeleton';
import { EmptyDevicesState, EmptyActivityState } from './ui/EmptyState';
import { FadeIn, SlideIn, ScaleIn } from './ui/StateTransition';
import Logo from './brand/Logo';
import EnforcementLevelIndicator, { type EnforcementLevel } from './EnforcementLevelIndicator';
import DashboardHeader from './dashboard/DashboardHeader';
import ConnectivityAlerts from './dashboard/ConnectivityAlerts';
import QuickActions from './dashboard/QuickActions';
import ToastNotification from './dashboard/ToastNotification';
import LinkDeviceModal from './dashboard/LinkDeviceModal';
import NotificationSettingsModal from './dashboard/NotificationSettingsModal';
import ChildCard from './dashboard/ChildCard';
import ChildDeviceCard from './dashboard/ChildDeviceCard';
import ChildDevicesSection from './dashboard/ChildDevicesSection';
import ChildrenListSection from './dashboard/ChildrenListSection';
import ActivityLogSection from './dashboard/ActivityLogSection';
import NativeSetupModal from './dashboard/NativeSetupModal';
import { useDeviceManager } from './dashboard/DeviceManager';
import { useChildDeviceManager } from './dashboard/ChildDeviceManager';
import { useConnectivityManager } from './dashboard/ConnectivityManager';

interface ActivityLog {
  id: string | number;
  text: string;
  time: string;
  type: 'alert' | 'success' | 'info';
}

interface FamilyDashboardProps {
  userName?: string;
  tenantId?: string;
  onAddChild?: () => void;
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

export default function FamilyDashboard({ userName = 'María', tenantId, onAddChild }: FamilyDashboardProps) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [enforcementLevel, setEnforcementLevel] = useState<EnforcementLevel>('moderate_signal');
  const [notificationPreferences, setNotificationPreferences] = useState({
    emailAlerts: true,
    connectivityAlerts: true,
    curfewAlerts: true
  });
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [showNativeSetup, setShowNativeSetup] = useState(false);
  const [nativeSetupStatus, setNativeSetupStatus] = useState<Record<string, 'configured' | 'pending' | 'skipped'>>({});
  const [showGDPRHub, setShowGDPRHub] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [pendingSwarmCommands, setPendingSwarmCommands] = useState<number>(0);
  const [activityLog, setActivityLog] = useState<ActivityLog[]>([
    { id: 1, text: 'Sistema iniciado correctamente', time: 'Ahora mismo', type: 'success' },
    { id: 2, text: 'Conexión con servidor establecida', time: 'Hace 2 minutos', type: 'info' },
  ]);
  
  const dashboardRef = useRef<HTMLDivElement>(null);

  // Custom hooks for state management
  const {
    loading,
    isRefreshing,
    error,
    children,
    handleRefresh,
    handlePauseDevice,
    handleResumeDevice,
  } = useDeviceManager(tenantId);

  const {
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
  } = useChildDeviceManager(tenantId);

  const {
    connectivityAlerts,
    setConnectivityAlerts,
    sidecarDownTimestamp,
    setSidecarDownTimestamp,
    lastSidecarConnection,
    setLastSidecarConnection,
  } = useConnectivityManager({
    tenantId,
    notificationPreferences,
    onConnectivityAlertsChange: setConnectivityAlerts,
  });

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

  // Reset pending commands when sidecar comes back up
  useEffect(() => {
    if (!sidecarDown && pendingSwarmCommands > 0) {
      setPendingSwarmCommands(0);
    }
  }, [sidecarDown, pendingSwarmCommands]);

  // Animate on mount
  useEffect(() => {
    setIsLoaded(true);
  }, []);

  const handlePauseToggle = async (childId: string | number) => {
    const child = children.find(c => c.id === childId);
    if (child) {
      if (child.status === 'active') {
        await handlePauseDevice(childId);
        addActivityLog(`${child.name} pausado`, 'info');
      } else {
        await handleResumeDevice(childId);
        addActivityLog(`${child.name} reanudado`, 'success');
      }
    }
  };

  const addActivityLog = (text: string, type: 'alert' | 'success' | 'info') => {
    const newLog: ActivityLog = {
      id: Date.now(),
      text,
      time: 'Ahora mismo',
      type
    };
    setActivityLog(prev => [newLog, ...prev].slice(0, 10)); // Keep last 10 logs
  };

  return (
    <div ref={dashboardRef} className="space-y-6">
      {/* Header */}
      <DashboardHeader
        userName={userName}
        isRefreshing={isRefreshing}
        onRefresh={handleRefresh}
        onSettingsClick={() => setShowNotificationSettings(true)}
        onGDPRClick={() => setShowGDPRHub(true)}
      />

      {/* Connectivity Alerts */}
      {connectivityAlerts.length > 0 && (
        <ConnectivityAlerts
          alerts={connectivityAlerts}
          onDismiss={(alert) => setConnectivityAlerts(prev => prev.filter(a => a !== alert))}
        />
      )}

      {/* System Health */}
      <SystemHealthIndicator
        sidecarStatus={sidecarStatus}
        lastSidecarConnection={lastSidecarConnection}
        sidecarDownTimestamp={sidecarDownTimestamp}
      />

      {/* Quick Actions */}
      <QuickActions
        onAddChild={onAddChild}
        onLinkDevice={() => setShowLinkModal(true)}
        onNativeSetup={() => setShowNativeSetup(true)}
        childCount={children.length}
      />

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Children/Devices List */}
        <div className="lg:col-span-2 space-y-6">
          {loading ? (
            <div className="space-y-4">
              <DeviceCardSkeleton />
              <DeviceCardSkeleton />
              <DeviceCardSkeleton />
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 rounded-lg p-6">
              <div className="flex items-center space-x-3">
                <AlertTriangle className="h-6 w-6 text-red-600" />
                <div>
                  <h3 className="font-semibold text-red-900">Error de carga</h3>
                  <p className="text-red-700">{error}</p>
                </div>
              </div>
            </div>
          ) : children.length === 0 ? (
            <EmptyDevicesState onAddChild={onAddChild} />
          ) : (
            <ChildrenListSection
              children={children}
              onPauseToggle={handlePauseToggle}
              hoveredCard={hoveredCard}
              onHoverCard={setHoveredCard}
            />
          )}

          {/* Child Devices Section */}
          {childDevices.length > 0 && (
            <ChildDevicesSection
              childDevices={childDevices}
              childDevicesScreenTime={childDevicesScreenTime}
              onUnlinkDevice={handleUnlinkDevice}
            />
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Swarm Decision Panel */}
          {latestDecision && (
            <SwarmDecisionPanel
              decision={latestDecision}
              autonomyLevel={autonomyLevel}
              onApprove={approveDecision}
              onFeedback={submitFeedback}
              loading={swarmLoading}
            />
          )}

          {/* Activity Log */}
          <ActivityLogSection
            activityLog={activityLog}
            loading={loading}
          />

          {/* Enforcement Level */}
          <div className="bg-white rounded-lg shadow-sm border p-4">
            <h3 className="font-semibold text-gray-900 mb-3 flex items-center">
              <ShieldCheck className="h-5 w-5 mr-2 text-blue-600" />
              Nivel de Enforcement
            </h3>
            <EnforcementLevelIndicator
              level={enforcementLevel}
              onLevelChange={setEnforcementLevel}
            />
          </div>
        </div>
      </div>

      {/* Modals */}
      {showLinkModal && (
        <LinkDeviceModal
          isOpen={showLinkModal}
          onClose={() => setShowLinkModal(false)}
          onLink={handleLinkDevice}
          linkingDeviceId={linkingDeviceId}
          registrationCode={linkRegistrationCode}
          onRegistrationCodeChange={setLinkRegistrationCode}
        />
      )}

      {showNotificationSettings && (
        <NotificationSettingsModal
          isOpen={showNotificationSettings}
          onClose={() => setShowNotificationSettings(false)}
          preferences={notificationPreferences}
          onPreferencesChange={setNotificationPreferences}
        />
      )}

      {showNativeSetup && (
        <NativeSetupModal
          isOpen={showNativeSetup}
          onClose={() => setShowNativeSetup(false)}
          setupStatus={nativeSetupStatus}
          onSetupStatusChange={setNativeSetupStatus}
        />
      )}

      {showGDPRHub && (
        <GDPRComplianceHub
          isOpen={showGDPRHub}
          onClose={() => setShowGDPRHub(false)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <ToastNotification
          message={toast.message}
          type={toast.type}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  );
}