/**
 * SpecialModesManager for Special Modes (Study, Vacation, etc.)
 *
 * Special modes with override rules:
 * - Study mode
 * - Vacation mode
 * - Guest mode
 * - Emergency mode
 * - Quiet hours
 * - Bedtime mode
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Book,
  Plane,
  Users,
  AlertTriangle,
  Moon,
  Coffee,
  Zap,
  Plus,
  Power,
  Settings,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface SpecialMode {
  id: string;
  mode_type:
    | 'study_mode'
    | 'vacation_mode'
    | 'guest_mode'
    | 'emergency_mode'
    | 'quiet_hours'
    | 'bedtime_mode'
    | 'custom_mode';
  mode_config: any;
  applies_to_device_ids: string[];
  applies_to_child_ids: string[];
  start_time: string;
  end_time?: string;
  is_permanent: boolean;
  is_active: boolean;
  override_rules: any;
}

export default function SpecialModesManager({ familyId }: { familyId?: string }) {
  const [modes, setModes] = useState<SpecialMode[]>([]);

  const MODE_TYPES = [
    {
      id: 'study_mode',
      label: 'Modo Estudio',
      icon: Book,
      color: 'blue',
      description: 'Bloquea distracciones, permite apps educativos',
    },
    {
      id: 'vacation_mode',
      label: 'Modo Vacaciones',
      icon: Plane,
      color: 'green',
      description: 'Reglas relajadas, tiempo extra permitido',
    },
    {
      id: 'guest_mode',
      label: 'Modo Invitado',
      icon: Users,
      color: 'purple',
      description: 'Sin restricciones de contenido',
    },
    {
      id: 'emergency_mode',
      label: 'Modo Emergencia',
      icon: AlertTriangle,
      color: 'red',
      description: 'Bloqueo total, solo llamadas',
    },
    {
      id: 'quiet_hours',
      label: 'Horas de Silencio',
      icon: Moon,
      color: 'indigo',
      description: 'Sin notificaciones, modo silencioso',
    },
    {
      id: 'bedtime_mode',
      label: 'Modo Descanso',
      icon: Coffee,
      color: 'amber',
      description: 'Pantalla bloqueada, modo noche',
    },
  ];

  // Tailwind no compila clases dinámicas — mapa estático de acentos.
  const MODE_COLORS: Record<string, { active: string; icon: string; dot: string }> = {
    blue: {
      active: 'border-blue-500 bg-blue-500/10',
      icon: 'bg-blue-500/15 text-blue-300',
      dot: 'text-blue-300',
    },
    green: {
      active: 'border-emerald-500 bg-emerald-500/10',
      icon: 'bg-emerald-500/15 text-emerald-300',
      dot: 'text-emerald-300',
    },
    purple: {
      active: 'border-purple-500 bg-purple-500/10',
      icon: 'bg-purple-500/15 text-purple-300',
      dot: 'text-purple-300',
    },
    red: {
      active: 'border-red-500 bg-red-500/10',
      icon: 'bg-red-500/15 text-red-300',
      dot: 'text-red-300',
    },
    indigo: {
      active: 'border-indigo-500 bg-indigo-500/10',
      icon: 'bg-indigo-500/15 text-indigo-300',
      dot: 'text-indigo-300',
    },
    amber: {
      active: 'border-amber-500 bg-amber-500/10',
      icon: 'bg-amber-500/15 text-amber-300',
      dot: 'text-amber-300',
    },
  };

  const fetchModes = useCallback(async () => {
    try {
      const res = await authenticatedFetch('/api/v1/special-modes');
      if (res.ok) {
        const data = await res.json();
        setModes(Array.isArray(data?.modes) ? data.modes : []);
      } else {
        setModes([]);
      }
    } catch {
      setModes([]);
    }
  }, []);

  useEffect(() => {
    fetchModes();
  }, [fetchModes]);

  const activeMode = modes.find((m) => m.is_active) ?? null;

  const activateMode = async (modeType: string) => {
    try {
      const res = await authenticatedFetch('/api/v1/special-modes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode_type: modeType,
          mode_config: {},
          applies_to_device_ids: [],
          applies_to_child_ids: [],
          start_time: new Date().toISOString(),
          is_permanent: false,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.mode) {
          setModes((prev) => [...prev, data.mode]);
        } else {
          await fetchModes();
        }
      }
    } catch {
      // Error de red: no mostrar un modo activo que no existe en el backend.
    }
  };

  const deactivateMode = async (modeId: string) => {
    try {
      const res = await authenticatedFetch(`/api/v1/special-modes/${modeId}/deactivate`, {
        method: 'PUT',
      });
      if (res.ok) {
        // GET /api/v1/special-modes solo devuelve modos activos: lo quitamos de la lista.
        setModes((prev) => prev.filter((m) => m.id !== modeId));
      }
    } catch {
      // Error de red: no cambiar el estado local.
    }
  };

  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] overflow-hidden">
      <div className="bg-gradient-to-r from-amber-600 to-orange-700 p-6 text-white">
        <div className="flex items-center justify-between">
          <h3 className="text-xl font-bold flex items-center gap-2">
            <Zap className="w-5 h-5" />
            Modos Especiales
          </h3>
          {activeMode && (
            <div className="flex items-center gap-2">
              <span className="text-sm bg-white/20 px-3 py-1 rounded-full">
                {MODE_TYPES.find((t) => t.id === activeMode.mode_type)?.label} Activo
              </span>
              <button
                onClick={() => deactivateMode(activeMode.id)}
                className="bg-red-500 hover:bg-red-600 px-3 py-1 rounded-lg text-sm font-medium transition-colors"
              >
                Desactivar
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {MODE_TYPES.map((mode) => (
            <ModeCard
              key={mode.id}
              mode={mode}
              isActive={modes.some((m) => m.mode_type === mode.id && m.is_active)}
              colors={MODE_COLORS[mode.color] ?? MODE_COLORS.blue}
              onActivate={() => activateMode(mode.id)}
            />
          ))}
        </div>

        {/* Active Modes List */}
        {modes.filter((m) => m.is_active).length > 0 && (
          <div className="mt-6 pt-6 border-t border-white/[0.08]">
            <h4 className="font-semibold text-white mb-3">Modos Activos</h4>
            <div className="space-y-2">
              {modes
                .filter((m) => m.is_active)
                .map((mode) => (
                  <div
                    key={mode.id}
                    className="flex items-center justify-between bg-amber-500/10 border border-amber-500/30 rounded-lg p-3"
                  >
                    <div className="flex items-center gap-2">
                      {(() => {
                        const Icon = MODE_TYPES.find((t) => t.id === mode.mode_type)?.icon || Zap;
                        return <Icon className="w-4 h-4 text-amber-600" />;
                      })()}
                      <span className="text-sm font-medium text-white">
                        {MODE_TYPES.find((t) => t.id === mode.mode_type)?.label}
                      </span>
                    </div>
                    <button
                      onClick={() => deactivateMode(mode.id)}
                      className="text-red-600 hover:text-red-700 text-sm"
                    >
                      Desactivar
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ModeCard({ mode, isActive, colors, onActivate }: any) {
  const Icon = mode.icon;
  const c = colors ?? {
    active: 'border-white/[0.08]',
    icon: 'bg-white/[0.08] text-slate-300',
    dot: 'text-slate-300',
  };

  return (
    <button
      onClick={onActivate}
      disabled={isActive}
      className={`p-4 rounded-xl border-2 transition-all text-left ${
        isActive ? c.active : 'border-white/[0.08] hover:border-white/20 hover:bg-white/[0.04]'
      }`}
    >
      <div className="flex items-center gap-3 mb-2">
        <div className={`w-10 h-10 rounded-lg ${c.icon} flex items-center justify-center`}>
          <Icon className="w-5 h-5" />
        </div>
        <div>
          <h4 className="font-semibold text-white">{mode.label}</h4>
          {isActive && <span className={`text-xs ${c.dot} font-medium`}>● Activo</span>}
        </div>
      </div>
      <p className="text-xs text-slate-400">{mode.description}</p>
    </button>
  );
}
