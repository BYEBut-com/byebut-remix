import { useState } from 'react';
import { HelpCircle, ArrowRight, ArrowLeft, X, Sparkles, CheckCircle2, Shield, Lock, FileText, Globe } from 'lucide-react';
import confetti from 'canvas-confetti';

interface Step {
  id: string;
  title: string;
  targetSelector: string;
  badge: string;
  description: string;
  icon: any;
  actionText?: string;
}

export default function GuidedSetupTourOverlay() {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);

  const steps: Step[] = [
    {
      id: 'step_policy',
      title: '1. Creador de Políticas Ocupacionales (Policy Builder)',
      targetSelector: '#backend-architecture-blueprint',
      badge: 'Compliance Legal',
      description: 'Configure de forma automática los límites de pantalla diarios, pausas posturales y desconexión nocturna según las leyes de Francia (Art. L. 2242-17), LATAM y España (Art. 88 LOPDGDD).',
      icon: FileText
    },
    {
      id: 'step_sso',
      title: '2. Configuración SSO & Zero Trust (SAML 2.0 / SCIM)',
      targetSelector: '#sso-configuration-module',
      badge: 'Seguridad B2B',
      description: 'Conecte Okta, Microsoft Entra ID (Azure AD) o Google Workspace con un solo clic. Active el aprovisionamiento de empleados SCIM v2.0 para sincronizar bajas instantáneas.',
      icon: Lock
    },
    {
      id: 'step_heatmap',
      title: '3. Mapa de Cumplimiento Global & Calificación Legal',
      targetSelector: '#global-compliance-heatmap',
      badge: 'Gobernanza HQ',
      description: 'Evalúe visualmente la preparación de cada filial global (LATAM HQ, Europa, EE.UU.) ante auditorías gubernamentales y leyes de teletrabajo.',
      icon: Globe
    },
    {
      id: 'step_burnout',
      title: '4. Motor Predictivo de Riesgo de Burnout',
      targetSelector: '#predictive-burnout-risk-panel',
      badge: 'Salud Digital',
      description: 'Reciba alertas tempranas basadas en fatiga por sobrecarga de mensajes nocturnos y reuniones back-to-back para desplegar protocolos preventivos de salud.',
      icon: Shield
    }
  ];

  const currentStep = steps[currentStepIndex];

  const handleNext = () => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStepIndex(prev => prev + 1);
    } else {
      setIsOpen(false);
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.7 } });
    }
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(prev => prev - 1);
    }
  };

  return (
    <>
      {/* Floating Tour Launch Button */}
      <button
        onClick={() => {
          setIsOpen(true);
          setCurrentStepIndex(0);
        }}
        className="fixed bottom-6 right-6 z-40 px-4 py-3 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-mono text-xs font-black rounded-2xl shadow-xl shadow-orange-500/25 transition-all cursor-pointer flex items-center gap-2 hover:scale-105 active:scale-95"
        id="guided-tour-launcher-btn"
      >
        <Sparkles className="w-4 h-4 text-amber-200 animate-spin" />
        <span>Tour Guiado Enterprise</span>
      </button>

      {/* Guided Setup Modal / Overlay */}
      {isOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white p-7 rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl space-y-5 animate-scaleUp text-left">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="p-2 bg-orange-100 text-orange-600 rounded-xl">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-sm font-black font-display text-slate-900">
                    Onboarding Enterprise: Tour de Configuración
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400 font-bold">
                    Paso {currentStepIndex + 1} de {steps.length}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step Card Content */}
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-900">
                  {currentStep.badge}
                </span>

                <currentStep.icon className="w-5 h-5 text-slate-700" />
              </div>

              <h4 className="text-base font-black font-display text-slate-900">
                {currentStep.title}
              </h4>

              <p className="text-xs text-slate-600 font-sans leading-relaxed">
                {currentStep.description}
              </p>
            </div>

            {/* Step Progress Dots */}
            <div className="flex items-center justify-center gap-2 py-1">
              {steps.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentStepIndex(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    currentStepIndex === idx ? 'w-8 bg-orange-500' : 'w-2 bg-slate-200'
                  }`}
                />
              ))}
            </div>

            {/* Navigation Action Buttons */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs font-mono">
              <button
                onClick={handlePrev}
                disabled={currentStepIndex === 0}
                className="px-3.5 py-2 text-slate-600 disabled:opacity-30 hover:bg-slate-100 rounded-xl cursor-pointer flex items-center gap-1.5 font-bold"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Anterior
              </button>

              <button
                onClick={handleNext}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-950 text-white font-bold rounded-xl shadow-md cursor-pointer flex items-center gap-2"
              >
                {currentStepIndex === steps.length - 1 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    Finalizar Tour
                  </>
                ) : (
                  <>
                    Siguiente
                    <ArrowRight className="w-3.5 h-3.5 text-orange-400" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
