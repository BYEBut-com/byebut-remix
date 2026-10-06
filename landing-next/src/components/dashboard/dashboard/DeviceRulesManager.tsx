/**
 * DeviceRulesManager for Advanced Device Rules
 *
 * Advanced rule management per device/child:
 * - Screen time limits with exceptions
 * - App category blocking
 * - Website filtering
 * - Time-based restrictions
 * - Priority-based rule execution
 */

import { useState, useEffect } from 'react';
import {
  Settings,
  Clock,
  Shield,
  Smartphone,
  Plus,
  Edit,
  Trash2,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  Loader2,
  AlertCircle,
} from 'lucide-react';

const RULE_TYPES = [
  { id: 'screen_time_limit', label: 'Límite de Tiempo', icon: Clock, color: 'blue' },
  { id: 'app_category_block', label: 'Bloqueo de Apps', icon: Smartphone, color: 'red' },
  { id: 'website_filter', label: 'Filtro Web', icon: Shield, color: 'purple' },
  { id: 'time_based_restriction', label: 'Restricción Horaria', icon: Clock, color: 'orange' },
  { id: 'content_filtering', label: 'Filtro de Contenido', icon: AlertTriangle, color: 'yellow' },
] as const;

interface DeviceRule {
  id: string;
  child_device_id: string;
  child_profile_id?: string;
  rule_type:
    | 'screen_time_limit'
    | 'app_category_block'
    | 'website_filter'
    | 'time_based_restriction'
    | 'content_filtering';
  rule_config: any;
  priority: number;
  schedule: any;
  is_active: boolean;
  is_enforced: boolean;
}

export default function DeviceRulesManager({ deviceId }: { deviceId?: string }) {
  const [rules, setRules] = useState<DeviceRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedRule, setExpandedRule] = useState<string | null>(null);

  // Load rules from backend
  useEffect(() => {
    if (deviceId) {
      loadRules();
    } else {
      setLoading(false);
      setError('No device ID provided');
    }
  }, [deviceId]);

  const loadRules = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/device-rules/${deviceId}`);
      if (!response.ok) {
        throw new Error('Failed to load device rules');
      }
      const data = await response.json();
      setRules(data.rules || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load device rules');
      console.error('Error loading device rules:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async (ruleId: string, currentState: boolean) => {
    const endpoint = currentState ? 'deactivate' : 'activate';
    try {
      const response = await fetch(`/api/device-rules/${ruleId}/${endpoint}`, {
        method: 'POST',
      });
      if (!response.ok) {
        throw new Error(`Failed to ${endpoint} rule`);
      }
      await loadRules(); // Refresh rules
    } catch (err) {
      console.error(`Error ${endpoint}ing rule:`, err);
      alert(`Error al ${currentState ? 'desactivar' : 'activar'} la regla`);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!confirm('¿Estás seguro de eliminar esta regla?')) return;

    try {
      const response = await fetch(`/api/device-rules/${ruleId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Failed to delete rule');
      }
      await loadRules(); // Refresh rules
    } catch (err) {
      console.error('Error deleting rule:', err);
      alert('Error al eliminar la regla');
    }
  };

  const getRuleTypeIcon = (type: string) => {
    return RULE_TYPES.find((t) => t.id === type)?.icon || Settings;
  };

  const getRuleTypeColor = (type: string) => {
    return RULE_TYPES.find((t) => t.id === type)?.color || 'gray';
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-blue-500 to-indigo-600 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Settings className="w-5 h-5" />
            Reglas de Dispositivo
          </h3>
          <button className="bg-white/20 hover:bg-white/30 backdrop-blur-sm rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Nueva Regla
          </button>
        </div>
      </div>

      <div className="p-6 space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
          </div>
        ) : error ? (
          <div className="text-center py-8 text-red-500">
            <AlertCircle className="w-12 h-12 mx-auto mb-3" />
            <p>Error: {error}</p>
            <button onClick={loadRules} className="mt-3 text-sm text-blue-600 hover:text-blue-800">
              Reintentar
            </button>
          </div>
        ) : rules.length === 0 ? (
          <div className="text-center py-8 text-gray-500">
            <Settings className="w-12 h-12 mx-auto mb-3 text-gray-300" />
            <p>No hay reglas configuradas</p>
          </div>
        ) : (
          rules
            .sort((a, b) => b.priority - a.priority)
            .map((rule) => (
              <RuleCard
                key={rule.id}
                rule={rule}
                isExpanded={expandedRule === rule.id}
                onToggle={() => setExpandedRule(expandedRule === rule.id ? null : rule.id)}
                onEdit={() => {}}
                onDelete={() => handleDeleteRule(rule.id)}
                onToggleActive={() => handleToggleActive(rule.id, rule.is_active)}
              />
            ))
        )}
      </div>
    </div>
  );
}

function RuleCard({
  rule,
  isExpanded,
  onToggle,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  rule: DeviceRule;
  isExpanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onToggleActive: () => void;
}) {
  const Icon = RULE_TYPES.find((t) => t.id === rule.rule_type)?.icon || Settings;
  const color = RULE_TYPES.find((t) => t.id === rule.rule_type)?.color || 'gray';

  return (
    <div
      className={`border rounded-xl overflow-hidden transition-all ${rule.is_active ? 'border-gray-200' : 'border-gray-100 opacity-60'}`}
    >
      <div className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-lg bg-${color}-100 flex items-center justify-center`}
            >
              <Icon className={`w-5 h-5 text-${color}-600`} />
            </div>
            <div>
              <h4 className="font-semibold text-gray-900">
                {RULE_TYPES.find((t) => t.id === rule.rule_type)?.label}
              </h4>
              <p className="text-xs text-gray-500">Prioridad: {rule.priority}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onToggleActive}
              className={`p-2 rounded-lg ${rule.is_active ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-600'}`}
            >
              {rule.is_active ? '✓' : '○'}
            </button>
            <button onClick={onEdit} className="p-2 bg-blue-100 text-blue-600 rounded-lg">
              <Edit className="w-4 h-4" />
            </button>
            <button onClick={onDelete} className="p-2 bg-red-100 text-red-600 rounded-lg">
              <Trash2 className="w-4 h-4" />
            </button>
            <button onClick={onToggle} className="p-2 bg-gray-100 text-gray-600 rounded-lg">
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="mt-4 pt-4 border-t border-gray-100 space-y-2">
            <div className="text-sm">
              <span className="font-medium text-gray-700">Configuración:</span>
              <pre className="mt-1 bg-gray-50 p-2 rounded text-xs overflow-auto">
                {JSON.stringify(rule.rule_config, null, 2)}
              </pre>
            </div>
            <div className="text-sm">
              <span className="font-medium text-gray-700">Horario:</span>
              <p className="text-gray-600">
                {rule.schedule.days_of_week?.join(', ')} | {rule.schedule.start_time} -{' '}
                {rule.schedule.end_time}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
