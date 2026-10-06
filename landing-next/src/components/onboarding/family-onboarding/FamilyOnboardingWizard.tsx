'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, CheckCircle, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { useAuthStore } from '@/contexts/auth-store';
import { parentalConsentApi } from '@/lib/api';

import OnboardingPaywall from '@/components/onboarding/OnboardingPaywall';
import GlobalUniversalCheckoutModal from '@/components/payment/GlobalUniversalCheckoutModal';

// Pasos del onboarding
type OnboardingStep =
  'welcome' | 'device-setup' | 'rules-setup' | 'child-setup' | 'tutorial' | 'upgrade' | 'complete';

interface OnboardingData {
  step: OnboardingStep;
  familyName: string;
  deviceCode: string;
  deviceConnected: boolean;
  parentalConsentRequested: boolean;
  basicRules: {
    curfewEnabled: boolean;
    curfewTime: string;
    appLimitsEnabled: boolean;
  };
  childProfile: {
    name: string;
    age: number;
    deviceType: string;
  };
}

export default function FamilyOnboardingWizard() {
  const router = useRouter();
  const { user, updateUserProfile } = useAuthStore();
  const [currentStep, setCurrentStep] = useState<OnboardingStep>('welcome');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<'monthly' | 'annual' | 'lifetime'>('annual');
  const [onboardingData, setOnboardingData] = useState<OnboardingData>({
    step: 'welcome',
    familyName: '',
    deviceCode: '',
    deviceConnected: false,
    parentalConsentRequested: false,
    basicRules: {
      curfewEnabled: true,
      curfewTime: '21:00',
      appLimitsEnabled: true,
    },
    childProfile: {
      name: '',
      age: 8,
      deviceType: 'android',
    },
  });

  const steps: { id: OnboardingStep; title: string; description: string }[] = [
    { id: 'welcome', title: 'Bienvenida', description: 'Configura tu familia' },
    { id: 'device-setup', title: 'Dispositivo', description: 'Conecta el primer dispositivo' },
    { id: 'rules-setup', title: 'Reglas', description: 'Establece límites básicos' },
    { id: 'child-setup', title: 'Perfil', description: 'Añade el primer hijo' },
    { id: 'tutorial', title: 'Tutorial', description: 'Aprende a usar el dashboard' },
    { id: 'upgrade', title: 'Plan', description: 'Protección sin límites' },
  ];

  const currentStepIndex = steps.findIndex((s) => s.id === currentStep);

  const [consentError, setConsentError] = useState<string | null>(null);
  const [consentSubmitting, setConsentSubmitting] = useState(false);

  const handleNext = async () => {
    if (currentStep === 'welcome' && !onboardingData.parentalConsentRequested) {
      setConsentError('Confirmá que sos padre, madre o tutor legal para continuar.');
      return;
    }

    if (currentStep === 'welcome') {
      if (!user?.email) {
        setConsentError(
          'Necesitamos una cuenta de adulto activa para registrar el consentimiento.'
        );
        return;
      }

      setConsentSubmitting(true);
      setConsentError(null);
      const parentName = user.user_metadata?.displayName || user.email.split('@')[0];
      const response = await parentalConsentApi.request(user.email, parentName);
      setConsentSubmitting(false);

      if (response.error) {
        setConsentError(
          'No pudimos registrar la solicitud de consentimiento. Revisá tu conexión e intentá nuevamente.'
        );
        return;
      }

      setOnboardingData((prev) => ({ ...prev, parentalConsentRequested: true }));
    }

    const nextStep = steps[currentStepIndex + 1]?.id;
    if (nextStep) {
      setCurrentStep(nextStep);
      setOnboardingData((prev) => ({ ...prev, step: nextStep }));
    }
  };

  const handleBack = () => {
    const prevStep = steps[currentStepIndex - 1]?.id;
    if (prevStep) {
      setCurrentStep(prevStep);
      setOnboardingData((prev) => ({ ...prev, step: prevStep }));
    }
  };

  const handleSkip = async () => {
    try {
      await updateUserProfile({
        onboarding_completed: true,
        family_name: onboardingData.familyName || 'Mi Familia',
      });
      router.push('/dashboard');
    } catch (error) {
      console.error('Error skipping onboarding:', error);
    }
  };

  const handleComplete = async () => {
    try {
      await updateUserProfile({
        onboarding_completed: true,
        family_name: onboardingData.familyName || 'Mi Familia',
        family_setup_completed: true,
      });
      setCurrentStep('complete');

      // Redirect after celebration
      setTimeout(() => {
        router.push('/dashboard');
      }, 3000);
    } catch (error) {
      console.error('Error completing onboarding:', error);
    }
  };

  if (currentStep === 'complete') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-emerald-50 to-teal-100 dark:from-emerald-900/20 dark:to-teal-900/20 p-4">
        <div className="w-full max-w-md text-center">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-8">
            <div className="flex justify-center mb-6">
              <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-900/30 rounded-full flex items-center justify-center animate-bounce">
                <CheckCircle className="w-10 h-10 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-2">¡Todo listo!</h2>
            <p className="text-slate-600 dark:text-slate-400 mb-6">
              Tu familia está configurada y lista para usar ByeBut.
            </p>
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircle className="w-4 h-4" />
                <span>Familia configurada</span>
              </div>
              <div className="flex items-center justify-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircle className="w-4 h-4" />
                <span>Dispositivo conectado</span>
              </div>
              <div className="flex items-center justify-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircle className="w-4 h-4" />
                <span>Reglas establecidas</span>
              </div>
              <div className="flex items-center justify-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
                <CheckCircle className="w-4 h-4" />
                <span>Perfil creado</span>
              </div>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-500 mt-6">
              Redirigiendo al dashboard...
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      {/* Header con progreso */}
      <div className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={handleSkip}
              className="text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Saltar onboarding
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Paso {currentStepIndex + 1} de {steps.length}
              </span>
              <button
                onClick={() => router.push('/dashboard')}
                className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="flex items-center gap-2">
            {steps.map((step, index) => (
              <div key={step.id} className="flex-1">
                <div className="h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      index <= currentStepIndex
                        ? 'bg-emerald-500'
                        : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                    style={{ width: index <= currentStepIndex ? '100%' : '0%' }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Step titles */}
          <div className="flex justify-between mt-2">
            {steps.map((step, index) => (
              <div key={step.id} className="flex-1 text-center">
                <p
                  className={`text-xs font-medium transition-colors ${
                    index === currentStepIndex
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : index < currentStepIndex
                        ? 'text-slate-500'
                        : 'text-slate-400'
                  }`}
                >
                  {step.title}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Contenido principal */}
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl p-8">
          {currentStep === 'welcome' && (
            <WelcomeStep
              data={onboardingData}
              onUpdate={setOnboardingData}
              onNext={handleNext}
              consentError={consentError}
              consentSubmitting={consentSubmitting}
            />
          )}
          {currentStep === 'device-setup' && (
            <DeviceSetupStep
              data={onboardingData}
              onUpdate={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'rules-setup' && (
            <RulesSetupStep
              data={onboardingData}
              onUpdate={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'child-setup' && (
            <ChildSetupStep
              data={onboardingData}
              onUpdate={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'tutorial' && <TutorialStep onNext={handleNext} onBack={handleBack} />}
          {currentStep === 'upgrade' && (
            <OnboardingPaywall
              onUpgrade={(plan) => {
                setCheckoutPlan(plan);
                setIsCheckoutOpen(true);
              }}
              onSkip={handleComplete}
            />
          )}
        </div>
      </div>

      <GlobalUniversalCheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => {
          setIsCheckoutOpen(false);
          handleComplete();
        }}
        userEmail={user?.email || undefined}
        defaultPlan={checkoutPlan}
      />
    </div>
  );
}

// Componentes de cada paso (se implementarán en archivos separados)
function WelcomeStep({ data, onUpdate, onNext, consentError, consentSubmitting }: any) {
  return (
    <div className="text-center">
      <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">
        ¡Bienvenido a ByeBut!
      </h2>
      <p className="text-slate-600 dark:text-slate-400 mb-8">
        Vamos a configurar tu cuenta familiar en unos pocos pasos.
      </p>
      <div className="mb-8">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 text-left">
          Nombre de tu familia
        </label>
        <input
          type="text"
          value={data.familyName}
          onChange={(e) => onUpdate({ ...data, familyName: e.target.value })}
          placeholder="Ej: Familia Pérez"
          className="w-full px-4 py-3 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white"
        />
      </div>
      <label className="mb-6 flex items-start gap-3 text-left text-sm text-slate-600 dark:text-slate-400">
        <input
          type="checkbox"
          checked={data.parentalConsentRequested}
          onChange={(e) => onUpdate({ ...data, parentalConsentRequested: e.target.checked })}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
        />
        <span>
          Soy padre, madre o tutor legal y solicito registrar el consentimiento parental para
          configurar la cuenta familiar.
        </span>
      </label>
      {consentError && (
        <p role="alert" className="mb-4 text-sm text-red-600 dark:text-red-400">
          {consentError}
        </p>
      )}
      <Button onClick={onNext} className="w-full">
        {consentSubmitting ? 'Registrando...' : 'Comenzar'}
        <ChevronRight className="w-4 h-4 ml-2" />
      </Button>
    </div>
  );
}

function DeviceSetupStep({ data, onUpdate, onNext, onBack }: any) {
  return (
    <div>
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-4">
        Conecta tu primer dispositivo
      </h2>
      <p className="text-slate-600 dark:text-slate-400 mb-6">
        Ingresa el código de 6 caracteres que aparece en el dispositivo de tu hijo.
      </p>
      <div className="mb-6">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
          Código de registro
        </label>
        <input
          type="text"
          value={data.deviceCode}
          onChange={(e) => onUpdate({ ...data, deviceCode: e.target.value })}
          placeholder="ABC123"
          maxLength={6}
          className="w-full px-4 py-3 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-center text-2xl tracking-widest uppercase"
        />
      </div>
      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} className="flex-1">
          <ChevronLeft className="w-4 h-4 mr-2" />
          Atrás
        </Button>
        <Button onClick={onNext} className="flex-1">
          Conectar
          <ChevronRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}

function RulesSetupStep({ data, onUpdate, onNext, onBack }: any) {
  return (
    <div>
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-4">
        Configura reglas básicas
      </h2>
      <p className="text-slate-600 dark:text-slate-400 mb-6">
        Establece límites iniciales. Podrás ajustarlos más tarde.
      </p>

      <div className="space-y-6 mb-6">
        <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-700 rounded-lg">
          <div>
            <h3 className="font-medium text-slate-900 dark:text-white">Horario de descanso</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">Limita el uso nocturno</p>
          </div>
          <input
            type="time"
            value={data.basicRules.curfewTime}
            onChange={(e) =>
              onUpdate({
                ...data,
                basicRules: { ...data.basicRules, curfewTime: e.target.value },
              })
            }
            className="px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex items-center justify-between p-4 border border-slate-200 dark:border-slate-700 rounded-lg">
          <div>
            <h3 className="font-medium text-slate-900 dark:text-white">Límites de aplicaciones</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">Controla el tiempo por app</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={data.basicRules.appLimitsEnabled}
              onChange={(e) =>
                onUpdate({
                  ...data,
                  basicRules: { ...data.basicRules, appLimitsEnabled: e.target.checked },
                })
              }
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-emerald-300 dark:peer-focus:ring-emerald-800 rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-emerald-600"></div>
          </label>
        </div>
      </div>

      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} className="flex-1">
          <ChevronLeft className="w-4 h-4 mr-2" />
          Atrás
        </Button>
        <Button onClick={onNext} className="flex-1">
          Siguiente
          <ChevronRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}

function ChildSetupStep({ data, onUpdate, onNext, onBack }: any) {
  return (
    <div>
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-4">
        Añade el primer perfil
      </h2>
      <p className="text-slate-600 dark:text-slate-400 mb-6">
        Crea el perfil de tu hijo para aplicar las reglas.
      </p>

      <div className="space-y-4 mb-6">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Nombre
          </label>
          <input
            type="text"
            value={data.childProfile.name}
            onChange={(e) =>
              onUpdate({
                ...data,
                childProfile: { ...data.childProfile, name: e.target.value },
              })
            }
            placeholder="Nombre de tu hijo"
            className="w-full px-4 py-3 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Edad
          </label>
          <input
            type="number"
            value={data.childProfile.age}
            onChange={(e) =>
              onUpdate({
                ...data,
                childProfile: { ...data.childProfile, age: parseInt(e.target.value) },
              })
            }
            min="3"
            max="18"
            className="w-full px-4 py-3 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
            Tipo de dispositivo
          </label>
          <select
            value={data.childProfile.deviceType}
            onChange={(e) =>
              onUpdate({
                ...data,
                childProfile: { ...data.childProfile, deviceType: e.target.value },
              })
            }
            className="w-full px-4 py-3 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white"
          >
            <option value="android">Android</option>
            <option value="ios">iOS (iPhone/iPad)</option>
            <option value="desktop">Computadora</option>
          </select>
        </div>
      </div>

      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} className="flex-1">
          <ChevronLeft className="w-4 h-4 mr-2" />
          Atrás
        </Button>
        <Button onClick={onNext} className="flex-1">
          Crear perfil
          <ChevronRight className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}

function TutorialStep({ onNext, onBack }: any) {
  const tutorialSteps = [
    {
      icon: '📱',
      title: 'Monitorea en tiempo real',
      description: 'Ve el tiempo de pantalla y actividad de tus hijos al instante.',
    },
    {
      icon: '⏰',
      title: 'Establece límites',
      description: 'Configura horarios, tiempos de uso y reglas por aplicación.',
    },
    {
      icon: '🔒',
      title: 'Control parental',
      description: 'Pausa internet o bloquea aplicaciones cuando sea necesario.',
    },
    {
      icon: '📊',
      title: 'Analiza el uso',
      description: 'Obtén reportes detallados sobre los hábitos digitales.',
    },
  ];

  return (
    <div>
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-4">
        Así funciona ByeBut
      </h2>
      <p className="text-slate-600 dark:text-slate-400 mb-6">
        Conoce las principales funciones en menos de 1 minuto.
      </p>

      <div className="grid grid-cols-2 gap-4 mb-6">
        {tutorialSteps.map((step, index) => (
          <div
            key={index}
            className="p-4 border border-slate-200 dark:border-slate-700 rounded-lg text-center"
          >
            <div className="text-3xl mb-2">{step.icon}</div>
            <h3 className="font-medium text-slate-900 dark:text-white mb-1">{step.title}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">{step.description}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} className="flex-1">
          <ChevronLeft className="w-4 h-4 mr-2" />
          Atrás
        </Button>
        <Button onClick={onNext} className="flex-1">
          Comenzar a usar
          <CheckCircle className="w-4 h-4 ml-2" />
        </Button>
      </div>
    </div>
  );
}
