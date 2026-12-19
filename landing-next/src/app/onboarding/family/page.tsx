'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, ChevronLeft } from 'lucide-react';
import { markOnboardingCompleted } from '@/lib/onboarding';
import { VerticalOnboardingBanner } from '@/components/onboarding/VerticalOnboardingBanner';

type Step = 'welcome' | 'devices' | 'rules' | 'features' | 'complete';

export default function FamilyOnboardingWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [onboardingData, setOnboardingData] = useState({
    priority: 'screen-time',
    devices: [] as string[],
    rules: {
      curfewTime: '21:00',
      screenTimeLimit: 2,
      contentFilter: 'basic',
    },
    features: {
      energyTracking: true,
      carbonFootprint: true,
      weeklyReports: true,
    },
  });

  const steps: Step[] = ['welcome', 'devices', 'rules', 'features', 'complete'];
  const currentStepIndex = steps.indexOf(currentStep);

  const validateStep = (step: Step): boolean => {
    setError(null);

    switch (step) {
      case 'welcome':
        if (!onboardingData.priority) {
          setError('Por favor selecciona una prioridad principal');
          return false;
        }
        return true;
      case 'devices':
        if (onboardingData.devices.length === 0) {
          setError('Por favor agrega al menos un dispositivo');
          return false;
        }
        return true;
      case 'rules':
        if (!onboardingData.rules.curfewTime) {
          setError('Por favor configura el horario de curfew');
          return false;
        }
        if (onboardingData.rules.screenTimeLimit < 1 || onboardingData.rules.screenTimeLimit > 12) {
          setError('El límite de tiempo debe estar entre 1 y 12 horas');
          return false;
        }
        return true;
      case 'features':
        return true;
      default:
        return true;
    }
  };

  const handleNext = () => {
    if (!validateStep(currentStep)) return;

    if (currentStepIndex < steps.length - 1) {
      setCurrentStep(steps[currentStepIndex + 1]);
    }
  };

  const handleBack = () => {
    setError(null);
    if (currentStepIndex > 0) {
      setCurrentStep(steps[currentStepIndex - 1]);
    }
  };

  const handleComplete = async () => {
    setError(null);
    setIsLoading(true);

    try {
      // Crear la cuenta familiar real — la consumen devices/challenges del dashboard
      const res = await fetch('/api/v1/dashboard/accounts', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_type: 'family',
          account_name: 'Mi familia',
          metadata: {
            priority: onboardingData.priority,
            device_count: onboardingData.devices.length,
            rules: onboardingData.rules,
            features: onboardingData.features,
          },
        }),
      });
      if (!res.ok) {
        setError('No se pudo crear la cuenta familiar. Intentá nuevamente.');
        setIsLoading(false);
        return;
      }
      await markOnboardingCompleted(onboardingData);
      router.push('/dashboard/family');
    } catch (err) {
      setError('Hubo un error al guardar la configuración. Por favor intenta nuevamente.');
      setIsLoading(false);
    }
  };

  const handleSkip = async () => {
    setIsLoading(true);
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/family');
  };

  return (
    <div data-vertical="family" className="chronos-wizard-shell py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <VerticalOnboardingBanner vertical="family" />
        {/* Progress Steps */}
        <div className="mb-8">
          <div
            className="flex items-center justify-between"
            role="navigation"
            aria-label="Progreso del onboarding"
          >
            {steps.map((step, index) => (
              <div key={step} className="flex items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
                    index <= currentStepIndex
                      ? 'bg-[var(--chronos-accent)] text-zinc-950 font-semibold'
                      : 'bg-slate-800/80 text-slate-400'
                  }`}
                  aria-current={index === currentStepIndex ? 'step' : undefined}
                >
                  {index < currentStepIndex ? (
                    <Check className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <span className="text-sm font-semibold">{index + 1}</span>
                  )}
                </div>
                {index < steps.length - 1 && (
                  <div
                    className={`w-16 h-1 mx-2 ${
                      index < currentStepIndex ? 'bg-[var(--chronos-accent)]' : 'bg-slate-800/80'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div
            className="mb-6 bg-red-500/100/10 border border-red-500/30 rounded-lg p-4"
            role="alert"
          >
            <div className="flex items-start">
              <svg
                className="w-6 h-6 text-red-300 mr-3 mt-0.5 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <div className="text-sm text-red-200">
                <span className="font-semibold">Error:</span> {error}
              </div>
            </div>
          </div>
        )}

        {/* Step Content */}
        <div
          key={currentStep}
          className="chronos-wizard-card chronos-stage-forward rounded-2xl p-6 sm:p-8"
        >
          {currentStep === 'welcome' && (
            <WelcomeStep data={onboardingData} setData={setOnboardingData} onNext={handleNext} />
          )}
          {currentStep === 'devices' && (
            <DevicesStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'rules' && (
            <RulesStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'features' && (
            <FeaturesStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'complete' && (
            <CompleteStep
              data={onboardingData}
              onComplete={handleComplete}
              onSkip={handleSkip}
              isLoading={isLoading}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function WelcomeStep({ data, setData, onNext }: { data: any; setData: any; onNext: () => void }) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Protege a tu familia digitalmente</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura ByeBut para controlar el tiempo de pantalla, filtrar contenido y ahorrar energía.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-slate-200 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            { value: 'screen-time', label: 'Tiempo de pantalla', desc: 'Controlar horas de uso' },
            { value: 'content', label: 'Contenido', desc: 'Filtrar apps y sitios' },
            { value: 'schedule', label: 'Horarios', desc: 'Curfew inteligente' },
            {
              value: 'energy',
              label: 'Ahorro energético',
              desc: 'Seguimiento de consumo y ahorro medido',
            },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setData({ ...data, priority: option.value })}
              className={`p-4 rounded-lg border-2 text-left transition-colors ${
                data.priority === option.value
                  ? 'border-indigo-600 bg-indigo-500/10'
                  : 'border-zinc-800 hover:border-zinc-700'
              }`}
            >
              <div className="font-semibold text-zinc-100">{option.label}</div>
              <div className="text-sm text-zinc-400">{option.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <button
        onClick={onNext}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 transition-colors"
      >
        Continuar
      </button>
    </div>
  );
}

function DevicesStep({
  data,
  setData,
  onNext,
  onBack,
}: {
  data: any;
  setData: any;
  onNext: () => void;
  onBack: () => void;
}) {
  const [newDevice, setNewDevice] = useState('');

  const addDevice = () => {
    if (newDevice.trim()) {
      setData({ ...data, devices: [...data.devices, newDevice.trim()] });
      setNewDevice('');
    }
  };

  const removeDevice = (index: number) => {
    setData({ ...data, devices: data.devices.filter((_: string, i: number) => i !== index) });
  };

  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Registra tus dispositivos</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Agrega las TVs, laptops y phones que quieres controlar.
      </p>

      <div className="mb-6">
        <div className="flex gap-2 mb-4">
          <input
            type="text"
            value={newDevice}
            onChange={(e) => setNewDevice(e.target.value)}
            placeholder="Ej: TV Sala, Laptop Juan, Phone Sofia"
            className="flex-1 px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
          <button
            onClick={addDevice}
            className="bg-[var(--chronos-accent)] text-zinc-950 font-semibold px-4 py-2 rounded-lg hover:bg-indigo-700"
          >
            Agregar
          </button>
        </div>

        <div className="space-y-2">
          {data.devices.map((device: string, index: number) => (
            <div
              key={index}
              className="flex items-center justify-between bg-zinc-950 p-3 rounded-lg"
            >
              <span className="text-zinc-100">{device}</span>
              <button
                onClick={() => removeDevice(index)}
                className="text-red-300 hover:text-red-300"
              >
                Eliminar
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-4">
        <button
          onClick={onBack}
          className="flex-1 bg-slate-800 text-slate-200 py-3 rounded-lg font-semibold hover:bg-slate-700 transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 transition-colors"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function RulesStep({
  data,
  setData,
  onNext,
  onBack,
}: {
  data: any;
  setData: any;
  onNext: () => void;
  onBack: () => void;
}) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura las reglas</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Define horarios, límites de tiempo y filtrado de contenido.
      </p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-curfew-hora-de-apagado"
          >
            Curfew (hora de apagado)
          </label>
          <input
            id="fld-curfew-hora-de-apagado"
            type="time"
            value={data.rules.curfewTime}
            onChange={(e) =>
              setData({ ...data, rules: { ...data.rules, curfewTime: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-limite-de-tiempo-de-pantalla-h"
          >
            Límite de tiempo de pantalla (horas/día)
          </label>
          <input
            id="fld-limite-de-tiempo-de-pantalla-h"
            type="number"
            value={data.rules.screenTimeLimit}
            onChange={(e) =>
              setData({
                ...data,
                rules: { ...data.rules, screenTimeLimit: parseInt(e.target.value) },
              })
            }
            min="1"
            max="12"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-nivel-de-filtrado-de-contenido"
          >
            Nivel de filtrado de contenido
          </label>
          <select
            id="fld-nivel-de-filtrado-de-contenido"
            value={data.rules.contentFilter}
            onChange={(e) =>
              setData({ ...data, rules: { ...data.rules, contentFilter: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="basic">Básico (bloqueo por categoría)</option>
            <option value="advanced">Avanzado (bloqueo por sitio/app específico)</option>
          </select>
        </div>
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-slate-800 text-slate-200 py-3 rounded-lg font-semibold hover:bg-slate-700 transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 transition-colors"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function FeaturesStep({
  data,
  setData,
  onNext,
  onBack,
}: {
  data: any;
  setData: any;
  onNext: () => void;
  onBack: () => void;
}) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Habilita features adicionales</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Activa tracking de energía, huella de carbono y reportes.
      </p>

      <div className="space-y-4">
        {[
          {
            key: 'energyTracking',
            label: 'Energy Tracking',
            desc: 'Seguimiento de consumo y ahorro medido',
          },
          {
            key: 'carbonFootprint',
            label: 'Carbon Footprint',
            desc: 'Certificado de carbon neutrality',
          },
          {
            key: 'weeklyReports',
            label: 'Weekly Reports',
            desc: 'Reportes semanales de wellbeing',
          },
        ].map((feature) => (
          <div
            key={feature.key}
            className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg"
          >
            <div>
              <div className="font-semibold text-zinc-100">{feature.label}</div>
              <div className="text-sm text-zinc-400">{feature.desc}</div>
            </div>
            <button
              onClick={() =>
                setData({
                  ...data,
                  features: { ...data.features, [feature.key]: !data.features[feature.key] },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${
                data.features[feature.key] ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'
              }`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${
                  data.features[feature.key] ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-slate-800 text-slate-200 py-3 rounded-lg font-semibold hover:bg-slate-700 transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 transition-colors"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function CompleteStep({
  data,
  onComplete,
  onSkip,
  isLoading,
}: {
  data: any;
  onComplete: () => void;
  onSkip?: () => void;
  isLoading: boolean;
}) {
  return (
    <div>
      <div className="text-center mb-8">
        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-emerald-300" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-100 mb-4">¡Configuración Completada!</h1>
        <p className="text-lg text-zinc-400">
          Tu familia está protegida. Ya puedes comenzar a usar ByeBut.
        </p>
      </div>

      <div className="bg-zinc-950 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Resumen de Configuración</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Prioridad:</span>
            <span className="text-zinc-100 font-medium">{data.priority}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Dispositivos:</span>
            <span className="text-zinc-100 font-medium">{data.devices.length}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Curfew:</span>
            <span className="text-zinc-100 font-medium">{data.rules.curfewTime}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Límite de tiempo:</span>
            <span className="text-zinc-100 font-medium">{data.rules.screenTimeLimit}h/día</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Filtrado:</span>
            <span className="text-zinc-100 font-medium">{data.rules.contentFilter}</span>
          </div>
        </div>
      </div>

      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4 mb-8">
        <div className="flex items-start">
          <svg
            className="w-6 h-6 text-emerald-300 mr-3 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <div className="text-sm text-emerald-200">
            <strong>Trial activado:</strong> Tienes 7 días gratis de ByeBut Premium. Después de 7
            días, tu suscripción se convertirá automáticamente a Basic ($6.99/mes).
          </div>
        </div>
      </div>

      <button
        onClick={onComplete}
        disabled={isLoading}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
        aria-busy={isLoading}
      >
        {isLoading ? (
          <>
            <svg
              className="animate-spin h-5 w-5 text-white"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              ></circle>
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              ></path>
            </svg>
            Guardando configuración...
          </>
        ) : (
          'Ir al Dashboard Familiar'
        )}
      </button>
      {onSkip && (
        <button
          onClick={onSkip}
          disabled={isLoading}
          className="mt-3 w-full text-sm text-zinc-400 hover:text-zinc-200 transition-colors disabled:opacity-50"
        >
          Omitir por ahora — ir al dashboard
        </button>
      )}
    </div>
  );
}
