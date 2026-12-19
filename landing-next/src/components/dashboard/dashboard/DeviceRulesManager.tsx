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

import { useState, useEffect, type ReactNode } from 'react';
import { useConfirm } from '@/components/ui/confirm-dialog';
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
  GripVertical,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

const RULE_TYPES = [
  { id: 'screen_time_limit', label: 'Límite de Tiempo', icon: Clock, color: 'blue' },
  { id: 'app_category_block', label: 'Bloqueo de Apps', icon: Smartphone, color: 'red' },
  { id: 'website_filter', label: 'Filtro Web', icon: Shield, color: 'purple' },
  { id: 'time_based_restriction', label: 'Restricción Horaria', icon: Clock, color: 'orange' },
  { id: 'content_filtering', label: 'Filtro de Contenido', icon: AlertTriangle, color: 'yellow' },
] as const;

const RULE_COLOR_STYLES: Record<string, { bg: string; text: string }> = {
  blue: { bg: 'bg-blue-500/15', text: 'text-blue-400' },
  red: { bg: 'bg-red-500/15', text: 'text-red-400' },
  purple: { bg: 'bg-purple-500/15', text: 'text-purple-400' },
  orange: { bg: 'bg-orange-500/15', text: 'text-orange-400' },
  yellow: { bg: 'bg-amber-500/15', text: 'text-amber-400' },
  gray: { bg: 'bg-white/[0.08]', text: 'text-slate-400' },
};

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

interface DeviceOption {
  device_id: string;
  device_name?: string;
}

export default function DeviceRulesManager({ deviceId: initialDeviceId }: { deviceId?: string }) {
  const confirm = useConfirm();
  const [rules, setRules] = useState<DeviceRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedRule, setExpandedRule] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(initialDeviceId);
  const [draggedRuleId, setDraggedRuleId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);

  // Sin deviceId: cargar child_devices del usuario (las reglas viven en el
  // dominio parental — device_rules.child_device_id referencia child_devices.id,
  // NO devices_unified.device_id).
  useEffect(() => {
    if (initialDeviceId) return;
    (async () => {
      try {
        const res = await authenticatedFetch('/api/child-devices/list');
        if (res.ok) {
          const json = await res.json();
          const list: DeviceOption[] = (json?.devices ?? []).map((d: any) => ({
            device_id: d.id,
            device_name: d.name ?? d.device_name ?? d.device_id,
          }));
          setDevices(list);
          if (list.length > 0) setSelectedDeviceId(list[0].device_id);
        }
      } catch {
        setError('No se pudieron cargar los dispositivos');
      } finally {
        if (!initialDeviceId) setLoading(false);
      }
    })();
  }, []);

  // Load rules from backend
  useEffect(() => {
    if (selectedDeviceId) {
      loadRules();
    } else if (!initialDeviceId && devices.length === 0) {
      setLoading(false);
    }
  }, [selectedDeviceId]);

  const loadRules = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await authenticatedFetch(`/api/v1/device-rules/${selectedDeviceId}`);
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
      const response = await authenticatedFetch(`/api/v1/device-rules/${ruleId}/${endpoint}`, {
        method: 'POST',
      });
      if (!response.ok) {
        throw new Error(`Failed to ${endpoint} rule`);
      }
      await loadRules(); // Refresh rules
    } catch (err) {
      console.error(`Error ${endpoint}ing rule:`, err);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (
      !(await confirm({
        title: 'Eliminar regla',
        message: '¿Estás seguro de eliminar esta regla?',
        destructive: true,
      }))
    )
      return;

    try {
      const response = await authenticatedFetch(`/api/v1/device-rules/${ruleId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Failed to delete rule');
      }
      await loadRules(); // Refresh rules
    } catch (err) {
      console.error('Error deleting rule:', err);
    }
  };

  // Reordenar reglas por prioridad vía drag & drop.
  // El orden visual es descendente por `priority`; al soltar se reasignan
  // prioridades secuenciales y se persisten con PUT /api/v1/device-rules/:id.
  const sortedRules = [...rules].sort((a, b) => b.priority - a.priority);

  const handleReorder = async (draggedId: string, targetIndex: number) => {
    const ordered = [...sortedRules];
    const fromIndex = ordered.findIndex((r) => r.id === draggedId);
    if (fromIndex === -1 || fromIndex === targetIndex || reordering) return;

    const [moved] = ordered.splice(fromIndex, 1);
    ordered.splice(targetIndex, 0, moved);

    // Reasignar prioridades: la primera regla tiene la mayor prioridad
    const reordered = ordered.map((rule, index) => ({
      ...rule,
      priority: ordered.length - index,
    }));
    const previous = rules;
    setRules(reordered); // update optimista
    setReordering(true);

    try {
      const previousById = new Map(previous.map((r) => [r.id, r.priority]));
      const changed = reordered.filter((r) => previousById.get(r.id) !== r.priority);
      const results = await Promise.all(
        changed.map((r) =>
          authenticatedFetch(`/api/v1/device-rules/${r.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ priority: r.priority }),
          })
        )
      );
      if (results.some((res) => !res.ok)) {
        throw new Error('Failed to update priorities');
      }
      await loadRules();
    } catch (err) {
      console.error('Error reordering device rules:', err);
      setRules(previous); // rollback
    } finally {
      setReordering(false);
      setDraggedRuleId(null);
      setDropIndex(null);
    }
  };

  const getRuleTypeIcon = (type: string) => {
    return RULE_TYPES.find((t) => t.id === type)?.icon || Settings;
  };

  const getRuleTypeColor = (type: string) => {
    return RULE_TYPES.find((t) => t.id === type)?.color || 'gray';
  };

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      <div className="bg-gradient-to-r from-blue-600/80 to-indigo-600/80 p-6 text-white border-b border-white/[0.08]">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Settings className="w-5 h-5" />
            Reglas de Dispositivo
          </h3>
          <button
            disabled
            title="Próximamente"
            className="bg-white/10 hover:bg-white/20 rounded-lg px-4 py-2 text-sm font-medium transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Nueva Regla
          </button>
        </div>
      </div>

      {!initialDeviceId && devices.length > 0 && (
        <div className="px-6 pt-4">
          <select
            value={selectedDeviceId ?? ''}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="w-full bg-[#0F1422] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-slate-200"
          >
            {devices.map((d) => (
              <option key={d.device_id} value={d.device_id}>
                {d.device_name ?? d.device_id}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="p-6 space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-slate-500" />
          </div>
        ) : error ? (
          <div className="text-center py-8 text-red-400">
            <AlertCircle className="w-12 h-12 mx-auto mb-3" />
            <p>Error: {error}</p>
            <button onClick={loadRules} className="mt-3 text-sm text-blue-400 hover:text-blue-300">
              Reintentar
            </button>
          </div>
        ) : rules.length === 0 ? (
          <div className="text-center py-8 text-slate-500">
            <Settings className="w-12 h-12 mx-auto mb-3 text-slate-600" />
            <p>No hay reglas configuradas</p>
          </div>
        ) : (
          sortedRules.map((rule, index) => (
            <div key={rule.id}>
              {dropIndex === index && (
                <div className="h-0.5 rounded bg-blue-400 mb-1" aria-hidden="true" />
              )}
              <div
                draggable
                onDragStart={(e) => {
                  setDraggedRuleId(rule.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', rule.id);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dropIndex !== index) setDropIndex(index);
                }}
                onDragLeave={() => {
                  if (dropIndex === index) setDropIndex(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (draggedRuleId) void handleReorder(draggedRuleId, index);
                }}
                onDragEnd={() => {
                  setDraggedRuleId(null);
                  setDropIndex(null);
                }}
                className={`rounded-xl transition-opacity ${
                  draggedRuleId === rule.id ? 'opacity-40' : ''
                } ${reordering ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'}`}
                title="Arrastrar para cambiar la prioridad"
              >
                <RuleCard
                  rule={rule}
                  leading={<GripVertical className="w-4 h-4 text-slate-600 shrink-0" />}
                  isExpanded={expandedRule === rule.id}
                  onToggle={() => setExpandedRule(expandedRule === rule.id ? null : rule.id)}
                  onEdit={() => {}}
                  onDelete={() => handleDeleteRule(rule.id)}
                  onToggleActive={() => handleToggleActive(rule.id, rule.is_active)}
                />
              </div>
              {dropIndex === index + 1 && (
                <div className="h-0.5 rounded bg-blue-400 mt-1" aria-hidden="true" />
              )}
            </div>
          ))
        )}
        {sortedRules.length > 0 && (
          <div
            className="h-2"
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (dropIndex !== sortedRules.length) setDropIndex(sortedRules.length);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (draggedRuleId) void handleReorder(draggedRuleId, sortedRules.length);
            }}
          />
        )}
      </div>
    </div>
  );
}

function RuleCard({
  rule,
  leading,
  isExpanded,
  onToggle,
  onEdit,
  onDelete,
  onToggleActive,
}: {
  rule: DeviceRule;
  leading?: ReactNode;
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
      className={`border rounded-xl overflow-hidden transition-all ${rule.is_active ? 'border-white/[0.08]' : 'border-white/[0.05] opacity-60'}`}
    >
      <div className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {leading}
            <div
              className={`w-10 h-10 rounded-lg ${RULE_COLOR_STYLES[color]?.bg ?? RULE_COLOR_STYLES.gray.bg} flex items-center justify-center`}
            >
              <Icon
                className={`w-5 h-5 ${RULE_COLOR_STYLES[color]?.text ?? RULE_COLOR_STYLES.gray.text}`}
              />
            </div>
            <div>
              <h4 className="font-semibold text-white">
                {RULE_TYPES.find((t) => t.id === rule.rule_type)?.label}
              </h4>
              <p className="text-xs text-slate-500">Prioridad: {rule.priority}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onToggleActive}
              className={`p-2 rounded-lg ${rule.is_active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/[0.08] text-slate-400'}`}
            >
              {rule.is_active ? '✓' : '○'}
            </button>
            <button onClick={onEdit} className="p-2 bg-blue-500/15 text-blue-400 rounded-lg">
              <Edit className="w-4 h-4" />
            </button>
            <button onClick={onDelete} className="p-2 bg-red-500/15 text-red-400 rounded-lg">
              <Trash2 className="w-4 h-4" />
            </button>
            <button onClick={onToggle} className="p-2 bg-white/[0.08] text-slate-400 rounded-lg">
              {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {isExpanded && (
          <div className="mt-4 pt-4 border-t border-white/[0.05] space-y-2">
            <div className="text-sm">
              <span className="font-medium text-slate-300">Configuración:</span>
              <pre className="mt-1 bg-white/[0.04] p-2 rounded text-xs overflow-auto">
                {JSON.stringify(rule.rule_config, null, 2)}
              </pre>
            </div>
            <div className="text-sm">
              <span className="font-medium text-slate-300">Horario:</span>
              <p className="text-slate-400">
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
