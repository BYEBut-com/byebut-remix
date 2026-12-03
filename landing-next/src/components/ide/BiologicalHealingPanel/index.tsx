'use client';

import React, { useState, useCallback, useEffect } from 'react';
import {
  Activity,
  GitBranch,
  ShieldAlert,
  Cpu,
  Settings,
  RefreshCw,
  Zap,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Play,
  Pause,
  TrendingUp,
  TrendingDown,
  BookOpen,
  BarChart3,
  LineChart as LineChartIcon,
  Lightbulb,
} from 'lucide-react';
import type {
  BiologicalHealingPanelState,
  BiologicalHealingTab,
  MitochondrialHealth,
  OctopusStatus,
  SharkStatus,
  ImmuneStatus,
} from './types';
import {
  useBiologicalWebSocket,
  type BiologicalUpdate,
} from '../../../hooks/useBiologicalWebSocket';
import { AlertToast, type AlertToastData } from './AlertToast';
import { AuditLogTab } from './AuditLogTab';
import { HistoricalMetricsChart } from './HistoricalMetricsChart';
import { TrendingAnalysisPanel } from './TrendingAnalysisPanel';
import { PredictionPanel } from './PredictionPanel';
import { PoliciesPanel } from './PoliciesPanel';

// === Constants ===

const TABS: { id: BiologicalHealingTab; label: string; icon: React.FC<any> }[] = [
  { id: 'mitochondrial', label: 'Mitochondrial', icon: Zap },
  { id: 'octopus', label: 'Octopus Brain', icon: GitBranch },
  { id: 'shark', label: 'Shark Immune', icon: ShieldAlert },
  { id: 'immune', label: 'Immune System', icon: Activity },
  { id: 'history', label: 'History', icon: BarChart3 },
  { id: 'trending', label: 'Trending', icon: LineChartIcon },
  { id: 'predictions', label: 'Predictions', icon: Lightbulb },
  { id: 'policies', label: 'Policies', icon: Settings },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'audit', label: 'Audit Log', icon: BookOpen },
];

const STATUS_COLORS: Record<string, string> = {
  Optimal: 'bg-emerald-900 text-emerald-100',
  Healthy: 'bg-green-900 text-green-100',
  Degraded: 'bg-yellow-900 text-yellow-100',
  Critical: 'bg-red-900 text-red-100',
};

// === Sub-components ===

function TabButton({
  id,
  label,
  icon: Icon,
  isActive,
  onClick,
}: {
  id: BiologicalHealingTab;
  label: string;
  icon: React.FC<any>;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
        isActive ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
      }`}
    >
      <Icon size={16} />
      <span className="text-sm font-medium">{label}</span>
    </button>
  );
}

function HealthCard({
  title,
  value,
  subtext,
  status,
  trend,
}: {
  title: string;
  value: string | number;
  subtext?: string;
  status?: 'good' | 'warning' | 'critical';
  trend?: 'up' | 'down' | 'stable';
}) {
  const statusColor =
    status === 'good'
      ? 'text-emerald-400'
      : status === 'warning'
        ? 'text-yellow-400'
        : 'text-red-400';
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : null;

  return (
    <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
      <div className="text-xs text-slate-500 mb-1">{title}</div>
      <div className="flex items-center justify-between">
        <div className={`text-2xl font-mono ${statusColor || 'text-white'}`}>{value}</div>
        {TrendIcon && (
          <TrendIcon
            size={16}
            className={status === 'good' ? 'text-emerald-500' : 'text-red-500'}
          />
        )}
      </div>
      {subtext && <div className="text-xs text-slate-400 mt-1">{subtext}</div>}
    </div>
  );
}

function StageVisualizer({ stages, bottleneck }: { stages: any[]; bottleneck: string | null }) {
  return (
    <div className="space-y-3">
      {stages.map((stage, idx) => (
        <div
          key={stage.name}
          className={`p-3 rounded-lg border ${
            stage.name === bottleneck
              ? 'bg-orange-900/20 border-orange-700'
              : 'bg-slate-800 border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-xs text-slate-400">
                {idx + 1}
              </div>
              <span className="font-medium text-white text-sm">{stage.name}</span>
            </div>
            <div className="text-sm font-mono text-slate-300">
              {(stage.efficiency * 100).toFixed(1)}%
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-slate-500">Input:</span>
              <span className="ml-1 font-mono text-slate-300">{stage.input_energy.toFixed(1)}</span>
            </div>
            <div>
              <span className="text-slate-500">Output:</span>
              <span className="ml-1 font-mono text-slate-300">
                {stage.output_energy.toFixed(1)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Leakage:</span>
              <span className="ml-1 font-mono text-slate-300">{stage.leakage.toFixed(1)}</span>
            </div>
          </div>

          {stage.error_rate > 0 && (
            <div className="mt-2 text-xs text-red-400">
              Error rate: {(stage.error_rate * 100).toFixed(2)}%
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center p-8">
      <div className="animate-spin rounded-full h-8 w-8 border-2 border-emerald-500 border-t-transparent" />
    </div>
  );
}

function ErrorAlert({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-red-950/30 border border-red-800/60 rounded-lg p-4 flex items-start gap-3">
      <AlertTriangle className="text-red-400 shrink-0 mt-0.5" size={20} />
      <div className="flex-1">
        <p className="text-red-200 text-sm font-medium">{message}</p>
        {onRetry && (
          <button
            onClick={onRetry}
            className="mt-2 px-3 py-1.5 bg-red-700/80 hover:bg-red-600 text-white rounded text-xs font-medium transition"
          >
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}

// === Tab Components ===

function MitochondrialTab({
  loading,
  health,
  error,
  autoApoptosisEnabled,
  onRefresh,
  onExecuteApoptosis,
  onToggleAutoApoptosis,
}: {
  loading: boolean;
  health: MitochondrialHealth | null;
  error: string | null;
  autoApoptosisEnabled: boolean;
  onRefresh: () => void;
  onExecuteApoptosis: (component: string) => void;
  onToggleAutoApoptosis: () => void;
}) {
  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={error} onRetry={onRefresh} />;
  if (!health)
    return (
      <div className="text-center py-12">
        <Zap className="mx-auto text-slate-600 mb-4" size={48} />
        <p className="text-slate-400 mb-4">No health data available</p>
        <button
          onClick={onRefresh}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition"
        >
          Load Health Data
        </button>
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Overall Status */}
      <div className={`p-4 rounded-lg border ${STATUS_COLORS[health.health_metrics.status]}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {health.health_metrics.status === 'Optimal' && (
              <CheckCircle className="text-white" size={24} />
            )}
            {health.health_metrics.status === 'Critical' && (
              <XCircle className="text-white" size={24} />
            )}
            <div>
              <h3 className="font-semibold text-white text-lg">
                System Status: {health.health_metrics.status}
              </h3>
              <div className="text-sm text-white/80">
                Last measured: {new Date(health.health_metrics.measured_at).toLocaleString()}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-white/80">
              <input
                type="checkbox"
                checked={autoApoptosisEnabled}
                onChange={onToggleAutoApoptosis}
                className="rounded bg-white/20 border-white/30 text-emerald-500 focus:ring-emerald-500"
              />
              Auto-Apoptosis
            </label>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <HealthCard
          title="Energy Efficiency"
          value={`${(health.health_metrics.energy_efficiency * 100).toFixed(1)}%`}
          status={
            health.health_metrics.energy_efficiency > 0.9
              ? 'good'
              : health.health_metrics.energy_efficiency > 0.7
                ? 'warning'
                : 'critical'
          }
          trend={health.health_metrics.energy_efficiency > 0.9 ? 'stable' : 'down'}
        />
        <HealthCard
          title="Error Neutralization"
          value={`${(health.health_metrics.error_neutralization_rate * 100).toFixed(2)}%`}
          status={health.health_metrics.error_neutralization_rate > 0.99 ? 'good' : 'warning'}
        />
        <HealthCard
          title="Homeostasis"
          value={`${(health.health_metrics.homeostasis_score * 100).toFixed(1)}%`}
          status={health.health_metrics.homeostasis_score > 0.95 ? 'good' : 'warning'}
        />
        <HealthCard
          title="Debt Apoptosis"
          value={`${(health.health_metrics.debt_apoptosis_rate * 100).toFixed(1)}%`}
          status={health.health_metrics.debt_apoptosis_rate > 0.8 ? 'good' : 'warning'}
        />
      </div>

      {/* Energy Gradient */}
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
        <h4 className="font-medium text-white mb-3">Energy Gradient (ATP Production)</h4>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <div className="text-xs text-slate-500 mb-1">Potential</div>
            <div className="text-lg font-mono text-emerald-400">
              {health.energy_gradient.potential.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 mb-1">Leakage</div>
            <div className="text-lg font-mono text-orange-400">
              {health.energy_gradient.leakage.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 mb-1">Efficiency</div>
            <div className="text-lg font-mono text-white">
              {(health.energy_gradient.efficiency * 100).toFixed(1)}%
            </div>
          </div>
        </div>
      </div>

      {/* Stage Pipeline */}
      <div>
        <h4 className="font-medium text-white mb-3">5-Stage Pipeline</h4>
        <StageVisualizer stages={health.stages} bottleneck={health.bottleneck} />
      </div>

      {/* Degradation Prediction */}
      {health.degradation_prediction && (
        <div className="bg-yellow-900/20 border border-yellow-700 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="text-yellow-500" size={18} />
            <h4 className="font-medium text-white">Degradation Prediction</h4>
          </div>
          <p className="text-sm text-slate-300">{health.degradation_prediction}</p>
        </div>
      )}

      {/* Apoptosis Queue */}
      {health.apoptosis_queue.length > 0 && (
        <div>
          <h4 className="font-medium text-white mb-3">
            Apoptosis Queue ({health.apoptosis_queue.length})
          </h4>
          <div className="space-y-2">
            {health.apoptosis_queue.map((decision, idx) => (
              <div key={idx} className="bg-red-900/20 border border-red-700 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <div className="text-xs font-mono text-red-400 bg-red-900/50 px-2 py-1 rounded">
                    P{decision.priority}
                  </div>
                  <div className="flex-1">
                    <div className="font-medium text-white text-sm">{decision.component}</div>
                    <div className="text-xs text-slate-400 mt-1">{decision.reason}</div>
                    <div className="flex gap-4 mt-2 text-xs text-slate-500">
                      <span>Efficiency: {(decision.current_efficiency * 100).toFixed(1)}%</span>
                      <span>Threshold: {(decision.threshold * 100).toFixed(1)}%</span>
                      <span>Restart: {decision.should_restart ? 'Yes' : 'No'}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onExecuteApoptosis(decision.component)}
                      className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded text-xs transition"
                    >
                      Execute
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function OctopusTab({
  loading,
  status,
  error,
  onRefresh,
}: {
  loading: boolean;
  status: OctopusStatus | null;
  error: string | null;
  onRefresh: () => void;
}) {
  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={error} onRetry={onRefresh} />;
  if (!status)
    return (
      <div className="text-center py-12">
        <GitBranch className="mx-auto text-slate-600 mb-4" size={48} />
        <p className="text-slate-400 mb-4">No octopus data available</p>
        <button
          onClick={onRefresh}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition"
        >
          Load Octopus Status
        </button>
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <div className="text-xs text-slate-500 mb-1">Tasks Processed</div>
          <div className="text-2xl font-mono text-white">{status.stats.total_tasks_processed}</div>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <div className="text-xs text-slate-500 mb-1">Avg Success Rate</div>
          <div className="text-2xl font-mono text-emerald-400">
            {(status.stats.avg_success_rate * 100).toFixed(1)}%
          </div>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <div className="text-xs text-slate-500 mb-1">Total Time</div>
          <div className="text-2xl font-mono text-white">
            {(status.stats.total_execution_time_ms / 1000).toFixed(1)}s
          </div>
        </div>
      </div>

      {/* Tentacle Details */}
      <div>
        <h4 className="font-medium text-white mb-3">Tentacle Details</h4>
        <div className="space-y-2">
          {status.tentacles.map((tentacle, idx) => (
            <div key={idx} className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="font-medium text-white">{tentacle.category}</div>
                <div className="text-sm font-mono text-emerald-400">
                  {(tentacle.success_rate * 100).toFixed(1)}%
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">Active:</span>
                  <span className="ml-1 text-slate-300">{tentacle.active_tasks}</span>
                </div>
                <div>
                  <span className="text-slate-500">Queue:</span>
                  <span className="ml-1 text-slate-300">{tentacle.queue_size}</span>
                </div>
                <div>
                  <span className="text-slate-500">Avg Time:</span>
                  <span className="ml-1 text-slate-300">
                    {tentacle.avg_response_time_ms.toFixed(0)}ms
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SharkTab({
  loading,
  status,
  error,
  onRefresh,
  onScan,
}: {
  loading: boolean;
  status: SharkStatus | null;
  error: string | null;
  onRefresh: () => void;
  onScan: () => void;
}) {
  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={error} onRetry={onRefresh} />;
  if (!status)
    return (
      <div className="text-center py-12">
        <ShieldAlert className="mx-auto text-slate-600 mb-4" size={48} />
        <p className="text-slate-400 mb-4">No shark data available</p>
        <button
          onClick={onRefresh}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition"
        >
          Load Shark Status
        </button>
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Antibody Count */}
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-medium text-white">Universal Antibodies</h4>
            <div className="text-xs text-slate-500 mt-1">Debt detection patterns</div>
          </div>
          <div className="text-3xl font-mono text-emerald-400">{status.antibody_count}</div>
        </div>
      </div>

      {/* Scan Button */}
      <button
        onClick={onScan}
        className="w-full px-4 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-lg transition flex items-center justify-center gap-2"
      >
        <ShieldAlert size={18} />
        Execute Shark Scan
      </button>

      {/* Custom Antibodies */}
      {status.custom_antibodies.length > 0 && (
        <div>
          <h4 className="font-medium text-white mb-3">Custom Antibodies</h4>
          <div className="space-y-2 max-h-48 overflow-auto">
            {status.custom_antibodies.map((antibody, idx) => (
              <div key={idx} className="bg-slate-800 border border-slate-700 rounded-lg p-3">
                <div className="font-medium text-white text-sm">{antibody.name}</div>
                <div className="text-xs text-slate-400 mt-1">{antibody.description}</div>
                <div className="flex gap-2 mt-2 text-xs text-slate-500">
                  <span>Severity: {antibody.severity}</span>
                  <span>Energy: {antibody.energy_cost}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ImmuneTab({
  loading,
  status,
  error,
  onRefresh,
}: {
  loading: boolean;
  status: ImmuneStatus | null;
  error: string | null;
  onRefresh: () => void;
}) {
  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={error} onRetry={onRefresh} />;
  if (!status)
    return (
      <div className="text-center py-12">
        <Activity className="mx-auto text-slate-600 mb-4" size={48} />
        <p className="text-slate-400 mb-4">No immune data available</p>
        <button
          onClick={onRefresh}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition"
        >
          Load Immune Status
        </button>
      </div>
    );

  return (
    <div className="space-y-6">
      {/* Overall Status */}
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="font-medium text-white">Immune System Status</h4>
            <div className="text-xs text-slate-500 mt-1">Multi-layer cybersecurity defense</div>
          </div>
          <div
            className={`px-3 py-1 rounded text-sm font-medium ${
              status.overall_status === 'Active'
                ? 'bg-emerald-900 text-emerald-100'
                : 'bg-red-900 text-red-100'
            }`}
          >
            {status.overall_status}
          </div>
        </div>
      </div>

      {/* Defense Layers */}
      <div>
        <h4 className="font-medium text-white mb-3">Defense Layers</h4>
        <div className="space-y-2">
          {status.defense_layers.map((layer, idx) => (
            <div key={idx} className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="font-medium text-white">{layer.layer_name}</div>
                <div className="flex items-center gap-2">
                  {layer.active ? (
                    <CheckCircle className="text-emerald-500" size={16} />
                  ) : (
                    <XCircle className="text-red-500" size={16} />
                  )}
                  <span className="text-xs text-slate-500">
                    {new Date(layer.last_activity).toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">Detected:</span>
                  <span className="ml-1 text-slate-300">{layer.threats_detected}</span>
                </div>
                <div>
                  <span className="text-slate-500">Neutralized:</span>
                  <span className="ml-1 text-emerald-400">{layer.threats_neutralized}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SettingsTab({
  efficiencyThreshold,
  errorRateThreshold,
  homeostasisTarget,
  onEfficiencyThresholdChange,
  onErrorRateThresholdChange,
  onHomeostasisTargetChange,
}: {
  efficiencyThreshold: number;
  errorRateThreshold: number;
  homeostasisTarget: number;
  onEfficiencyThresholdChange: (val: number) => void;
  onErrorRateThresholdChange: (val: number) => void;
  onHomeostasisTargetChange: (val: number) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6">
        <h4 className="font-medium text-white mb-4">Mitochondrial Thresholds</h4>

        <div className="space-y-4">
          <div>
            <label
              className="block text-sm text-slate-400 mb-2"
              htmlFor="fld-minimum-efficiency-threshold"
            >
              Minimum Efficiency Threshold
            </label>
            <div className="flex items-center gap-4">
              <input
                id="fld-minimum-efficiency-threshold"
                type="range"
                min={0.5}
                max={1.0}
                step={0.01}
                value={efficiencyThreshold}
                onChange={(e) => onEfficiencyThresholdChange(parseFloat(e.target.value))}
                className="flex-1"
              />
              <div className="w-20 text-right font-mono text-white">
                {(efficiencyThreshold * 100).toFixed(0)}%
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Components below this efficiency trigger apoptosis
            </p>
          </div>

          <div>
            <label
              className="block text-sm text-slate-400 mb-2"
              htmlFor="fld-maximum-error-rate-threshold"
            >
              Maximum Error Rate Threshold
            </label>
            <div className="flex items-center gap-4">
              <input
                id="fld-maximum-error-rate-threshold"
                type="range"
                min={0.0}
                max={0.01}
                step={0.0001}
                value={errorRateThreshold}
                onChange={(e) => onErrorRateThresholdChange(parseFloat(e.target.value))}
                className="flex-1"
              />
              <div className="w-20 text-right font-mono text-white">
                {(errorRateThreshold * 100).toFixed(2)}%
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Components above this error rate trigger apoptosis
            </p>
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-2" htmlFor="fld-homeostasis-target">
              Homeostasis Target
            </label>
            <div className="flex items-center gap-4">
              <input
                id="fld-homeostasis-target"
                type="range"
                min={0.8}
                max={1.0}
                step={0.01}
                value={homeostasisTarget}
                onChange={(e) => onHomeostasisTargetChange(parseFloat(e.target.value))}
                className="flex-1"
              />
              <div className="w-20 text-right font-mono text-white">
                {(homeostasisTarget * 100).toFixed(0)}%
              </div>
            </div>
            <p className="text-xs text-slate-500 mt-1">Desired system stability score</p>
          </div>
        </div>
      </div>

      <div className="bg-orange-900/20 border border-orange-700 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="text-orange-500 shrink-0 mt-0.5" size={20} />
          <div>
            <h4 className="font-medium text-white mb-1">Warning</h4>
            <p className="text-sm text-slate-300">
              Changing thresholds may affect system stability. Lower thresholds increase sensitivity
              to degradation, while higher thresholds may miss early warning signs.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// === Main Component ===

export function BiologicalHealingPanel() {
  const [state, setState] = useState<BiologicalHealingPanelState>({
    activeTab: 'mitochondrial',
    mitoLoading: false,
    mitoHealth: null,
    mitoError: null,
    autoHealingEnabled: true,
    autoApoptosisEnabled: true,
    octopusLoading: false,
    octopusStatus: null,
    octopusError: null,
    sharkLoading: false,
    sharkStatus: null,
    sharkError: null,
    immuneLoading: false,
    immuneStatus: null,
    immuneError: null,
    efficiencyThreshold: 0.9,
    errorRateThreshold: 0.001,
    homeostasisTarget: 0.95,
  });

  const [alerts, setAlerts] = useState<AlertToastData[]>([]);
  const [deviceId, setDeviceId] = useState('default-device-id');

  // WebSocket integration
  useBiologicalWebSocket({
    onUpdate: (update: BiologicalUpdate) => {
      // Handle real-time updates from WebSocket
      if (update.type === 'mitochondrial_update') {
        setState((prev) => ({
          ...prev,
          mitoHealth: update.data as unknown as MitochondrialHealth,
        }));
      }
    },
    onAlert: (alert) => {
      const newAlert: AlertToastData = {
        id: `${Date.now()}-${crypto.randomUUID()}`,
        severity: alert.severity.toUpperCase() as 'CRITICAL' | 'WARNING' | 'INFO',
        message: alert.message,
        timestamp: new Date().toISOString(),
      };
      setAlerts((prev) => [...prev, newAlert]);
      // Auto-dismiss non-critical alerts after 5 seconds
      if (newAlert.severity !== 'CRITICAL') {
        setTimeout(() => dismissAlert(newAlert.id), 5000);
      }
    },
  });

  const dismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);
  useEffect(() => {
    handleFetchMitoHealth();
    handleFetchOctopusStatus();
    handleFetchSharkStatus();
    handleFetchImmuneStatus();

    const interval = setInterval(() => {
      handleFetchMitoHealth();
      handleFetchOctopusStatus();
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  // === Mitochondrial Handlers ===

  const handleFetchMitoHealth = useCallback(async () => {
    setState((prev) => ({ ...prev, mitoLoading: true, mitoError: null }));

    try {
      const response = await fetch('/api/v1/biological/mitochondrial/health', {
        method: 'GET',
      });

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        mitoHealth: data,
        mitoLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        mitoError: 'Mitochondrial health fetch failed',
        mitoLoading: false,
      }));
    }
  }, []);

  const handleExecuteApoptosis = useCallback(
    async (component: string) => {
      try {
        const response = await fetch('/api/v1/biological/mitochondrial/apoptosis', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            component,
            reason: 'Manual execution',
            should_restart: true,
          }),
        });

        const data = await response.json();

        if (data.success) {
          handleFetchMitoHealth();
        }
      } catch (error) {
        console.error('Apoptosis execution failed:', error);
      }
    },
    [handleFetchMitoHealth]
  );

  // === Octopus Handlers ===

  const handleFetchOctopusStatus = useCallback(async () => {
    setState((prev) => ({ ...prev, octopusLoading: true, octopusError: null }));

    try {
      const response = await fetch('/api/v1/biological/octopus/status', {
        method: 'GET',
      });

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        octopusStatus: data,
        octopusLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        octopusError: 'Octopus status fetch failed',
        octopusLoading: false,
      }));
    }
  }, []);

  // === Shark Handlers ===

  const handleFetchSharkStatus = useCallback(async () => {
    setState((prev) => ({ ...prev, sharkLoading: true, sharkError: null }));

    try {
      const response = await fetch('/api/v1/biological/shark/status', {
        method: 'GET',
      });

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        sharkStatus: data,
        sharkLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        sharkError: 'Shark status fetch failed',
        sharkLoading: false,
      }));
    }
  }, []);

  const handleSharkScan = useCallback(async () => {
    setState((prev) => ({ ...prev, sharkLoading: true, sharkError: null }));

    try {
      const response = await fetch('/api/v1/biological/shark/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_path: '.',
          file_extensions: ['ts', 'tsx', 'js', 'jsx', 'rs', 'py'],
        }),
      });

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        sharkStatus: {
          ...prev.sharkStatus!,
          last_scan_results: data.scan_report,
        },
        sharkLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        sharkError: 'Shark scan failed',
        sharkLoading: false,
      }));
    }
  }, []);

  // === Immune Handlers ===

  const handleFetchImmuneStatus = useCallback(async () => {
    setState((prev) => ({ ...prev, immuneLoading: true, immuneError: null }));

    try {
      const response = await fetch('/api/v1/biological/immune/status', {
        method: 'GET',
      });

      const data = await response.json();
      setState((prev) => ({
        ...prev,
        immuneStatus: data,
        immuneLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        immuneError: 'Immune status fetch failed',
        immuneLoading: false,
      }));
    }
  }, []);

  // === Render ===

  return (
    <div className="h-full flex flex-col bg-[#0B0F19]">
      {/* Header */}
      <div className="border-b border-white/[0.08] p-4">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Biological Self-Healing</h2>
            <p className="text-sm text-slate-400">
              Autonomous system recovery with mitochondrial, octopus, and shark systems
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                setState((prev) => ({ ...prev, autoHealingEnabled: !prev.autoHealingEnabled }))
              }
              className={`px-3 py-1.5 rounded-lg text-sm transition ${
                state.autoHealingEnabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-700 text-slate-400'
              }`}
            >
              {state.autoHealingEnabled ? <Pause size={14} /> : <Play size={14} />}
              Auto-Healing
            </button>
            <button
              onClick={() => {
                handleFetchMitoHealth();
                handleFetchOctopusStatus();
                handleFetchSharkStatus();
                handleFetchImmuneStatus();
              }}
              className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition flex items-center gap-2"
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2">
          {TABS.map((tab) => (
            <TabButton
              key={tab.id}
              id={tab.id}
              label={tab.label}
              icon={tab.icon}
              isActive={state.activeTab === tab.id}
              onClick={() => setState((prev) => ({ ...prev, activeTab: tab.id }))}
            />
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        {state.activeTab === 'mitochondrial' && (
          <MitochondrialTab
            loading={state.mitoLoading}
            health={state.mitoHealth}
            error={state.mitoError}
            autoApoptosisEnabled={state.autoApoptosisEnabled}
            onRefresh={handleFetchMitoHealth}
            onExecuteApoptosis={handleExecuteApoptosis}
            onToggleAutoApoptosis={() =>
              setState((prev) => ({ ...prev, autoApoptosisEnabled: !prev.autoApoptosisEnabled }))
            }
          />
        )}

        {state.activeTab === 'octopus' && (
          <OctopusTab
            loading={state.octopusLoading}
            status={state.octopusStatus}
            error={state.octopusError}
            onRefresh={handleFetchOctopusStatus}
          />
        )}

        {state.activeTab === 'shark' && (
          <SharkTab
            loading={state.sharkLoading}
            status={state.sharkStatus}
            error={state.sharkError}
            onRefresh={handleFetchSharkStatus}
            onScan={handleSharkScan}
          />
        )}

        {state.activeTab === 'immune' && (
          <ImmuneTab
            loading={state.immuneLoading}
            status={state.immuneStatus}
            error={state.immuneError}
            onRefresh={handleFetchImmuneStatus}
          />
        )}

        {state.activeTab === 'history' && <HistoricalMetricsChart deviceId={deviceId} />}

        {state.activeTab === 'trending' && <TrendingAnalysisPanel deviceId={deviceId} />}

        {state.activeTab === 'predictions' && (
          <PredictionPanel
            deviceId={deviceId}
            enabled={process.env.NEXT_PUBLIC_ENABLE_PREDICTIONS === 'true'}
          />
        )}

        {state.activeTab === 'policies' && (
          <PoliciesPanel
            deviceId={deviceId}
            enabled={process.env.NEXT_PUBLIC_ENABLE_AUTO_RECOVERY === 'true'}
          />
        )}

        {state.activeTab === 'settings' && (
          <SettingsTab
            efficiencyThreshold={state.efficiencyThreshold}
            errorRateThreshold={state.errorRateThreshold}
            homeostasisTarget={state.homeostasisTarget}
            onEfficiencyThresholdChange={(val) =>
              setState((prev) => ({ ...prev, efficiencyThreshold: val }))
            }
            onErrorRateThresholdChange={(val) =>
              setState((prev) => ({ ...prev, errorRateThreshold: val }))
            }
            onHomeostasisTargetChange={(val) =>
              setState((prev) => ({ ...prev, homeostasisTarget: val }))
            }
          />
        )}

        {state.activeTab === 'audit' && <AuditLogTab className="h-full" />}
      </div>

      {/* Alert Toasts */}
      <AlertToast alerts={alerts} onDismiss={dismissAlert} />
    </div>
  );
}

export default BiologicalHealingPanel;
