/**
 * Unified Monitoring Dashboard - Dashboard consolidado de métricas
 *
 * Propósito:
 * - Consolidar métricas de todos los sistemas (Prometheus, OpenTelemetry, Health Checks)
 * - Visibilidad unificada de infraestructura, seguridad, y compliance
 * - Alertas en tiempo real y tendencias históricas
 *
 * Prioridad: Fase 2 - Consolidación Monitoreo
 */

'use client';

import { useState, useEffect } from 'react';
import { authenticatedFetch } from '@/lib/api';
import {
  Activity,
  Database,
  Server,
  Shield,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  Cpu,
  HardDrive,
  Network,
  Zap,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  Settings,
  Download,
  Bell,
} from 'lucide-react';

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  components: {
    redis: ComponentHealth;
    r2: ComponentHealth;
    database: ComponentHealth;
    rustSidecar: ComponentHealth;
    nextjs: ComponentHealth;
  };
}

interface ComponentHealth {
  status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  latency?: number;
  error?: string;
  lastCheck?: string;
}

interface SecurityMetrics {
  timestamp: string;
  webhooks: {
    nonceCache: {
      size: number;
      maxSize: number;
      utilization: string;
      hitRate: string;
      duplicateRate: string;
    };
  };
  auth?: {
    jwtValidationRate: number | null;
    deviceJWTErrors: number | null;
    authFailureRate: number | null;
  };
}

// Shape real de GET /api/v1/system/host-metrics (server/routes/system.ts).
// cpu.usage/disk/network pueden ser null cuando no son medibles — la UI
// muestra "N/D" en vez de inventar valores.
interface SystemMetrics {
  timestamp: string;
  cpu: {
    usage: number | null;
    cores: number;
  };
  memory: {
    used_gb: number;
    total_gb: number;
    usage: number;
  };
  network: {
    in: number;
    out: number;
  } | null;
  disk: {
    used_gb: number;
    total_gb: number;
    usage: number | null;
  } | null;
}

interface ComplianceMetrics {
  timestamp: string;
  gdpr: {
    status: 'compliant' | 'action_required' | 'non_compliant';
    childrenDataRetention: string;
    telemetryRetention: string;
    consentRecords: string;
  };
  lgpd: {
    status: 'compliant' | 'action_required' | 'non_compliant';
    lastAudit: string;
  };
}

interface Alert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  timestamp: string;
  source: string;
}

export default function UnifiedMonitoringDashboard() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [healthStatus, setHealthStatus] = useState<HealthStatus | null>(null);
  const [securityMetrics, setSecurityMetrics] = useState<SecurityMetrics | null>(null);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics | null>(null);
  const [complianceMetrics, setComplianceMetrics] = useState<ComplianceMetrics | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(30); // segundos
  // Timestamp de la última vez que AL MENOS un endpoint respondió OK.
  const [lastFetchAt, setLastFetchAt] = useState<Date | null>(null);

  // Cargar datos iniciales
  useEffect(() => {
    loadAllMetrics();

    if (autoRefresh) {
      const interval = setInterval(loadAllMetrics, refreshInterval * 1000);
      return () => clearInterval(interval);
    }
  }, [autoRefresh, refreshInterval]);

  const loadAllMetrics = async () => {
    try {
      setRefreshing(true);
      let anyEndpointOk = false;

      // Cargar health status
      const healthRes = await authenticatedFetch('/api/v1/monitoring/health');
      if (healthRes.ok) {
        anyEndpointOk = true;
        const healthData = await healthRes.json();
        setHealthStatus(healthData);
      }

      // Cargar security metrics
      const securityRes = await authenticatedFetch('/api/v1/monitoring/security');
      if (securityRes.ok) {
        anyEndpointOk = true;
        const securityData = await securityRes.json();
        setSecurityMetrics(securityData);
      }

      // Cargar compliance metrics (nuevo endpoint)
      const complianceRes = await authenticatedFetch('/api/v1/compliance/status');
      if (complianceRes.ok) {
        anyEndpointOk = true;
        const complianceData = await complianceRes.json();
        const frameworks = complianceData.frameworks ?? complianceData.framework ?? {};
        const retention = Array.isArray(complianceData.data_retention)
          ? complianceData.data_retention
          : [];
        const findRetention = (table: string) =>
          retention.find((d: any) => d.table_name === table)?.retention_policy || 'N/A';
        setComplianceMetrics({
          timestamp: complianceData.timestamp,
          gdpr: {
            status: frameworks.gdpr?.status ?? 'not_assessed',
            childrenDataRetention: findRetention('children'),
            telemetryRetention: findRetention('device_telemetry'),
            consentRecords: findRetention('data_consent_records'),
          },
          lgpd: {
            status: frameworks.lgpd?.status ?? 'not_assessed',
            lastAudit: frameworks.lgpd?.last_audit ?? 'N/A',
          },
        });
      }

      // Cargar Prometheus metrics (si están disponibles)
      const prometheusRes = await authenticatedFetch('/api/metrics');
      if (prometheusRes.ok) {
        anyEndpointOk = true;
        // Parsear métricas de Prometheus si existen
        console.log('Prometheus metrics available');
      }

      if (anyEndpointOk) {
        setLastFetchAt(new Date());
      }

      // Métricas de host reales: GET /api/v1/system/host-metrics
      // (admin-only, CPU/RAM muestreados del OS + disco via statfs).
      const hostRes = await authenticatedFetch('/api/v1/system/host-metrics');
      if (hostRes.ok) {
        anyEndpointOk = true;
        const host = await hostRes.json();
        setSystemMetrics({
          timestamp: host.timestamp,
          cpu: host.cpu ?? { usage: null, cores: 0 },
          memory: {
            used_gb: host.memory?.used_gb ?? 0,
            total_gb: host.memory?.total_gb ?? 0,
            usage: host.memory?.usage ?? 0,
          },
          network: host.network ?? null,
          disk: host.disk ?? null,
        });
      }

      // Generar alerts basados en el estado
      generateAlerts(healthStatus, securityMetrics, complianceMetrics);
    } catch (error) {
      console.error('Error loading metrics:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const generateAlerts = (
    health: HealthStatus | null,
    security: SecurityMetrics | null,
    compliance: ComplianceMetrics | null
  ) => {
    const newAlerts: Alert[] = [];

    if (health?.status === 'unhealthy') {
      newAlerts.push({
        id: 'health-critical',
        severity: 'critical',
        title: 'System Health Critical',
        description: 'One or more components are unhealthy',
        timestamp: new Date().toISOString(),
        source: 'health-check',
      });

      // Enviar notificación real para alertas críticas
      sendRealTimeAlert(
        'health',
        'critical',
        'System Health Critical',
        'One or more components are unhealthy',
        { health }
      );
    }

    if (
      security?.webhooks?.nonceCache?.duplicateRate &&
      parseFloat(security.webhooks.nonceCache.duplicateRate) > 5
    ) {
      newAlerts.push({
        id: 'security-duplicates',
        severity: 'warning',
        title: 'High Duplicate Rate',
        description: `Nonce cache duplicate rate: ${security.webhooks.nonceCache.duplicateRate}`,
        timestamp: new Date().toISOString(),
        source: 'security-metrics',
      });

      // Enviar notificación para alertas de seguridad
      sendRealTimeAlert(
        'security',
        'warning',
        'High Duplicate Rate',
        `Nonce cache duplicate rate: ${security.webhooks.nonceCache.duplicateRate}`,
        { security }
      );
    }

    if (compliance?.gdpr?.status === 'action_required') {
      newAlerts.push({
        id: 'compliance-action',
        severity: 'warning',
        title: 'GDPR Compliance Action Required',
        description: 'Some data retention policies need attention',
        timestamp: new Date().toISOString(),
        source: 'compliance-check',
      });

      // Enviar notificación para alertas de compliance
      sendRealTimeAlert(
        'compliance',
        'warning',
        'GDPR Compliance Action Required',
        'Some data retention policies need attention',
        { compliance }
      );
    }

    setAlerts(newAlerts);
  };

  const sendRealTimeAlert = async (
    alertType: 'health' | 'security' | 'compliance' | 'performance',
    severity: 'critical' | 'warning' | 'info',
    title: string,
    message: string,
    metadata?: Record<string, any>
  ) => {
    try {
      const response = await authenticatedFetch('/api/v1/notifications/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          alertType,
          severity,
          title,
          message,
          metadata,
        }),
      });

      if (response.ok) {
        const result = await response.json();
        console.log('[Monitoring] Alert sent successfully:', result);
      } else {
        console.error('[Monitoring] Failed to send alert:', await response.text());
      }
    } catch (error) {
      console.error('[Monitoring] Error sending real-time alert:', error);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
        return 'text-green-500';
      case 'degraded':
        return 'text-yellow-500';
      case 'unhealthy':
        return 'text-red-500';
      case 'compliant':
        return 'text-green-500';
      case 'action_required':
        return 'text-yellow-500';
      case 'non_compliant':
        return 'text-red-500';
      default:
        return 'text-slate-500';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
      case 'compliant':
        return <CheckCircle className="w-5 h-5" />;
      case 'degraded':
      case 'action_required':
        return <AlertTriangle className="w-5 h-5" />;
      case 'unhealthy':
      case 'non_compliant':
        return <XCircle className="w-5 h-5" />;
      default:
        return <Clock className="w-5 h-5" />;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Dashboard de Monitoreo Unificado</h1>
          <p className="text-slate-400 mt-1">
            Visibilidad consolidada de infraestructura, seguridad y compliance
          </p>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-4 py-2 rounded-lg flex items-center gap-2 ${
              autoRefresh ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/[0.08] text-slate-200'
            }`}
          >
            <Activity className="w-4 h-4" />
            {autoRefresh ? 'Auto-refresh ON' : 'Auto-refresh OFF'}
          </button>
          <button
            onClick={loadAllMetrics}
            disabled={refreshing}
            className="px-4 py-2 bg-blue-500/100 text-white rounded-lg flex items-center gap-2 hover:bg-blue-600 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            disabled
            title="Próximamente"
            className="px-4 py-2 bg-white/[0.08] text-slate-200 rounded-lg flex items-center gap-2 hover:bg-white/[0.12]"
          >
            <Settings className="w-4 h-4" />
            Config
          </button>
        </div>
      </div>

      {/* Overall Status */}
      <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div
              className={`p-3 rounded-full ${getStatusColor(healthStatus?.status || 'unknown')} bg-opacity-10`}
            >
              <Activity className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">Estado General del Sistema</h2>
              <p className="text-slate-400">
                Última actualización:{' '}
                {lastFetchAt ? lastFetchAt.toLocaleString() : 'nunca (sin datos del servidor)'}
              </p>
            </div>
          </div>
          <div
            className={`flex items-center gap-2 ${getStatusColor(healthStatus?.status || 'unknown')}`}
          >
            {getStatusIcon(healthStatus?.status || 'unknown')}
            <span className="text-xl font-semibold capitalize">
              {healthStatus?.status || 'Unknown'}
            </span>
          </div>
        </div>
      </div>

      {/* Alerts Section */}
      {alerts.length > 0 && (
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <div className="flex items-center gap-2 mb-4">
            <Bell className="w-5 h-5 text-orange-500" />
            <h3 className="text-lg font-semibold text-white">Alertas Activas</h3>
            <span className="bg-orange-500/15 text-orange-300 px-2 py-1 rounded-full text-sm">
              {alerts.length}
            </span>
          </div>
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-4 rounded-lg border-l-4 ${
                  alert.severity === 'critical'
                    ? 'border-red-500 bg-red-500/10'
                    : alert.severity === 'warning'
                      ? 'border-yellow-500 bg-yellow-500/10'
                      : 'border-blue-500 bg-blue-500/10'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-semibold text-white">{alert.title}</h4>
                    <p className="text-sm text-slate-400">{alert.description}</p>
                  </div>
                  <span className="text-xs text-slate-500">
                    {new Date(alert.timestamp).toLocaleString()}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Component Health Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Redis */}
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-blue-500" />
              <h3 className="font-semibold text-white">Redis</h3>
            </div>
            <div className={getStatusColor(healthStatus?.components.redis?.status || 'unknown')}>
              {getStatusIcon(healthStatus?.components.redis?.status || 'unknown')}
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Estado:</span>
              <span className="font-medium capitalize">
                {healthStatus?.components.redis?.status || 'Unknown'}
              </span>
            </div>
            {healthStatus?.components.redis?.latency && (
              <div className="flex justify-between">
                <span className="text-slate-400">Latencia:</span>
                <span className="font-medium">{healthStatus.components.redis.latency}ms</span>
              </div>
            )}
          </div>
        </div>

        {/* Database */}
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Server className="w-5 h-5 text-green-500" />
              <h3 className="font-semibold text-white">Base de Datos</h3>
            </div>
            <div className={getStatusColor(healthStatus?.components.database?.status || 'unknown')}>
              {getStatusIcon(healthStatus?.components.database?.status || 'unknown')}
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Estado:</span>
              <span className="font-medium capitalize">
                {healthStatus?.components.database?.status || 'Unknown'}
              </span>
            </div>
          </div>
        </div>

        {/* Rust Sidecar */}
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Cpu className="w-5 h-5 text-orange-500" />
              <h3 className="font-semibold text-white">Rust Sidecar</h3>
            </div>
            <div
              className={getStatusColor(healthStatus?.components.rustSidecar?.status || 'unknown')}
            >
              {getStatusIcon(healthStatus?.components.rustSidecar?.status || 'unknown')}
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Estado:</span>
              <span className="font-medium capitalize">
                {healthStatus?.components.rustSidecar?.status || 'Unknown'}
              </span>
            </div>
          </div>
        </div>

        {/* R2 Storage */}
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-purple-500" />
              <h3 className="font-semibold text-white">R2 Storage</h3>
            </div>
            <div className={getStatusColor(healthStatus?.components.r2?.status || 'unknown')}>
              {getStatusIcon(healthStatus?.components.r2?.status || 'unknown')}
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Estado:</span>
              <span className="font-medium capitalize">
                {healthStatus?.components.r2?.status || 'Unknown'}
              </span>
            </div>
          </div>
        </div>

        {/* Next.js */}
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-indigo-500" />
              <h3 className="font-semibold text-white">Next.js Frontend</h3>
            </div>
            <div className={getStatusColor(healthStatus?.components.nextjs?.status || 'unknown')}>
              {getStatusIcon(healthStatus?.components.nextjs?.status || 'unknown')}
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Estado:</span>
              <span className="font-medium capitalize">
                {healthStatus?.components.nextjs?.status || 'Unknown'}
              </span>
            </div>
          </div>
        </div>

        {/* Security */}
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-red-500" />
              <h3 className="font-semibold text-white">Seguridad</h3>
            </div>
            <div className={securityMetrics ? 'text-green-500' : 'text-slate-400'}>
              {securityMetrics ? (
                <CheckCircle className="w-5 h-5" />
              ) : (
                <Clock className="w-5 h-5" />
              )}
            </div>
          </div>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-400">Nonce Cache Hit Rate:</span>
              <span className="font-medium">
                {securityMetrics?.webhooks?.nonceCache?.hitRate || 'N/A'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Auth Failure Rate:</span>
              <span className="font-medium">
                {securityMetrics?.auth?.authFailureRate != null
                  ? `${securityMetrics.auth.authFailureRate}%`
                  : 'N/D'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* System Metrics */}
      {systemMetrics && (
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <h3 className="text-lg font-semibold text-white mb-4">Métricas del Sistema</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* CPU */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-slate-400">CPU</span>
                <span className="text-sm font-medium">
                  {systemMetrics.cpu.usage != null ? `${systemMetrics.cpu.usage}%` : 'N/D'}
                </span>
              </div>
              {systemMetrics.cpu.usage != null && (
                <div className="w-full bg-white/[0.12] rounded-full h-2">
                  <div
                    className="bg-blue-500/100 h-2 rounded-full transition-all"
                    style={{ width: `${systemMetrics.cpu.usage}%` }}
                  />
                </div>
              )}
              <p className="text-xs text-slate-500 mt-1">{systemMetrics.cpu.cores} cores</p>
            </div>

            {/* Memory */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-slate-400">Memoria</span>
                <span className="text-sm font-medium">{systemMetrics.memory.usage}%</span>
              </div>
              <div className="w-full bg-white/[0.12] rounded-full h-2">
                <div
                  className="bg-green-500 h-2 rounded-full transition-all"
                  style={{ width: `${systemMetrics.memory.usage}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {systemMetrics.memory.used_gb}GB / {systemMetrics.memory.total_gb}GB
              </p>
            </div>

            {/* Disk */}
            {systemMetrics.disk && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-slate-400">Disco</span>
                  <span className="text-sm font-medium">
                    {systemMetrics.disk.usage != null ? `${systemMetrics.disk.usage}%` : 'N/D'}
                  </span>
                </div>
                {systemMetrics.disk.usage != null && (
                  <div className="w-full bg-white/[0.12] rounded-full h-2">
                    <div
                      className="bg-purple-500 h-2 rounded-full transition-all"
                      style={{ width: `${systemMetrics.disk.usage}%` }}
                    />
                  </div>
                )}
                <p className="text-xs text-slate-500 mt-1">
                  {systemMetrics.disk.used_gb}GB / {systemMetrics.disk.total_gb}GB
                </p>
              </div>
            )}

            {/* Network */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-slate-400">Red</span>
                <Network className="w-4 h-4 text-indigo-500" />
              </div>
              {systemMetrics.network ? (
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <TrendingDown className="w-3 h-3 text-green-500" />
                    <span className="text-xs">↓ {systemMetrics.network.in} MB/s</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-3 h-3 text-blue-500" />
                    <span className="text-xs">↑ {systemMetrics.network.out} MB/s</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No medible desde el proceso</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compliance Metrics */}
      {complianceMetrics && (
        <div className="bg-[#151B2E] rounded-xl p-6 border border-white/[0.08]">
          <h3 className="text-lg font-semibold text-white mb-4">Compliance GDPR/LGPD</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* GDPR */}
            <div className="p-4 bg-white/[0.04] rounded-lg">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-semibold text-white">GDPR</h4>
                <div className={getStatusColor(complianceMetrics.gdpr.status)}>
                  {getStatusIcon(complianceMetrics.gdpr.status)}
                </div>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Estado:</span>
                  <span className="font-medium capitalize">
                    {complianceMetrics.gdpr.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Retención Children:</span>
                  <span className="font-medium">
                    {complianceMetrics.gdpr.childrenDataRetention}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Retención Telemetría:</span>
                  <span className="font-medium">{complianceMetrics.gdpr.telemetryRetention}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Consent Records:</span>
                  <span className="font-medium">{complianceMetrics.gdpr.consentRecords}</span>
                </div>
              </div>
            </div>

            {/* LGPD */}
            <div className="p-4 bg-white/[0.04] rounded-lg">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-semibold text-white">LGPD</h4>
                <div className={getStatusColor(complianceMetrics.lgpd.status)}>
                  {getStatusIcon(complianceMetrics.lgpd.status)}
                </div>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Estado:</span>
                  <span className="font-medium capitalize">
                    {complianceMetrics.lgpd.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Última Auditoría:</span>
                  <span className="font-medium">
                    {complianceMetrics.lgpd.lastAudit
                      ? new Date(complianceMetrics.lgpd.lastAudit).toLocaleDateString()
                      : 'N/A'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="flex items-center justify-between text-sm text-slate-500">
        <div className="flex items-center gap-4">
          <span>Auto-refresh: {autoRefresh ? `${refreshInterval}s` : 'OFF'}</span>
          <span>Última actualización: {lastFetchAt ? lastFetchAt.toLocaleString() : 'nunca'}</span>
        </div>
        <button
          disabled
          title="Próximamente"
          className="flex items-center gap-2 hover:text-slate-200"
        >
          <Download className="w-4 h-4" />
          Exportar Reporte
        </button>
      </div>
    </div>
  );
}
