import { useState } from 'react';
import { Apple, Smartphone, ChevronRight, ChevronDown, Check, Shield, Settings, Clock, User } from 'lucide-react';

type Platform = 'ios' | 'android';
type Step = {
  id: number;
  title: string;
  description: string;
  icon: any;
  steps: string[];
};

const iosSteps: Step[] = [
  {
    id: 1,
    title: 'Abrir Configuración',
    description: 'Entra a la app de Configuración de tu iPhone/iPad',
    icon: Settings,
    steps: [
      'Busca el ícono de engranaje ⚙️ en tu pantalla de inicio',
      'Toca para abrir Configuración',
      'Desliza hacia abajo hasta encontrar "Tiempo de Uso"'
    ]
  },
  {
    id: 2,
    title: 'Activar Tiempo de Uso',
    description: 'Configura el control parental nativo de Apple',
    icon: Clock,
    steps: [
      'Toca "Tiempo de Uso" (Screen Time)',
      'Selecciona "Activar Tiempo de Uso"',
      'Ingresa el código de acceso de tu dispositivo',
      'Elige "Este es mi iPhone" o "Este es el iPhone de mi hijo"'
    ]
  },
  {
    id: 3,
    title: 'Configurar Límites',
    description: 'Establece los límites de tiempo de pantalla',
    icon: Shield,
    steps: [
      'En "Tiempo de Uso", toca "Límites de Apps"',
      'Selecciona las categorías que quieres limitar',
      'Configura el tiempo diario permitido',
      'Activa "Bloquear al final del límite"'
    ]
  },
  {
    id: 4,
    title: 'Configurar Tiempo de Inactividad',
    description: 'Establece horarios sin uso (ej: para dormir)',
    icon: Clock,
    steps: [
      'En "Tiempo de Uso", toca "Tiempo de Inactividad"',
      'Configura el horario de inicio y fin',
      'Activa "Bloquear al final del Tiempo de Inactividad"',
      'Elige si permitir llamadas de emergencia'
    ]
  },
  {
    id: 5,
    title: 'Configurar Contenido',
    description: 'Filtra contenido inapropiado y compras',
    icon: Shield,
    steps: [
      'En "Tiempo de Uso", toca "Restricciones de Contenido y Privacidad"',
      'Activa "Restricciones de Contenido"',
      'Configura filtros de contenido web',
      'Restringe compras en apps y contenido'
    ]
  }
];

const androidSteps: Step[] = [
  {
    id: 1,
    title: 'Abrir Configuración',
    description: 'Entra a la app de Configuración de tu Android',
    icon: Settings,
    steps: [
      'Busca el ícono de engranaje ⚙️ en tu pantalla de inicio',
      'Toca para abrir Configuración',
      'Desliza hacia abajo hasta encontrar "Bienestar Digital y Control Parental"'
    ]
  },
  {
    id: 2,
    title: 'Activar Control Parental',
    description: 'Configura Family Link de Google',
    icon: User,
    steps: [
      'Toca "Bienestar Digital y Control Parental"',
      'Selecciona "Control Parental"',
      'Sigue las instrucciones para vincular con la cuenta de Google del padre',
      'Descarga la app Family Link si es necesario'
    ]
  },
  {
    id: 3,
    title: 'Configurar Límites Diarios',
    description: 'Establece los límites de tiempo de pantalla',
    icon: Clock,
    steps: [
      'En "Control Parental", selecciona el perfil del hijo',
      'Toca "Límite de tiempo diario"',
      'Configura el tiempo máximo permitido por día',
      'Activa "Bloquear cuando se alcance el límite"'
    ]
  },
  {
    id: 4,
    title: 'Configurar Horario de Descanso',
    description: 'Establece horarios sin uso (ej: para dormir)',
    icon: Clock,
    steps: [
      'En el perfil del hijo, toca "Horario de descanso"',
      'Configura el horario de inicio y fin',
      'Activa el horario de descanso',
      'Elige si permitir llamadas y mensajes de emergencia'
    ]
  },
  {
    id: 5,
    title: 'Configurar Fijación de Apps',
    description: 'Bloquea la app de ByeBut para que no se pueda cerrar',
    icon: Shield,
    steps: [
      'En Configuración, busca "Seguridad y ubicación"',
      'Toca "Fijación de pantalla" (Screen Pinning)',
      'Activa "Fijación de pantalla"',
      'Abre la app de ByeBut y usa el gesto de fijación'
    ]
  }
];

interface NativeSetupGuideProps {
  onComplete?: () => void;
  platform?: Platform;
}

export default function NativeSetupGuide({ onComplete, platform }: NativeSetupGuideProps) {
  const [selectedPlatform, setSelectedPlatform] = useState<Platform>(platform || 'ios');
  const [expandedStep, setExpandedStep] = useState<number | null>(null);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  const steps = selectedPlatform === 'ios' ? iosSteps : androidSteps;

  const toggleStep = (stepId: number) => {
    setExpandedStep(expandedStep === stepId ? null : stepId);
  };

  const toggleComplete = (stepId: number) => {
    setCompletedSteps(prev => {
      const newSet = new Set(prev);
      if (newSet.has(stepId)) {
        newSet.delete(stepId);
      } else {
        newSet.add(stepId);
      }
      return newSet;
    });
  };

  const allCompleted = completedSteps.size === steps.length;

  return (
    <div className="min-h-screen bg-slate-900 p-6">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-white mb-2">
            Configuración Nativa del Sistema
          </h1>
          <p className="text-slate-400 text-sm">
            Configura el control parental nativo de tu dispositivo para máxima protección
          </p>
        </div>

        {/* Platform Selection */}
        <div className="flex gap-4 mb-8">
          <button
            onClick={() => setSelectedPlatform('ios')}
            className={`flex-1 p-4 rounded-xl border-2 transition-all ${
              selectedPlatform === 'ios'
                ? 'border-blue-500 bg-blue-500/10'
                : 'border-slate-700 bg-slate-800 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <Apple className={`w-6 h-6 ${selectedPlatform === 'ios' ? 'text-blue-400' : 'text-slate-400'}`} />
              <span className={`font-bold ${selectedPlatform === 'ios' ? 'text-white' : 'text-slate-400'}`}>
                iOS / iPhone
              </span>
            </div>
          </button>
          <button
            onClick={() => setSelectedPlatform('android')}
            className={`flex-1 p-4 rounded-xl border-2 transition-all ${
              selectedPlatform === 'android'
                ? 'border-green-500 bg-green-500/10'
                : 'border-slate-700 bg-slate-800 hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-center gap-2">
              <Smartphone className={`w-6 h-6 ${selectedPlatform === 'android' ? 'text-green-400' : 'text-slate-400'}`} />
              <span className={`font-bold ${selectedPlatform === 'android' ? 'text-white' : 'text-slate-400'}`}>
                Android
              </span>
            </div>
          </button>
        </div>

        {/* Progress */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-slate-400">
              Progreso: {completedSteps.size} de {steps.length} pasos
            </span>
            <span className="text-sm font-bold text-white">
              {Math.round((completedSteps.size / steps.length) * 100)}%
            </span>
          </div>
          <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-teal-500 to-blue-500 transition-all"
              style={{ width: `${(completedSteps.size / steps.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Steps */}
        <div className="space-y-4">
          {steps.map((step) => {
            const Icon = step.icon;
            const isExpanded = expandedStep === step.id;
            const isCompleted = completedSteps.has(step.id);

            return (
              <div
                key={step.id}
                className={`bg-slate-800/50 border rounded-xl overflow-hidden transition-all ${
                  isCompleted ? 'border-emerald-500/50' : 'border-slate-700'
                }`}
              >
                <button
                  onClick={() => toggleStep(step.id)}
                  className="w-full p-4 flex items-center gap-4 hover:bg-slate-800 transition-colors"
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                    isCompleted ? 'bg-emerald-500/20' : 'bg-slate-700'
                  }`}>
                    {isCompleted ? (
                      <Check className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Icon className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 text-left">
                    <h3 className="font-bold text-white">{step.title}</h3>
                    <p className="text-sm text-slate-400">{step.description}</p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleComplete(step.id);
                    }}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                      isCompleted
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  {isExpanded ? (
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  ) : (
                    <ChevronRight className="w-5 h-5 text-slate-400" />
                  )}
                </button>

                {isExpanded && (
                  <div className="px-4 pb-4 border-t border-slate-700 pt-4">
                    <ol className="space-y-3">
                      {step.steps.map((subStep, index) => (
                        <li key={index} className="flex gap-3 text-sm">
                          <span className="flex-shrink-0 w-6 h-6 rounded-full bg-slate-700 flex items-center justify-center text-xs font-bold text-slate-400">
                            {index + 1}
                          </span>
                          <span className="text-slate-300 leading-relaxed">{subStep}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Complete Button */}
        {allCompleted && onComplete && (
          <div className="mt-8">
            <button
              onClick={onComplete}
              className="w-full p-4 bg-gradient-to-r from-teal-500 to-blue-500 hover:from-teal-600 hover:to-blue-600 text-white font-bold rounded-xl shadow-lg shadow-teal-500/20 transition-all flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5" />
              Configuración Completada
            </button>
          </div>
        )}

        {/* Info Box */}
        <div className="mt-8 p-4 bg-blue-500/10 border border-blue-500/30 rounded-xl">
          <div className="flex gap-3">
            <Shield className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm text-blue-200 font-medium mb-1">
                ¿Por qué configurar esto?
              </p>
              <p className="text-xs text-blue-300/80 leading-relaxed">
                La configuración nativa del sistema complementa la app de ByeBut. Mientras ByeBut 
                monitorea y alerta, el control nativo del sistema asegura que las reglas se cumplan 
                incluso si la app se cierra o se desinstala.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}