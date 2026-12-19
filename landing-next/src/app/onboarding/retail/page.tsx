'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { markOnboardingCompleted } from '@/lib/onboarding';
import { VerticalOnboardingBanner } from '@/components/onboarding/VerticalOnboardingBanner';

type Step = 'welcome' | 'store' | 'staffPolicies' | 'energyTracking' | 'features' | 'complete';

interface RetailOnboardingData {
  priority: string;
  store: {
    name: string;
    staff: number;
    storeSize: number;
    operatingHours: string;
  };
  staffPolicies: {
    devicePolicies: boolean;
    breakScreenTime: number;
    wellnessProgram: boolean;
  };
  energyTracking: {
    deviceEnrollment: boolean;
    meterIntegration: boolean;
    baselineCalibration: boolean;
  };
  features: {
    staffProductivity: boolean;
    energyTracking: boolean;
    esgReporting: boolean;
    customerExperience: boolean;
  };
}

interface RetailStepProps {
  data: RetailOnboardingData;
  setData: (data: RetailOnboardingData) => void;
  onNext: () => void;
  onBack?: () => void;
}

export default function RetailOnboardingWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [onboardingData, setOnboardingData] = useState<RetailOnboardingData>({
    priority: 'productivity',
    store: { name: '', staff: 50, storeSize: 10000, operatingHours: '9-21' },
    staffPolicies: { devicePolicies: true, breakScreenTime: 15, wellnessProgram: true },
    energyTracking: { deviceEnrollment: true, meterIntegration: true, baselineCalibration: true },
    features: {
      staffProductivity: true,
      energyTracking: true,
      esgReporting: true,
      customerExperience: true,
    },
  });

  const steps: Step[] = [
    'welcome',
    'store',
    'staffPolicies',
    'energyTracking',
    'features',
    'complete',
  ];
  const currentStepIndex = steps.indexOf(currentStep);

  const handleSetData = (data: RetailOnboardingData) => {
    setOnboardingData(data);
  };

  const handleNext = () => {
    if (currentStepIndex < steps.length - 1) setCurrentStep(steps[currentStepIndex + 1]);
  };
  const handleBack = () => {
    if (currentStepIndex > 0) setCurrentStep(steps[currentStepIndex - 1]);
  };
  const handleComplete = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/retail');
  };
  const handleSkip = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/retail');
  };

  return (
    <div data-vertical="retail" className="chronos-wizard-shell py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <VerticalOnboardingBanner vertical="retail" />
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => (
              <div key={step} className="flex items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${index <= currentStepIndex ? 'bg-[var(--chronos-accent)] text-zinc-950 font-semibold' : 'bg-slate-800/80 text-slate-400'}`}
                >
                  {index < currentStepIndex ? (
                    <Check className="w-5 h-5" />
                  ) : (
                    <span className="text-sm font-semibold">{index + 1}</span>
                  )}
                </div>
                {index < steps.length - 1 && (
                  <div
                    className={`w-8 h-1 mx-1 ${index < currentStepIndex ? 'bg-[var(--chronos-accent)]' : 'bg-slate-800/80'}`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        <div
          key={currentStep}
          className="chronos-wizard-card chronos-stage-forward rounded-2xl p-6 sm:p-8"
        >
          {currentStep === 'welcome' && (
            <WelcomeStep data={onboardingData} setData={handleSetData} onNext={handleNext} />
          )}
          {currentStep === 'store' && (
            <StoreStep
              data={onboardingData}
              setData={handleSetData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'staffPolicies' && (
            <StaffPoliciesStep
              data={onboardingData}
              setData={handleSetData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'energyTracking' && (
            <EnergyTrackingStep
              data={onboardingData}
              setData={handleSetData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'features' && (
            <FeaturesStep
              data={onboardingData}
              setData={handleSetData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'complete' && (
            <CompleteStep data={onboardingData} onComplete={handleComplete} onSkip={handleSkip} />
          )}
        </div>
      </div>
    </div>
  );
}

function WelcomeStep({ data, setData, onNext }: RetailStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">
        Mejora Productividad Staff y Eficiencia Energética
      </h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura ByeBut Retail para mejorar focus staff y reducir costos energéticos.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-slate-200 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            { value: 'productivity', label: 'Productivity', desc: 'Mejora focus + wellbeing' },
            {
              value: 'energy',
              label: 'Energy Efficiency',
              desc: 'Seguimiento de consumo y ahorro medido',
            },
            { value: 'esg', label: 'ESG Compliance', desc: 'Automatización' },
            { value: 'customer', label: 'Customer Experience', desc: 'Optimización' },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setData({ ...data, priority: option.value })}
              className={`p-4 rounded-lg border-2 text-left transition-colors ${data.priority === option.value ? 'border-orange-600 bg-orange-500/10' : 'border-zinc-800 hover:border-zinc-700'}`}
            >
              <div className="font-semibold text-zinc-100">{option.label}</div>
              <div className="text-sm text-zinc-400">{option.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <button
        onClick={onNext}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        Continuar
      </button>
    </div>
  );
}

function StoreStep({ data, setData, onNext, onBack }: RetailStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura tu Tienda</h1>
      <p className="text-lg text-zinc-400 mb-8">Ingresa los datos básicos de tu tienda.</p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-nombre-de-la-tienda"
          >
            Nombre de la tienda
          </label>
          <input
            id="fld-nombre-de-la-tienda"
            type="text"
            value={data.store.name}
            onChange={(e) => setData({ ...data, store: { ...data.store, name: e.target.value } })}
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-cantidad-de-staff"
          >
            Cantidad de staff
          </label>
          <input
            id="fld-cantidad-de-staff"
            type="number"
            value={data.store.staff}
            onChange={(e) =>
              setData({ ...data, store: { ...data.store, staff: parseInt(e.target.value) } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-store-size-sq-ft"
          >
            Store size (sq ft)
          </label>
          <input
            id="fld-store-size-sq-ft"
            type="number"
            value={data.store.storeSize}
            onChange={(e) =>
              setData({ ...data, store: { ...data.store, storeSize: parseInt(e.target.value) } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-slate-800 text-slate-200 py-3 rounded-lg font-semibold hover:bg-slate-700"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function StaffPoliciesStep({ data, setData, onNext, onBack }: RetailStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Staff Policies</h1>
      <p className="text-lg text-zinc-400 mb-8">Configura políticas de dispositivos para staff.</p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-screen-time-durante-trabajo-ho"
          >
            Screen time durante trabajo (horas/día)
          </label>
          <input
            id="fld-screen-time-durante-trabajo-ho"
            type="number"
            value={data.staffPolicies.breakScreenTime}
            onChange={(e) =>
              setData({
                ...data,
                staffPolicies: { ...data.staffPolicies, breakScreenTime: parseInt(e.target.value) },
              })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg">
          <div>
            <div className="font-semibold text-zinc-100">Wellness Program Integration</div>
            <div className="text-sm text-zinc-400">Integración con programa wellbeing</div>
          </div>
          <button
            onClick={() =>
              setData({
                ...data,
                staffPolicies: {
                  ...data.staffPolicies,
                  wellnessProgram: !data.staffPolicies.wellnessProgram,
                },
              })
            }
            className={`w-12 h-6 rounded-full transition-colors ${data.staffPolicies.wellnessProgram ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
          >
            <div
              className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.staffPolicies.wellnessProgram ? 'translate-x-6' : 'translate-x-1'}`}
            />
          </button>
        </div>
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-slate-800 text-slate-200 py-3 rounded-lg font-semibold hover:bg-slate-700"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function EnergyTrackingStep({ data, setData, onNext, onBack }: RetailStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Energy Tracking</h1>
      <p className="text-lg text-zinc-400 mb-8">Configura enrollment de devices y meters.</p>

      <div className="space-y-4">
        {[
          { key: 'deviceEnrollment', label: 'Device Enrollment (POS, displays)' },
          { key: 'meterIntegration', label: 'Meter Integration' },
          { key: 'baselineCalibration', label: 'Baseline Calibration' },
        ].map((feature) => (
          <div
            key={feature.key}
            className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg"
          >
            <div className="font-semibold text-zinc-100">{feature.label}</div>
            <button
              onClick={() =>
                setData({
                  ...data,
                  energyTracking: {
                    ...data.energyTracking,
                    [feature.key as keyof typeof data.energyTracking]:
                      !data.energyTracking[feature.key as keyof typeof data.energyTracking],
                  },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.energyTracking[feature.key as keyof typeof data.energyTracking] ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.energyTracking[feature.key as keyof typeof data.energyTracking] ? 'translate-x-6' : 'translate-x-1'}`}
              />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-slate-800 text-slate-200 py-3 rounded-lg font-semibold hover:bg-slate-700"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function FeaturesStep({ data, setData, onNext, onBack }: RetailStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Habilita Features</h1>
      <p className="text-lg text-zinc-400 mb-8">Activa tracking y reporting.</p>

      <div className="space-y-4">
        {[
          { key: 'staffProductivity', label: 'Staff Productivity Tracking' },
          { key: 'energyTracking', label: 'Energy Tracking' },
          { key: 'esgReporting', label: 'ESG Reporting' },
          { key: 'customerExperience', label: 'Customer Experience Optimization' },
        ].map((feature) => (
          <div
            key={feature.key}
            className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg"
          >
            <div className="font-semibold text-zinc-100">{feature.label}</div>
            <button
              onClick={() =>
                setData({
                  ...data,
                  features: {
                    ...data.features,
                    [feature.key as keyof typeof data.features]:
                      !data.features[feature.key as keyof typeof data.features],
                  },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.features[feature.key as keyof typeof data.features] ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.features[feature.key as keyof typeof data.features] ? 'translate-x-6' : 'translate-x-1'}`}
              />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-slate-800 text-slate-200 py-3 rounded-lg font-semibold hover:bg-slate-700"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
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
}: {
  data: RetailOnboardingData;
  onComplete: () => void;
  onSkip?: () => void;
}) {
  return (
    <div>
      <div className="text-center mb-8">
        <div className="w-20 h-20 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-orange-300" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-100 mb-4">¡Configuración Retail Completada!</h1>
        <p className="text-lg text-zinc-400">
          Tu tienda está lista para mejorar productividad staff y eficiencia energética.
        </p>
      </div>

      <div className="bg-zinc-950 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Resumen</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Tienda:</span>
            <span className="text-zinc-100 font-medium">{data.store.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Staff:</span>
            <span className="text-zinc-100 font-medium">{data.store.staff}</span>
          </div>
        </div>
      </div>

      <div className="bg-orange-500/100/10 border border-orange-500/30 rounded-lg p-4 mb-8">
        <div className="text-sm text-orange-200">
          <strong>Pilot activado:</strong> 60 días gratis.
        </div>
      </div>

      <button
        onClick={onComplete}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        Ir al Dashboard Retail
      </button>
      {onSkip && (
        <button
          onClick={onSkip}
          className="mt-3 w-full text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          Omitir por ahora — ir al dashboard
        </button>
      )}
    </div>
  );
}
