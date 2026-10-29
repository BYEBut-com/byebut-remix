import { Shield, ShieldAlert, ShieldCheck } from 'lucide-react';

export type EnforcementLevel = 'off' | 'soft' | 'moderate_signal' | 'strict';

interface EnforcementLevelIndicatorProps {
  level: EnforcementLevel;
  onChange?: (level: EnforcementLevel) => void;
  className?: string;
}

const levelConfig: Record<
  EnforcementLevel,
  { label: string; color: string; icon: any; description: string }
> = {
  off: {
    label: 'Off',
    color: 'bg-slate-700 text-slate-300 border-slate-600',
    icon: Shield,
    description: 'Sin enforcement activo',
  },
  soft: {
    label: 'Soft',
    color: 'bg-blue-950/30 text-blue-400 border-blue-600/40',
    icon: Shield,
    description: 'Enforcement suave con recordatorios',
  },
  moderate_signal: {
    label: 'Moderate',
    color: 'bg-amber-950/30 text-amber-400 border-amber-600/40',
    icon: ShieldAlert,
    description: 'Enforcement moderado con señales',
  },
  strict: {
    label: 'Strict',
    color: 'bg-red-950/30 text-red-400 border-red-600/40',
    icon: ShieldCheck,
    description: 'Enforcement estricto',
  },
};

export function EnforcementLevelIndicator({
  level,
  onChange,
  className = '',
}: EnforcementLevelIndicatorProps) {
  const config = levelConfig[level];
  const Icon = config.icon;

  if (onChange) {
    return (
      <div className={`relative ${className}`}>
        <select
          value={level}
          onChange={(e) => onChange(e.target.value as EnforcementLevel)}
          className={`appearance-none px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-all hover:scale-105 ${config.color}`}
        >
          {(Object.keys(levelConfig) as EnforcementLevel[]).map((lvl) => (
            <option key={lvl} value={lvl}>
              {levelConfig[lvl].label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <div
      className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-2 ${config.color} ${className}`}
    >
      <Icon className="w-3 h-3" />
      <span>{config.label}</span>
    </div>
  );
}

export default EnforcementLevelIndicator;
