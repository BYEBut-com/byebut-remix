'use client';

import React, { useState, useEffect } from 'react';
import {
  Shield,
  Lock,
  FileText,
  BarChart3,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  Settings,
  Zap,
} from 'lucide-react';
import { SecurityCompliancePanel } from './SecurityCompliancePanel';
import { ComplianceConfigWizard } from './ComplianceConfigWizard';
import { DownloadSecurityReport } from './DownloadSecurityReport';
import { HeatmapVisualizer } from './HeatmapVisualizer';
import { analyzeUsageEvents, AppUsageEvent } from '@/lib/heatmap-wasm';

/**
 * SecurityDashboard Component
 *
 * Complete integration of all security & compliance modules:
 * - Compliance status panel
 * - Encrypted audit logs display
 * - Heatmap analysis (Wasm)
 * - Configuration wizard
 * - Security reports
 *
 * Tabs:
 * 1. Overview
 * 2. Compliance Config
 * 3. Audit Logs
 * 4. Heatmap Analysis
 * 5. Security Reports
 */

interface DashboardStats {
  total_audit_logs: number;
  encryption_enabled: boolean;
  compliance_level: string;
  last_audit_date: string;
  violations_this_month: number;
  conformance_score: number;
  heatmap_risk_score: number;
  apps_analyzed: number;
}

interface HeatmapAnalysisResult {
  risk_score: number;
  total_events: number;
  peak_hour: number;
  peak_day: number;
  high_risk_apps: string[];
  patterns_detected: number;
}

type TabType = 'overview' | 'config' | 'audit' | 'heatmap' | 'reports';

export const SecurityDashboard: React.FC<{ organizationId: string }> = ({ organizationId }) => {
  const [activeTab, setActiveTab] = useState<TabType>('overview');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [heatmapAnalysis, setHeatmapAnalysis] = useState<HeatmapAnalysisResult | null>(null);
  const [heatmapLoading, setHeatmapLoading] = useState(false);
  const [heatmapMessage, setHeatmapMessage] = useState<string | null>(null);

  useEffect(() => {
    loadDashboardStats();
  }, [organizationId]);

  const loadDashboardStats = async () => {
    try {
      const response = await fetch(`/api/v1/compliance/levels?org=${organizationId}`);
      const data = await response.json();
      setStats(data);
    } catch (error) {
      console.error('Failed to load dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRunHeatmapAnalysis = async () => {
    setHeatmapLoading(true);
    setHeatmapMessage(null);
    setHeatmapAnalysis(null);
    try {
      // Eventos reales: sesiones de screen-time reportadas por los dispositivos
      // hijos (GET /api/child-devices/list + /api/child-devices/:id/screen-time).
      const events = await fetchRealUsageEvents();

      if (events.length === 0) {
        setHeatmapMessage(
          'No hay eventos de uso reales para analizar. Los dispositivos deben reportar sesiones de screen-time primero.'
        );
        return;
      }

      // Run Wasm analysis
      const result = await analyzeUsageEvents(events);

      setHeatmapAnalysis({
        risk_score: result.riskScore,
        total_events: result.summary.total_events,
        peak_hour: result.summary.peak_hour,
        peak_day: result.summary.peak_day,
        high_risk_apps: result.patterns
          .filter((p: any) => p.addiction_risk_score > 0.6)
          .map((p: any) => p.app_name),
        patterns_detected: result.patterns.length,
      });
    } catch (error) {
      console.error('Failed to run heatmap analysis:', error);
      setHeatmapMessage(
        error instanceof Error
          ? error.message
          : 'No se pudieron obtener eventos de uso reales para el análisis.'
      );
    } finally {
      setHeatmapLoading(false);
    }
  };

  // Trae sesiones de screen-time reales de los últimos 7 días por dispositivo.
  // Shape de la API: GET /api/child-devices/:id/screen-time?date=YYYY-MM-DD
  // → { sessions: [{ app_name, duration_minutes, start_time, ... }] }
  const fetchRealUsageEvents = async (): Promise<AppUsageEvent[]> => {
    const listRes = await fetch('/api/child-devices/list', { credentials: 'include' });
    if (!listRes.ok) {
      throw new Error(`No se pudieron cargar los dispositivos (HTTP ${listRes.status}).`);
    }
    const listData = await listRes.json();
    const devices: Array<{ id?: string }> = Array.isArray(listData?.devices)
      ? listData.devices
      : [];

    const events: AppUsageEvent[] = [];
    const now = Date.now();

    // Limitar a los 5 dispositivos más recientes para acotar las consultas
    for (const device of devices.slice(0, 5)) {
      if (!device.id) continue;
      for (let d = 6; d >= 0; d--) {
        const date = new Date(now - d * 86400000).toISOString().split('T')[0];
        const res = await fetch(`/api/child-devices/${device.id}/screen-time?date=${date}`, {
          credentials: 'include',
        });
        if (!res.ok) continue;
        const data = await res.json();
        const sessions: any[] = Array.isArray(data?.sessions) ? data.sessions : [];
        for (const s of sessions) {
          if (!s?.app_name || !s?.start_time) continue;
          const start = new Date(s.start_time);
          if (Number.isNaN(start.getTime())) continue;
          events.push({
            app_name: String(s.app_name),
            duration_ms: Math.max(0, Number(s.duration_minutes) || 0) * 60_000,
            timestamp: Math.floor(start.getTime() / 1000),
            hour: start.getHours(),
            day_of_week: start.getDay(),
          });
        }
      }
    }

    return events;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent mb-4" />
          <p className="text-gray-600">Loading security dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      {/* Header */}
      <div className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Shield className="h-8 w-8 text-blue-600" />
              <h1 className="text-2xl font-bold text-gray-900">Security & Compliance</h1>
            </div>
            <button
              onClick={loadDashboardStats}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
            >
              <Zap className="h-4 w-4" />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Quick Stats */}
        {stats && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4 mb-8">
            <div className="rounded-lg bg-white p-6 border border-gray-200 shadow-sm">
              <p className="text-sm font-medium text-gray-600">Compliance</p>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">{stats.conformance_score}%</p>
                  <p className="mt-1 text-xs text-gray-500 uppercase">{stats.compliance_level}</p>
                </div>
                <CheckCircle2 className="h-8 w-8 text-green-600" />
              </div>
            </div>

            <div className="rounded-lg bg-white p-6 border border-gray-200 shadow-sm">
              <p className="text-sm font-medium text-gray-600">Audit Logs</p>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">
                    {(stats.total_audit_logs / 1000).toFixed(1)}k
                  </p>
                  <p className="mt-1 text-xs text-gray-500">Encrypted</p>
                </div>
                <Lock className="h-8 w-8 text-blue-600" />
              </div>
            </div>

            <div className="rounded-lg bg-white p-6 border border-gray-200 shadow-sm">
              <p className="text-sm font-medium text-gray-600">Risk Score</p>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">
                    {(stats.heatmap_risk_score * 100).toFixed(0)}%
                  </p>
                  <p className="mt-1 text-xs text-gray-500">Heatmap</p>
                </div>
                <TrendingUp
                  className={`h-8 w-8 ${
                    stats.heatmap_risk_score > 0.7 ? 'text-red-600' : 'text-yellow-600'
                  }`}
                />
              </div>
            </div>

            <div className="rounded-lg bg-white p-6 border border-gray-200 shadow-sm">
              <p className="text-sm font-medium text-gray-600">Violations</p>
              <div className="mt-2 flex items-end justify-between">
                <div>
                  <p className="text-3xl font-bold text-gray-900">{stats.violations_this_month}</p>
                  <p className="mt-1 text-xs text-gray-500">This month</p>
                </div>
                <AlertCircle
                  className={`h-8 w-8 ${
                    stats.violations_this_month > 0 ? 'text-red-600' : 'text-green-600'
                  }`}
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="mb-8 border-b border-gray-200 bg-white rounded-t-lg">
          <div className="flex gap-1 p-2">
            {[
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'config', label: 'Configuration', icon: Settings },
              { id: 'audit', label: 'Audit Logs', icon: FileText },
              { id: 'heatmap', label: 'Heatmap', icon: TrendingUp },
              { id: 'reports', label: 'Reports', icon: Shield },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setActiveTab(id as TabType)}
                className={`inline-flex items-center gap-2 px-4 py-3 font-medium text-sm rounded-t-lg transition ${
                  activeTab === id
                    ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-600'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Tab Content */}
        <div className="rounded-b-lg bg-white border border-gray-200 border-t-0 p-6">
          {/* Overview Tab */}
          {activeTab === 'overview' && <SecurityCompliancePanel organizationId={organizationId} />}

          {/* Configuration Tab */}
          {activeTab === 'config' && (
            <div className="space-y-6">
              <ComplianceConfigWizard organizationId={organizationId} />
            </div>
          )}

          {/* Audit Logs Tab */}
          {activeTab === 'audit' && <SecurityCompliancePanel organizationId={organizationId} />}

          {/* Heatmap Tab */}
          {activeTab === 'heatmap' && (
            <div className="space-y-6">
              <div className="rounded-lg border border-gray-200 bg-gradient-to-br from-blue-50 to-indigo-50 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">
                      Predictive Heatmap Analysis
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">
                      High-performance Rust WebAssembly analysis for addiction detection patterns
                    </p>
                  </div>
                  <button
                    onClick={handleRunHeatmapAnalysis}
                    disabled={heatmapLoading}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {heatmapLoading ? (
                      <>
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4" />
                        Run Analysis
                      </>
                    )}
                  </button>
                </div>
              </div>

              {heatmapMessage && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  {heatmapMessage}
                </div>
              )}

              {heatmapAnalysis && <HeatmapVisualizer analysis={heatmapAnalysis} />}
            </div>
          )}

          {/* Reports Tab */}
          {activeTab === 'reports' && <DownloadSecurityReport organizationId={organizationId} />}
        </div>
      </div>
    </div>
  );
};

export default SecurityDashboard;
