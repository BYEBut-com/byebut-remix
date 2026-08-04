import { useState } from 'react';
import { Smartphone, ArrowRight, Shield, Check, ChevronRight, ChevronDown, Sparkles } from 'lucide-react';
import NativeSetupGuide from './NativeSetupGuide';

interface ChildOnboardingProps {
  deviceName?: string;
  platform?: 'ios' | 'android';
  onComplete?: () => void;
  onSkip?: () => void;
}

export default function ChildOnboarding({ 
  deviceName = 'Mi Dispositivo', 
  platform = 'ios',
  onComplete,
  onSkip 
}: ChildOnboardingProps) {
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [nativeSetupComplete, setNativeSetupComplete] = useState(false);

  const handleStep1Next = () => {
    setCurrentStep(2);
  };

  const handleStep2Next = () => {
    setCurrentStep(3);
  };

  const handleNativeSetupComplete = () => {
    setNativeSetupComplete(true);
    setCurrentStep(3);
  };

  const handleFinalComplete = () => {
    if (onComplete) onComplete();
  };

  return (
    <div className="min-h-screen bg-slate-900 p-6">
      <div className="max-w-2xl mx-auto">
        {/* Progress Bar */}
        <div className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 px-6 py-4 mb-8">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Paso {currentStep} de 3
            </span>
            {onSkip && (
              <button 
                onClick={onSkip}
                className="text-xs text-slate-500 hover:text-white transition-colors"
              >
                Saltar
              </button>
            )}
          </div>
          <div className="flex gap-2">
            {[1, 2, 3].map((step) => (
              <div
                key={step}
                className={`flex-1 h-1.5 rounded-full transition-all ${
                  step <= currentStep ? 'bg-teal-500' : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Content */}
        {currentStep === 1 && (
          <Step1Welcome 
            deviceName={deviceName} 
            onNext={handleStep1Next} 
          />
        )}
        
        {currentStep === 2 && (
          <Step2NativeSetup 
            platform={platform}
            onComplete={handleNativeSetupComplete}
            onSkip={handleStep2Next}
          />
        )}
        
        {currentStep === 3 && (
          <Step3Complete 
            nativeSetupComplete={nativeSetupComplete}
            onComplete={handleFinalComplete}
          />
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 1: WELCOME
   ========================================================================== */

function Step1Welcome({ deviceName, onNext }: { deviceName: string; onNext: () => void }) {
  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-teal-500/10 text-teal-400 text-xs font-bold rounded-full border border-teal-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>¡Bienvenido!</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Vamos a configurar {deviceName}
        </h1>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          Tu papá/mamá quiere ayudarte a tener un equilibrio saludable con la tecnología. 
          Vamos a configurar algunas cosas para que funcione mejor.
        </p>
      </div>

      {/* Illustration */}
      <div className="flex justify-center py-8">
        <div className="w-32 h-32 rounded-full bg-gradient-to-br from-teal-500/20 to-blue-500/20 border-2 border-teal-500/30 flex items-center justify-center">
          <Smartphone className="w-16 h-16 text-teal-400" />
        </div>
      </div>

      {/* Info Box */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <div className="flex gap-4">
          <Shield className="w-6 h-6 text-teal-400 flex-shrink-0" />
          <div>
            <h3 className="font-bold text-white mb-2">¿Qué vamos a hacer?</h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li className="flex items-start gap-2">
                <span className="text-teal-400 mt-1">•</span>
                <span>Configurar la app de ByeBut en tu dispositivo</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-teal-400 mt-1">•</span>
                <span>Ajustar la configuración nativa de tu sistema para más protección</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-teal-400 mt-1">•</span>
                <span>Explicarte cómo funciona todo</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="flex justify-center pt-4">
        <button
          onClick={onNext}
          className="px-8 py-4 bg-gradient-to-r from-teal-500 to-blue-500 hover:from-teal-600 hover:to-blue-600 text-white font-bold rounded-2xl shadow-xl shadow-teal-500/20 hover:shadow-teal-500/30 transition-all flex items-center gap-2 cursor-pointer"
        >
          Comenzar configuración
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 2: NATIVE SETUP
   ========================================================================== */

function Step2NativeSetup({ 
  platform, 
  onComplete, 
  onSkip 
}: { 
  platform: 'ios' | 'android';
  onComplete: () => void;
  onSkip: () => void;
}) {
  const [showGuide, setShowGuide] = useState(false);

  if (showGuide) {
    return (
      <div>
        <button
          onClick={() => setShowGuide(false)}
          className="mb-4 text-sm text-slate-400 hover:text-white flex items-center gap-2"
        >
          <ChevronRight className="w-4 h-4 rotate-180" />
          Volver
        </button>
        <NativeSetupGuide 
          platform={platform} 
          onComplete={onComplete}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-teal-500/10 text-teal-400 text-xs font-bold rounded-full border border-teal-500/20 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Paso 2</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Configuración Nativa del Sistema
        </h1>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          Para máxima protección, vamos a configurar el control parental que viene con tu dispositivo.
        </p>
      </div>

      {/* Platform Info */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <div className="flex items-center gap-4 mb-4">
          <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${
            platform === 'ios' ? 'bg-blue-500/20' : 'bg-green-500/20'
          }`}>
            <Smartphone className={`w-6 h-6 ${platform === 'ios' ? 'text-blue-400' : 'text-green-400'}`} />
          </div>
          <div>
            <h3 className="font-bold text-white">
              {platform === 'ios' ? 'iOS / iPhone' : 'Android'}
            </h3>
            <p className="text-sm text-slate-400">
              {platform === 'ios' 
                ? 'Vamos a configurar Screen Time de Apple' 
                : 'Vamos a configurar Digital Wellbeing de Google'}
            </p>
          </div>
        </div>
      </div>

      {/* Why This Matters */}
      <div className="bg-teal-500/10 border border-teal-500/30 rounded-xl p-6">
        <div className="flex gap-4">
          <Shield className="w-6 h-6 text-teal-400 flex-shrink-0 mt-1" />
          <div>
            <h3 className="font-bold text-teal-200 mb-2">¿Por qué es importante?</h3>
            <p className="text-sm text-teal-300/80 leading-relaxed">
              La configuración nativa complementa la app de ByeBut. Mientras ByeBut monitorea 
              y alerta a tus padres, el control nativo asegura que las reglas se cumplan incluso 
              si la app se cierra. Es como tener doble protección.
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="space-y-4">
        <button
          onClick={() => setShowGuide(true)}
          className="w-full p-4 bg-gradient-to-r from-teal-500 to-blue-500 hover:from-teal-600 hover:to-blue-600 text-white font-bold rounded-xl shadow-lg shadow-teal-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <Shield className="w-5 h-5" />
          Ver Guía de Configuración
          <ArrowRight className="w-5 h-5" />
        </button>
        
        <button
          onClick={onSkip}
          className="w-full p-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold rounded-xl transition-all cursor-pointer"
        >
          Saltar este paso (lo hago después)
        </button>
      </div>
    </div>
  );
}

/* ==========================================================================
   STEP 3: COMPLETE
   ========================================================================== */

function Step3Complete({ 
  nativeSetupComplete, 
  onComplete 
}: { 
  nativeSetupComplete: boolean;
  onComplete: () => void;
}) {
  return (
    <div className="space-y-8">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-emerald-500/10 text-emerald-400 text-xs font-bold rounded-full border border-emerald-500/20 uppercase tracking-wider">
          <Check className="w-3.5 h-3.5" />
          <span>¡Listo!</span>
        </div>
        <h1 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Configuración Completada
        </h1>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          Tu dispositivo está listo para usar ByeBut con protección máxima.
        </p>
      </div>

      {/* Success Icon */}
      <div className="flex justify-center py-8">
        <div className="w-32 h-32 rounded-full bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border-2 border-emerald-500/30 flex items-center justify-center">
          <Check className="w-16 h-16 text-emerald-400" />
        </div>
      </div>

      {/* Summary */}
      <div className="space-y-4">
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <Check className="w-5 h-5 text-emerald-400" />
            <span className="text-white">App de ByeBut configurada</span>
          </div>
        </div>
        
        {nativeSetupComplete && (
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
            <div className="flex items-center gap-3">
              <Check className="w-5 h-5 text-emerald-400" />
              <span className="text-white">Configuración nativa del sistema completada</span>
            </div>
          </div>
        )}
        
        {!nativeSetupComplete && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4">
            <div className="flex items-center gap-3">
              <span className="text-amber-400">⚠️</span>
              <span className="text-amber-200 text-sm">
                Recuerda completar la configuración nativa más tarde para máxima protección
              </span>
            </div>
          </div>
        )}
      </div>

      {/* What's Next */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <h3 className="font-bold text-white mb-4">¿Qué sigue?</h3>
        <ul className="space-y-3 text-sm text-slate-300">
          <li className="flex items-start gap-2">
            <span className="text-teal-400 mt-1">•</span>
            <span>La app de ByeBut monitoreará tu tiempo de pantalla</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-teal-400 mt-1">•</span>
            <span>Tus padres recibirán alertas si hay problemas de conexión</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-teal-400 mt-1">•</span>
            <span>El control nativo asegurará que las reglas se cumplan</span>
          </li>
        </ul>
      </div>

      <div className="flex justify-center pt-4">
        <button
          onClick={onComplete}
          className="px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-2xl shadow-xl shadow-emerald-500/20 hover:shadow-emerald-500/30 transition-all flex items-center gap-2 cursor-pointer"
        >
          Comenzar a Usar
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}