'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Loader2,
  Trash2,
  Zap,
  ChevronDown,
  Plus,
  Copy,
  CheckCircle,
} from 'lucide-react';

export interface RecoveryPolicy {
  id: string;
  name: string;
  trigger_conditions: {
    rules: Array<{
      metric: string;
      operator: string;
      threshold: number;
      duration_minutes?: number;
    }>;
    logic: 'AND' | 'OR';
  };
  actions: string[];
  enabled: boolean;
  priority: number;
  created_at: string;
  updated_at: string;
}

export interface PolicySimulationLog {
  policy_name: string;
  timestamp: string;
  result: 'would_execute' | 'no_match' | 'dry_run_success';
  actions_would_execute?: string[];
}

interface PoliciesPanelProps {
  deviceId: string;
  enabled: boolean;
}

const AVAILABLE_METRICS = [
  'atp_production',
  'membrane_integrity',
  'oxidative_stress',
  'apoptosis_risk',
];

const AVAILABLE_ACTIONS = [
  'restart_mitochondrial_process',
  'flush_oxidative_cache',
  'reduce_energy_allocation',
  'trigger_apoptosis_review',
  'notify_admin',
];

const OPERATORS = ['<', '>', '<=', '>=', '==', '!='];

type TriggerCondition = {
  metric: string;
  operator: string;
  threshold: number;
  duration_minutes?: number;
};

interface FormState {
  name: string;
  triggerRules: TriggerCondition[];
  triggerLogic: 'AND' | 'OR';
  selectedActions: Set<string>;
  dryRunEnabled: boolean;
}

function FormValidationError({ message }: { message: string }) {
  return (
    <div className="text-xs text-red-400 mt-1">
      {message}
    </div>
  );
}

function ComingSoonCard() {
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 text-center">
      <div className="inline-block mb-3 px-3 py-1 bg-purple-900 text-purple-200 text-xs font-medium rounded">
        EXPERIMENTAL
      </div>
      <h3 className="font-medium text-white mb-2">Auto-Recovery Policies</h3>
      <p className="text-slate-400 text-sm">
        Define automated recovery policies to self-heal system degradation. Available soon.
      </p>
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

function ErrorAlert({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="bg-red-950/30 border border-red-800/60 rounded-lg p-4 flex items-start gap-3">
      <AlertTriangle className="text-red-400 shrink-0 mt-0.5" size={20} />
      <div className="flex-1">
        <p className="text-red-200 text-sm font-medium">{message}</p>
        <button
          onClick={onRetry}
          className="mt-2 px-3 py-1.5 bg-red-700/80 hover:bg-red-600 text-white rounded text-xs font-medium transition"
        >
          Reintentar
        </button>
      </div>
    </div>
  );
}

// Toast implementation (simple)
const Toast = ({
  message,
  type = 'info',
  onClose,
}: {
  message: string;
  type?: 'info' | 'success' | 'error' | 'warning';
  onClose: () => void;
}) => {
  const bgColor = {
    success: 'bg-emerald-900 border-emerald-700',
    error: 'bg-red-900 border-red-700',
    warning: 'bg-yellow-900 border-yellow-700',
    info: 'bg-blue-900 border-blue-700',
  }[type];

  const textColor = {
    success: 'text-emerald-100',
    error: 'text-red-100',
    warning: 'text-yellow-100',
    info: 'text-blue-100',
  }[type];

  return (
    <div className={`${bgColor} border rounded-lg p-3 text-sm ${textColor} animate-in fade-in slide-in-from-bottom-4`}>
      <div className="flex items-center justify-between gap-2">
        <span>{message}</span>
        <button
          onClick={onClose}
          className="text-white/70 hover:text-white transition"
        >
          ×
        </button>
      </div>
    </div>
  );
};

// === SECTION 1: Policy List ===
function PolicyListSection({
  policies,
  loading,
  error,
  onRefresh,
  onSimulate,
  onDelete,
}: {
  policies: RecoveryPolicy[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSimulate: (policyId: string) => void;
  onDelete: (policyId: string) => void;
}) {
  if (loading) {
    return <LoadingSpinner />;
  }

  if (error) {
    return <ErrorAlert message={error} onRetry={onRefresh} />;
  }

  if (policies.length === 0) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 text-center">
        <p className="text-slate-400 text-sm mb-4">No policies configured</p>
        <p className="text-slate-500 text-xs">
          Create your first policy to enable automatic recovery actions
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-slate-700">
            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400">Name</th>
            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400">Trigger</th>
            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400">Actions</th>
            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400">Status</th>
            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-400">Last Run</th>
            <th className="text-right px-4 py-3 text-xs font-semibold text-slate-400">Actions</th>
          </tr>
        </thead>
        <tbody>
          {policies.map((policy) => (
            <tr key={policy.id} className="border-b border-slate-700 hover:bg-slate-800/50">
              <td className="px-4 py-3 text-sm text-white font-medium">{policy.name}</td>
              <td className="px-4 py-3 text-xs text-slate-300">
                <div className="max-w-xs truncate">
                  {policy.trigger_conditions.rules.map((rule, idx) => (
                    <div key={idx} className="text-slate-400">
                      {rule.metric} {rule.operator} {rule.threshold}
                    </div>
                  ))}
                </div>
              </td>
              <td className="px-4 py-3 text-xs text-slate-300">
                <div className="max-w-xs truncate">
                  {policy.actions.join(', ')}
                </div>
              </td>
              <td className="px-4 py-3 text-xs">
                <span
                  className={`px-2 py-1 rounded ${
                    policy.enabled
                      ? 'bg-emerald-900/50 text-emerald-200'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {policy.enabled ? 'Enabled' : 'Disabled'}
                </span>
              </td>
              <td className="px-4 py-3 text-xs text-slate-400">
                {new Date(policy.updated_at).toLocaleDateString()}
              </td>
              <td className="px-4 py-3 text-right space-x-2">
                <button
                  onClick={() => onSimulate(policy.id)}
                  className="px-2 py-1 bg-blue-700 hover:bg-blue-600 text-white rounded text-xs transition"
                  title="Simulate policy execution"
                >
                  Simulate
                </button>
                <button
                  onClick={() => {
                    if (window.confirm(`Delete policy "${policy.name}"?`)) {
                      onDelete(policy.id);
                    }
                  }}
                  className="px-2 py-1 bg-red-700 hover:bg-red-600 text-white rounded text-xs transition"
                  aria-label={`Delete policy ${policy.name}`}
                >
                  <Trash2 size={14} className="inline" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// === SECTION 2: Policy Builder ===
function PolicyBuilderSection({
  onPolicySaved,
}: {
  onPolicySaved: () => void;
}) {
  const [form, setForm] = useState<FormState>({
    name: '',
    triggerRules: [{ metric: 'atp_production', operator: '>', threshold: 80 }],
    triggerLogic: 'AND',
    selectedActions: new Set(),
    dryRunEnabled: true,
  });

  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!form.name.trim()) {
      errors.name = 'Policy name is required';
    }

    if (form.triggerRules.length === 0) {
      errors.triggers = 'At least one trigger condition is required';
    } else {
      form.triggerRules.forEach((rule, idx) => {
        if (rule.threshold < 0 || rule.threshold > 100) {
          errors[`threshold_${idx}`] = 'Threshold must be between 0 and 100';
        }
      });
    }

    if (form.selectedActions.size === 0) {
      errors.actions = 'At least one action is required';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleAddTrigger = () => {
    setForm((prev) => ({
      ...prev,
      triggerRules: [
        ...prev.triggerRules,
        { metric: 'atp_production', operator: '>', threshold: 80 },
      ],
    }));
  };

  const handleRemoveTrigger = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      triggerRules: prev.triggerRules.filter((_, i) => i !== idx),
    }));
  };

  const handleTriggerChange = (
    idx: number,
    field: string,
    value: any
  ) => {
    setForm((prev) => {
      const newRules = [...prev.triggerRules];
      newRules[idx] = { ...newRules[idx], [field]: value };
      return { ...prev, triggerRules: newRules };
    });
  };

  const handleToggleAction = (action: string) => {
    setForm((prev) => {
      const newActions = new Set(prev.selectedActions);
      if (newActions.has(action)) {
        newActions.delete(action);
      } else {
        newActions.add(action);
      }
      return { ...prev, selectedActions: newActions };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch('/api/v1/biological/policies/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          trigger_conditions: {
            rules: form.triggerRules,
            logic: form.triggerLogic,
          },
          actions: Array.from(form.selectedActions),
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to create policy');
      }

      // Reset form
      setForm({
        name: '',
        triggerRules: [{ metric: 'atp_production', operator: '>', threshold: 80 }],
        triggerLogic: 'AND',
        selectedActions: new Set(),
        dryRunEnabled: true,
      });
      setValidationErrors({});

      onPolicySaved();
    } catch (error) {
      setValidationErrors({
        submit: error instanceof Error ? error.message : 'An error occurred',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-slate-800 border border-slate-700 rounded-lg p-6 space-y-6">
      {/* Policy Name */}
      <div>
        <label htmlFor="policy-name" className="block text-sm font-medium text-white mb-2">
          Policy Name
        </label>
        <input
          id="policy-name"
          type="text"
          value={form.name}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              name: e.target.value,
            }))
          }
          className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
          placeholder="e.g., Reduce energy when ATP drops"
        />
        {validationErrors.name && (
          <FormValidationError message={validationErrors.name} />
        )}
      </div>

      {/* Trigger Conditions */}
      <div>
        <label className="block text-sm font-medium text-white mb-3">
          Trigger Conditions
        </label>

        <div className="space-y-3 mb-3">
          {form.triggerRules.map((rule, idx) => (
            <div key={idx} className="flex gap-3 items-end">
              {/* Metric Selector */}
              <div className="flex-1">
                <select
                  value={rule.metric}
                  onChange={(e) =>
                    handleTriggerChange(idx, 'metric', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm"
                  aria-label={`Metric for rule ${idx + 1}`}
                >
                  {AVAILABLE_METRICS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              {/* Operator */}
              <div className="w-24">
                <select
                  value={rule.operator}
                  onChange={(e) =>
                    handleTriggerChange(idx, 'operator', e.target.value)
                  }
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm"
                  aria-label={`Operator for rule ${idx + 1}`}
                >
                  {OPERATORS.map((op) => (
                    <option key={op} value={op}>
                      {op}
                    </option>
                  ))}
                </select>
              </div>

              {/* Threshold */}
              <div className="w-32">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={rule.threshold}
                  onChange={(e) =>
                    handleTriggerChange(idx, 'threshold', parseFloat(e.target.value))
                  }
                  className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm"
                  placeholder="0-100"
                  aria-label={`Threshold for rule ${idx + 1}`}
                />
                {validationErrors[`threshold_${idx}`] && (
                  <FormValidationError message={validationErrors[`threshold_${idx}`]} />
                )}
              </div>

              {/* Remove Button */}
              {form.triggerRules.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveTrigger(idx)}
                  className="px-3 py-2 bg-red-700/50 hover:bg-red-600 text-white rounded text-xs transition"
                  aria-label={`Remove rule ${idx + 1}`}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>

        {validationErrors.triggers && (
          <FormValidationError message={validationErrors.triggers} />
        )}

        <button
          type="button"
          onClick={handleAddTrigger}
          className="px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded text-xs transition flex items-center gap-2"
        >
          <Plus size={14} />
          Add Condition
        </button>

        {/* Trigger Logic */}
        <div className="mt-3 flex gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input
              type="radio"
              checked={form.triggerLogic === 'AND'}
              onChange={() => setForm((prev) => ({ ...prev, triggerLogic: 'AND' }))}
              className="rounded"
            />
            All conditions must match (AND)
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input
              type="radio"
              checked={form.triggerLogic === 'OR'}
              onChange={() => setForm((prev) => ({ ...prev, triggerLogic: 'OR' }))}
              className="rounded"
            />
            Any condition matches (OR)
          </label>
        </div>
      </div>

      {/* Actions Checkboxes */}
      <div>
        <label className="block text-sm font-medium text-white mb-3">
          Recovery Actions
        </label>
        <div className="space-y-2">
          {AVAILABLE_ACTIONS.map((action) => (
            <label
              key={action}
              className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={form.selectedActions.has(action)}
                onChange={() => handleToggleAction(action)}
                className="rounded bg-slate-700 border-slate-600"
              />
              {action}
            </label>
          ))}
        </div>
        {validationErrors.actions && (
          <FormValidationError message={validationErrors.actions} />
        )}
      </div>

      {/* Dry Run Toggle */}
      <div>
        <label className="flex items-center gap-2 text-sm text-slate-400">
          <input
            type="checkbox"
            checked={form.dryRunEnabled}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                dryRunEnabled: e.target.checked,
              }))
            }
            className="rounded bg-slate-700 border-slate-600"
          />
          <span>Simulate first (recommended)</span>
        </label>
        <p className="text-xs text-slate-500 mt-1">
          Test the policy without executing actual recovery actions
        </p>
      </div>

      {/* Submit Error */}
      {validationErrors.submit && (
        <FormValidationError message={validationErrors.submit} />
      )}

      {/* Submit Button */}
      <button
        type="submit"
        disabled={submitting}
        className="w-full px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white rounded-lg font-medium transition flex items-center justify-center gap-2"
      >
        {submitting ? (
          <>
            <Loader2 size={16} className="animate-spin" />
            Creating...
          </>
        ) : (
          <>
            <Plus size={16} />
            Create Policy
          </>
        )}
      </button>
    </form>
  );
}

// === SECTION 3: Simulation Logs ===
function SimulationLogsSection({
  logs,
  loading,
  error,
  onRefresh,
}: {
  logs: PolicySimulationLog[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  if (loading) {
    return <LoadingSpinner />;
  }

  if (error) {
    return <ErrorAlert message={error} onRetry={onRefresh} />;
  }

  if (logs.length === 0) {
    return (
      <div className="bg-slate-800 border border-slate-700 rounded-lg p-6 text-center">
        <p className="text-slate-400 text-sm">No simulations run yet</p>
        <p className="text-slate-500 text-xs">Simulate policies to see execution history</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {logs.slice(0, 10).map((log, idx) => {
        const resultIcon =
          log.result === 'would_execute'
            ? 'bg-emerald-900/50 text-emerald-200'
            : log.result === 'no_match'
              ? 'bg-slate-700 text-slate-300'
              : 'bg-blue-900/50 text-blue-200';

        return (
          <div
            key={idx}
            className="bg-slate-800 border border-slate-700 rounded-lg overflow-hidden"
          >
            <button
              onClick={() =>
                setExpandedIdx(expandedIdx === idx ? null : idx)
              }
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-slate-700/50 transition"
            >
              <div className="flex items-center gap-3 flex-1 text-left">
                <CheckCircle size={16} className={resultIcon} />
                <div>
                  <div className="text-sm font-medium text-white">
                    {log.policy_name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {new Date(log.timestamp).toLocaleString()}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className={`text-xs px-2 py-1 rounded ${resultIcon}`}>
                  {log.result.replace(/_/g, ' ')}
                </span>
                <ChevronDown
                  size={16}
                  className={`transition ${expandedIdx === idx ? 'rotate-180' : ''}`}
                />
              </div>
            </button>

            {expandedIdx === idx && log.actions_would_execute && (
              <div className="px-4 py-3 bg-slate-900/50 border-t border-slate-700">
                <div className="text-xs text-slate-400 mb-2">Actions that would execute:</div>
                <ul className="space-y-1">
                  {log.actions_would_execute.map((action, i) => (
                    <li key={i} className="text-xs text-slate-300">
                      • {action}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// === MAIN COMPONENT ===
export function PoliciesPanel({
  deviceId,
  enabled,
}: PoliciesPanelProps) {
  const [policies, setPolicies] = useState<RecoveryPolicy[]>([]);
  const [simulationLogs, setSimulationLogs] = useState<PolicySimulationLog[]>([]);

  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'error' | 'warning' | 'info';
  } | null>(null);

  const [rateLimitCountdown, setRateLimitCountdown] = useState<number | null>(null);

  // Fetch policies
  const fetchPolicies = useCallback(async () => {
    setListLoading(true);
    setListError(null);

    try {
      const response = await fetch('/api/v1/biological/policies', {
        method: 'GET',
      });

      if (!response.ok) {
        if (response.status === 501) {
          setListError('Auto-recovery policies not enabled');
        } else {
          setListError(`Error ${response.status}: Could not load policies`);
        }
        return;
      }

      const data = await response.json();
      setPolicies(data.policies || []);
    } catch (error) {
      setListError(
        error instanceof Error ? error.message : 'Failed to load policies'
      );
    } finally {
      setListLoading(false);
    }
  }, []);

  // Fetch simulation logs
  const fetchSimulationLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError(null);

    try {
      const response = await fetch('/api/v1/biological/policies?active_only=false', {
        method: 'GET',
      });

      if (!response.ok) {
        setLogsError('Could not load simulation logs');
        return;
      }

      const data = await response.json();
      // TODO: Create an endpoint for simulation logs
      // For now, we'll show empty state
      setSimulationLogs([]);
    } catch (error) {
      setLogsError(
        error instanceof Error ? error.message : 'Failed to load logs'
      );
    } finally {
      setLogsLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    if (enabled) {
      fetchPolicies();
      fetchSimulationLogs();
    }
  }, [enabled, fetchPolicies, fetchSimulationLogs]);

  // Rate limit countdown
  useEffect(() => {
    if (rateLimitCountdown === null) return;

    const timer = setInterval(() => {
      setRateLimitCountdown((prev) => (prev !== null && prev > 1 ? prev - 1 : null));
    }, 1000);

    return () => clearInterval(timer);
  }, [rateLimitCountdown]);

  // Toast auto-dismiss
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleSimulate = async (policyId: string) => {
    try {
      const response = await fetch(
        `/api/v1/biological/policies/${policyId}/simulate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ device_id: deviceId }),
        }
      );

      if (!response.ok) {
        setToast({
          message: `Simulation failed: ${response.statusText}`,
          type: 'error',
        });
        return;
      }

      setToast({
        message: 'Policy simulated successfully',
        type: 'success',
      });

      fetchSimulationLogs();
    } catch (error) {
      setToast({
        message: error instanceof Error ? error.message : 'Simulation failed',
        type: 'error',
      });
    }
  };

  const handleDelete = async (policyId: string) => {
    try {
      const response = await fetch(
        `/api/v1/biological/policies/${policyId}`,
        {
          method: 'DELETE',
        }
      );

      if (!response.ok) {
        setToast({
          message: `Delete failed: ${response.statusText}`,
          type: 'error',
        });
        return;
      }

      setToast({
        message: 'Policy deleted successfully',
        type: 'success',
      });

      fetchPolicies();
    } catch (error) {
      setToast({
        message: error instanceof Error ? error.message : 'Delete failed',
        type: 'error',
      });
    }
  };

  if (!enabled) {
    return <ComingSoonCard />;
  }

  return (
    <div className="space-y-6">
      {/* Rate Limit Warning */}
      {rateLimitCountdown !== null && (
        <div className="bg-yellow-900/30 border border-yellow-700 rounded-lg p-4 flex items-start gap-3">
          <AlertTriangle className="text-yellow-500 shrink-0 mt-0.5" size={20} />
          <div>
            <p className="text-yellow-200 text-sm font-medium">
              Rate limit reached
            </p>
            <p className="text-yellow-300 text-xs mt-1">
              Wait {rateLimitCountdown}s before executing another policy
            </p>
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* SECTION 1: Policy List */}
      <div>
        <h4 className="font-medium text-white mb-3">Active Policies</h4>
        <PolicyListSection
          policies={policies}
          loading={listLoading}
          error={listError}
          onRefresh={fetchPolicies}
          onSimulate={handleSimulate}
          onDelete={handleDelete}
        />
      </div>

      {/* SECTION 2: Policy Builder */}
      <div>
        <h4 className="font-medium text-white mb-3">Create New Policy</h4>
        <PolicyBuilderSection
          onPolicySaved={() => {
            setToast({
              message: 'Policy created successfully',
              type: 'success',
            });
            fetchPolicies();
          }}
        />
      </div>

      {/* SECTION 3: Simulation Logs */}
      <div>
        <h4 className="font-medium text-white mb-3">Recent Simulations</h4>
        <SimulationLogsSection
          logs={simulationLogs}
          loading={logsLoading}
          error={logsError}
          onRefresh={fetchSimulationLogs}
        />
      </div>
    </div>
  );
}
