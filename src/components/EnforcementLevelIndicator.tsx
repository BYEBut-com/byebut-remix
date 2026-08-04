import { useState } from 'react';
import { ShieldCheck, ShieldOff, AlertTriangle, Info, ChevronDown, ChevronUp } from 'lucide-react';

export type EnforcementLevel = 'monitoring' | 'soft_signal' | 'moderate_signal' | 'full_enforcement';

interface EnforcementLevelIndicatorProps {
  currentLevel: EnforcementLevel;
  onLevelChange?: (level: EnforcementLevel) => void;
  readOnly?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const LEVELS: Record<EnforcementLevel, {
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
  bgColor: string;
  borderColor: string;
  features: string[];
  limitations: string[];
}> = {
  monitoring: {
    label: 'Solo Registro',
    description: 'El sistema registra actividad pero no interviene',
    icon: ShieldOff,
    color: 'text-slate-400',
    bgColor: 'bg-slate-900/50',
    borderColor: 'border-slate-700',
    features: ['Registro de actividad', 'Reportes visibles', 'Historial de uso'],
    limitations: ['Sin bloqueo activo', 'Sin restricciones de tiempo', 'Sin filtros de contenido']
  },
  soft_signal: {
    label: 'Señal Suave',
    description: 'Envía recordatorios y advertencias pero no bloquea',
    icon: AlertTriangle,
    color: 'text-amber-400',
    bgColor: 'bg-amber-950/30',
    borderColor: 'border-amber-700',
    features: ['Notificaciones de tiempo', 'Sugerencias de pausa', 'Reportes de actividad'],
    limitations: ['Sin bloqueo forzado', 'Solo sugerencias', 'Sin restricciones de contenido']
  },
  moderate_signal: {
    label: 'Señal Moderada',
    description: 'Bloquea después de múltiples advertencias',
    icon: ShieldCheck,
    color: 'text-teal-400',
    bgColor: 'bg-teal-950/30',
    borderColor: 'border-teal-700',
    features: ['Avisos previos', 'Cuenta regresiva', 'Pausas temporales', 'Bloqueo temporal'],
    limitations: ['Bloqueo temporal desbloqueable', 'No bloqueo inmediato', 'Sin restricciones de contenido']
  },
  full_enforcement: {
    label: 'Enforcement Completo',
    description: 'Ejecuta todas las reglas de forma estricta',
    icon: ShieldCheck,
    color: 'text-green-400',
    bgColor: 'bg-green-950/30',
    borderColor: 'border-green-700',
    features: ['Bloqueo inmediato', 'Sin excepciones', 'Restricciones de contenido', 'Límites de tiempo'],
    limitations: ['Sin desbloqueo manual', 'Sin flexibilidad temporal', 'Requiere conexión a internet']
  }
};

export default function EnforcementLevelIndicator({
  currentLevel,
  onLevelChange,
  readOnly = false,
  size = 'md'
}: EnforcementLevelIndicatorProps) {
  const [expanded, setExpanded] = useState(false);
  const levelInfo = LEVELS[currentLevel];
  const Icon = levelInfo.icon;

  const sizeClasses = {
    sm: 'text-xs p-2',
    md: 'text-sm p-3',
    lg: 'text-base p-4'
  };

  const iconSizes = {
    sm: 'w-3 h-3',
    md: 'w-4 h-4',
    lg: 'w-5 h-5'
  };

  if (readOnly) {
    return (
      <div className={`${sizeClasses[size]} ${levelInfo.bgColor} ${levelInfo.borderColor} border rounded-xl flex items-center gap-2`}>
        <Icon className={`${iconSizes[size]} ${levelInfo.color}`} />
        <span className={`${levelInfo.color} font-medium`}>{levelInfo.label}</span>
        <button
          onClick={() => setExpanded(!expanded)}
          className="ml-auto text-slate-400 hover:text-slate-300 transition-colors"
        >
          {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
        
        {expanded && (
          <div className="absolute top-full left-0 mt-2 w-80 bg-slate-900 border border-slate-700 rounded-xl p-4 shadow-xl z-50">
            <div className="flex items-start gap-3 mb-3">
              <Info className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-white font-medium text-sm">{levelInfo.label}</p>
                <p className="text-slate-400 text-xs mt-1">{levelInfo.description}</p>
              </div>
            </div>
            
            <div className="space-y-3">
              <div>
                <p className="text-slate-300 text-xs font-medium mb-1">Funciones activas:</p>
                <ul className="text-slate-400 text-xs space-y-1">
                  {levelInfo.features.map((feature, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="w-1 h-1 bg-teal-400 rounded-full" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>
              
              <div>
                <p className="text-slate-300 text-xs font-medium mb-1">Limitaciones:</p>
                <ul className="text-slate-400 text-xs space-y-1">
                  {levelInfo.limitations.map((limitation, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="w-1 h-1 bg-amber-400 rounded-full" />
                      {limitation}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        onClick={() => setExpanded(!expanded)}
        className={`${sizeClasses[size]} ${levelInfo.bgColor} ${levelInfo.borderColor} border rounded-xl flex items-center gap-2 hover:border-slate-600 transition-colors`}
      >
        <Icon className={`${iconSizes[size]} ${levelInfo.color}`} />
        <span className={`${levelInfo.color} font-medium`}>{levelInfo.label}</span>
        {expanded ? <ChevronUp className="w-3 h-3 text-slate-400 ml-auto" /> : <ChevronDown className="w-3 h-3 text-slate-400 ml-auto" />}
      </button>

      {expanded && (
        <div className="absolute top-full left-0 mt-2 w-96 bg-slate-900 border border-slate-700 rounded-xl p-4 shadow-xl z-50">
          <div className="flex items-start gap-3 mb-4">
            <Info className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-white font-medium text-sm">{levelInfo.label}</p>
              <p className="text-slate-400 text-xs mt-1">{levelInfo.description}</p>
            </div>
          </div>

          <div className="space-y-3 mb-4">
            <div>
              <p className="text-slate-300 text-xs font-medium mb-1">Funciones activas:</p>
              <ul className="text-slate-400 text-xs space-y-1">
                {levelInfo.features.map((feature, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="w-1 h-1 bg-teal-400 rounded-full" />
                    {feature}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="text-slate-300 text-xs font-medium mb-1">Limitaciones:</p>
              <ul className="text-slate-400 text-xs space-y-1">
                {levelInfo.limitations.map((limitation, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="w-1 h-1 bg-amber-400 rounded-full" />
                    {limitation}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-700">
            <p className="text-slate-300 text-xs font-medium">Cambiar nivel:</p>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(LEVELS) as EnforcementLevel[]).map((level) => (
                <button
                  key={level}
                  onClick={() => {
                    onLevelChange?.(level);
                    setExpanded(false);
                  }}
                  disabled={level === currentLevel}
                  className={`px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                    level === currentLevel
                      ? 'bg-teal-600/20 border border-teal-600/40 text-teal-300 cursor-default'
                      : 'bg-slate-800 border border-slate-700 text-slate-400 hover:border-slate-600 hover:text-slate-300'
                  }`}
                >
                  {LEVELS[level].label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}