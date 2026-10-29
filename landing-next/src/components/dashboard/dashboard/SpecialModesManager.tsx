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

import { useState } from 'react';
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
  const [activeMode, setActiveMode] = useState<SpecialMode | null>(null);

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

  // Mock data
  useState(() => {
    setModes([
      {
        id: '1',
        mode_type: 'study_mode',
        mode_config: { focus_apps: ['educational', 'productivity'], break_reminders: true },
        applies_to_device_ids: ['device-1'],
        applies_to_child_ids: ['child-1'],
        start_time: new Date().toISOString(),
        end_time: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        is_permanent: false,
        is_active: true,
        override_rules: { screen_time: 'blocked_except_educational', curfew: 'extended' },
      },
    ]);
  });

  const activateMode = (modeType: string) => {
    const newMode: SpecialMode = {
      id: `mode-${Date.now()}`,
      mode_type: modeType as any,
      mode_config: {},
      applies_to_device_ids: [],
      applies_to_child_ids: [],
      start_time: new Date().toISOString(),
      is_permanent: false,
      is_active: true,
      override_rules: {},
    };
    setModes([...modes, newMode]);
    setActiveMode(newMode);
  };

  const deactivateMode = (modeId: string) => {
    setModes(modes.map((m) => (m.id === modeId ? { ...m, is_active: false } : m)));
    if (activeMode?.id === modeId) setActiveMode(null);
  };

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="bg-gradient-to-r from-amber-500 to-orange-600 p-6 text-white">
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
              onActivate={() => activateMode(mode.id)}
            />
          ))}
        </div>

        {/* Active Modes List */}
        {modes.filter((m) => m.is_active).length > 0 && (
          <div className="mt-6 pt-6 border-t border-gray-200">
            <h4 className="font-semibold text-gray-900 mb-3">Modos Activos</h4>
            <div className="space-y-2">
              {modes
                .filter((m) => m.is_active)
                .map((mode) => (
                  <div
                    key={mode.id}
                    className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-lg p-3"
                  >
                    <div className="flex items-center gap-2">
                      {(() => {
                        const Icon = MODE_TYPES.find((t) => t.id === mode.mode_type)?.icon || Zap;
                        return <Icon className="w-4 h-4 text-amber-600" />;
                      })()}
                      <span className="text-sm font-medium text-gray-900">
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

function ModeCard({ mode, isActive, onActivate }: any) {
  const Icon = mode.icon;

  return (
    <button
      onClick={onActivate}
      disabled={isActive}
      className={`p-4 rounded-xl border-2 transition-all text-left ${
        isActive
          ? `border-${mode.color}-500 bg-${mode.color}-50`
          : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
      }`}
    >
      <div className="flex items-center gap-3 mb-2">
        <div
          className={`w-10 h-10 rounded-lg bg-${mode.color}-100 flex items-center justify-center`}
        >
          <Icon className={`w-5 h-5 text-${mode.color}-600`} />
        </div>
        <div>
          <h4 className="font-semibold text-gray-900">{mode.label}</h4>
          {isActive && <span className="text-xs text-green-600 font-medium">● Activo</span>}
        </div>
      </div>
      <p className="text-xs text-gray-600">{mode.description}</p>
    </button>
  );
}
