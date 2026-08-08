/**
 * OnboardingWizard - Guided Onboarding for New Users
 *
 * Step-by-step wizard that guides new users through key features:
 * 1. Welcome & Introduction
 * 2. Create First Family Pact
 * 3. Set Up Digital Curfew
 * 4. Claim First Medal
 * 5. Complete & Go to Dashboard
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronRight, ChevronLeft, X, Sparkles, Users, 
  ShieldCheck, Award, CheckCircle, ArrowRight
} from 'lucide-react';
import { isFeatureEnabled } from '../lib/featureFlags';
import { trackOnboardingStarted, trackOnboardingCompleted } from '../lib/analytics';

interface OnboardingStep {
  id: number;
  title: string;
  description: string;
  icon: React.ReactNode;
  content: React.ReactNode;
}

interface OnboardingWizardProps {
  onComplete: () => void;
  onSkip?: () => void;
  currentLang?: 'es' | 'en' | 'pt';
}

export default function OnboardingWizard({ 
  onComplete, 
  onSkip, 
  currentLang = 'es' 
}: OnboardingWizardProps) {
  const [currentStep, setCurrentStep] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());

  // Track onboarding start
  useEffect(() => {
    trackOnboardingStarted();
  }, []);

  const steps: OnboardingStep[] = [
    {
      id: 1,
      title: '¡Bienvenido a ByeBut!',
      description: 'Transformemos tus hábitos digitales y reduzcamos tu impacto ambiental.',
      icon: <Sparkles className="w-12 h-12" />,
      content: (
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-emerald-500/10 to-teal-500/10 rounded-2xl p-6 border border-emerald-500/20">
            <h4 className="text-lg font-bold text-white mb-3">¿Cuál es tu objetivo principal?</h4>
            <div className="space-y-3">
              {[
                { id: 'family', label: 'Reducir tiempo de pantalla de mis hijos', icon: '👨‍👩‍👧‍👦' },
                { id: 'personal', label: 'Reducir mi propio tiempo de pantalla', icon: '👤' },
                { id: 'school', label: 'Gestionar dispositivos en mi escuela', icon: '🏫' },
                { id: 'enterprise', label: 'Mejorar bienestar digital en mi empresa', icon: '🏢' }
              ].map((option) => (
                <button
                  key={option.id}
                  onClick={() => {
                    localStorage.setItem('userObjective', option.id);
                    markStepComplete(1);
                  }}
                  className="w-full text-left p-4 rounded-xl bg-slate-800/60 border border-slate-700 hover:border-emerald-500/50 hover:bg-slate-800/80 transition-all"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{option.icon}</span>
                    <span className="text-slate-200">{option.label}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )
    },
    {
      id: 2,
      title: 'Crea tu primer desafío familiar',
      description: 'Por ejemplo: "Cena sin teléfonos". Todos lo intentan juntos y ganan recompensas.',
      icon: <Users className="w-12 h-12" />,
      content: (
        <div className="space-y-6">
          <div className="bg-slate-800/60 rounded-2xl p-6 border border-slate-700">
            <h4 className="text-lg font-bold text-white mb-4">Ejemplo: "Cena Sin Pantallas"</h4>
            <div className="space-y-3 text-slate-300">
              <p className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-teal-400" />
                Guardar celulares durante la cena
              </p>
              <p className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-teal-400" />
                Conversación familiar de calidad
              </p>
              <p className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-teal-400" />
                +200 XP familiar al completar
              </p>
            </div>
            <button 
              onClick={() => markStepComplete(2)}
              className="mt-4 w-full py-3 bg-teal-500 hover:bg-teal-600 text-white font-bold rounded-xl transition-colors"
            >
              Crear Desafío de Ejemplo
            </button>
          </div>
        </div>
      )
    },
    {
      id: 3,
      title: 'Configura Toque de Queda',
      description: 'Establece horarios saludables para el uso de dispositivos.',
      icon: <ShieldCheck className="w-12 h-12" />,
      content: (
        <div className="space-y-6">
          <div className="bg-slate-800/60 rounded-2xl p-6 border border-slate-700">
            <h4 className="text-lg font-bold text-white mb-4">Configuración Sugerida</h4>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 bg-slate-900/60 rounded-lg">
                <span className="text-slate-300">Horario de inicio</span>
                <span className="text-white font-mono font-bold">21:30</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-900/60 rounded-lg">
                <span className="text-slate-300">Horario de fin</span>
                <span className="text-white font-mono font-bold">07:00</span>
              </div>
              <div className="flex items-center justify-between p-3 bg-slate-900/60 rounded-lg">
                <span className="text-slate-300">Notificación suave</span>
                <span className="text-teal-400 font-bold">Activada</span>
              </div>
            </div>
            <button 
              onClick={() => markStepComplete(3)}
              className="mt-4 w-full py-3 bg-teal-500 hover:bg-teal-600 text-white font-bold rounded-xl transition-colors"
            >
              Aplicar Configuración
            </button>
          </div>
        </div>
      )
    },
    {
      id: 4,
      title: 'Reclama tu Primera Medalla',
      description: 'Completa tu primera acción y gana tu primera recompensa.',
      icon: <Award className="w-12 h-12" />,
      content: (
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 rounded-2xl p-6 border border-amber-500/20">
            <div className="text-center mb-4">
              <div className="text-6xl mb-2">🏅</div>
              <h4 className="text-xl font-bold text-white">Medalla de Bienvenida</h4>
            </div>
            <div className="space-y-3 text-slate-300">
              <p className="flex items-center justify-between">
                <span>XP Ganada</span>
                <span className="text-teal-400 font-bold">+100 XP</span>
              </p>
              <p className="flex items-center justify-between">
                <span>ByeBut Coins</span>
                <span className="text-orange-400 font-bold">+25 Coins</span>
              </p>
            </div>
            <button 
              onClick={() => markStepComplete(4)}
              className="mt-4 w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold rounded-xl transition-colors"
            >
              Reclamar Medalla
            </button>
          </div>
        </div>
      )
    },
    {
      id: 5,
      title: '¡Todo Listo!',
      description: 'Has completado la configuración inicial. ¡Comencemos!',
      icon: <CheckCircle className="w-12 h-12" />,
      content: (
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-teal-500/10 to-emerald-500/10 rounded-2xl p-6 border border-teal-500/20 text-center">
            <div className="text-6xl mb-4">🎉</div>
            <h4 className="text-xl font-bold text-white mb-3">¡Configuración Completada!</h4>
            <p className="text-slate-300 mb-6">
              Tu familia está lista para comenzar el viaje hacia un uso más saludable de la tecnología.
            </p>
            <div className="flex items-center justify-center gap-4 text-sm text-slate-400">
              <span className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-teal-400" />
                {completedSteps.size} pasos completados
              </span>
            </div>
          </div>
        </div>
      )
    }
  ];

  const markStepComplete = (stepId: number) => {
    setCompletedSteps(prev => new Set([...prev, stepId]));
  };

  const handleNext = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(prev => prev + 1);
    } else {
      handleComplete();
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    }
  };

  const handleComplete = () => {
    trackOnboardingCompleted();
    onComplete();
  };

  const handleSkip = () => {
    if (onSkip && isFeatureEnabled('onboardingSkipEnabled')) {
      onSkip();
    }
  };

  const currentStepData = steps[currentStep];
  const isLastStep = currentStep === steps.length - 1;
  const isStepCompleted = completedSteps.has(currentStepData.id);

  return (
    <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-900 rounded-3xl border border-slate-800 max-w-2xl w-full max-h-[90vh] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-teal-500 to-emerald-500 flex items-center justify-center text-white">
              {currentStepData.icon}
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">{currentStepData.title}</h2>
              <p className="text-sm text-slate-400">{currentStepData.description}</p>
            </div>
          </div>
          {isFeatureEnabled('onboardingSkipEnabled') && (
            <button
              onClick={handleSkip}
              className="text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          )}
        </div>

        {/* Progress Bar */}
        <div className="px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            {steps.map((step, index) => (
              <div
                key={step.id}
                className={`flex-1 h-1.5 rounded-full transition-colors ${
                  index <= currentStep 
                    ? 'bg-gradient-to-r from-teal-500 to-emerald-500' 
                    : 'bg-slate-700'
                }`}
              />
            ))}
          </div>
          <div className="mt-2 text-xs text-slate-400 text-right">
            Paso {currentStep + 1} de {steps.length}
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[60vh]">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              {currentStepData.content}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-6 border-t border-slate-800">
          <button
            onClick={handlePrevious}
            disabled={currentStep === 0}
            className="flex items-center gap-2 px-4 py-2 text-slate-400 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </button>

          <button
            onClick={handleNext}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-teal-500 via-teal-600 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-bold rounded-xl transition-all duration-300 shadow-lg shadow-teal-500/25"
          >
            {isLastStep ? (
              <>
                <span>Comenzar</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                Siguiente
                <ChevronRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
