'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { markOnboardingCompleted } from '@/lib/onboarding';
import { VerticalOnboardingBanner } from '@/components/onboarding/VerticalOnboardingBanner';

type Step = 'welcome' | 'venue' | 'ecoDimming' | 'energyTracking' | 'features' | 'complete';

export default function EcoTimingOnboardingWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [onboardingData, setOnboardingData] = useState({
    priority: 'energy',
    casino: { name: '', machines: 500, floorSize: 50000, jurisdiction: 'uruguay' },
    ecoDimming: { schedule: '00:00-06:00', dimmingLevel: 50, automation: true },
    energyTracking: { deviceEnrollment: true, meterIntegration: true, baselineCalibration: true },
    features: {
      ecoDimmingAutomation: true,
      energyTracking: true,
      complianceReporting: true,
      playerExperience: true,
    },
  });

  const steps: Step[] = [
    'welcome',
    'venue',
    'ecoDimming',
    'energyTracking',
    'features',
    'complete',
  ];
  const currentStepIndex = steps.indexOf(currentStep);

  const handleNext = () => {
    if (currentStepIndex < steps.length - 1) setCurrentStep(steps[currentStepIndex + 1]);
  };
  const handleBack = () => {
    if (currentStepIndex > 0) setCurrentStep(steps[currentStepIndex - 1]);
  };
  const handleComplete = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/eco-timing');
  };
  const handleSkip = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/eco-timing');
  };

  return (
    <div data-vertical="eco-timing" className="chronos-wizard-shell py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <VerticalOnboardingBanner vertical="eco-timing" />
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
            <WelcomeStep data={onboardingData} setData={setOnboardingData} onNext={handleNext} />
          )}
          {currentStep === 'venue' && (
            <VenueStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'ecoDimming' && (
            <EcoDimmingStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'energyTracking' && (
            <EnergyTrackingStep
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
            <CompleteStep data={onboardingData} onComplete={handleComplete} onSkip={handleSkip} />
          )}
        </div>
      </div>
    </div>
  );
}

function WelcomeStep({ data, setData, onNext }: { data: any; setData: any; onNext: () => void }) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">
        Optimiza Energía y Compliance de Eco-Dimming
      </h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura ByeBut Eco Timing para gestionar la energía de tu sala de entretenimiento.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-slate-200 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            {
              value: 'energy',
              label: 'Energy Efficiency',
              desc: 'Seguimiento de consumo y ahorro medido',
            },
            { value: 'compliance', label: 'Regulatory Compliance', desc: 'Auto eco-dimming' },
            { value: 'player', label: 'Experiencia del cliente', desc: 'Iluminación optimizada' },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setData({ ...data, priority: option.value })}
              className={`p-4 rounded-lg border-2 text-left transition-colors ${data.priority === option.value ? 'border-yellow-600 bg-amber-500/10' : 'border-zinc-800 hover:border-zinc-700'}`}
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

function VenueStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura tu Sala</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Ingresa los datos básicos de tu sala de entretenimiento.
      </p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-nombre-de-la-sala"
          >
            Nombre de la sala
          </label>
          <input
            id="fld-nombre-de-la-sala"
            type="text"
            value={data.casino.name}
            onChange={(e) => setData({ ...data, casino: { ...data.casino, name: e.target.value } })}
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-cantidad-de-displays"
          >
            Cantidad de displays
          </label>
          <input
            id="fld-cantidad-de-displays"
            type="number"
            value={data.casino.machines}
            onChange={(e) =>
              setData({ ...data, casino: { ...data.casino, machines: parseInt(e.target.value) } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-floor-size-sq-ft"
          >
            Floor size (sq ft)
          </label>
          <input
            id="fld-floor-size-sq-ft"
            type="number"
            value={data.casino.floorSize}
            onChange={(e) =>
              setData({ ...data, casino: { ...data.casino, floorSize: parseInt(e.target.value) } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"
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

function EcoDimmingStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Eco-Dimming</h1>
      <p className="text-lg text-zinc-400 mb-8">Configura schedule de eco-dimming y niveles.</p>

      <div className="space-y-6">
        <div>
          <label className="block text-sm font-medium text-slate-200 mb-2" htmlFor="fld-schedule">
            Schedule
          </label>
          <input
            id="fld-schedule"
            type="text"
            value={data.ecoDimming.schedule}
            onChange={(e) =>
              setData({ ...data, ecoDimming: { ...data.ecoDimming, schedule: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-dimming-level"
          >
            Dimming Level (%)
          </label>
          <input
            id="fld-dimming-level"
            type="number"
            value={data.ecoDimming.dimmingLevel}
            onChange={(e) =>
              setData({
                ...data,
                ecoDimming: { ...data.ecoDimming, dimmingLevel: parseInt(e.target.value) },
              })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-yellow-500"
          />
        </div>
        <div className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg">
          <div>
            <div className="font-semibold text-zinc-100">Automation</div>
            <div className="text-sm text-zinc-400">Auto eco-dimming</div>
          </div>
          <button
            onClick={() =>
              setData({
                ...data,
                ecoDimming: { ...data.ecoDimming, automation: !data.ecoDimming.automation },
              })
            }
            className={`w-12 h-6 rounded-full transition-colors ${data.ecoDimming.automation ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
          >
            <div
              className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.ecoDimming.automation ? 'translate-x-6' : 'translate-x-1'}`}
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

function EnergyTrackingStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Energy Tracking</h1>
      <p className="text-lg text-zinc-400 mb-8">Configura enrollment de devices y meters.</p>

      <div className="space-y-4">
        {[
          { key: 'deviceEnrollment', label: 'Device Enrollment (Displays)' },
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
                    [feature.key]: !data.energyTracking[feature.key],
                  },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.energyTracking[feature.key] ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.energyTracking[feature.key] ? 'translate-x-6' : 'translate-x-1'}`}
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Habilita Features</h1>
      <p className="text-lg text-zinc-400 mb-8">Activa tracking y compliance.</p>

      <div className="space-y-4">
        {[
          { key: 'ecoDimmingAutomation', label: 'Eco-Dimming Automation' },
          { key: 'energyTracking', label: 'Energy Tracking' },
          { key: 'complianceReporting', label: 'Compliance Reporting' },
          { key: 'playerExperience', label: 'Optimización de experiencia' },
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
                  features: { ...data.features, [feature.key]: !data.features[feature.key] },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.features[feature.key] ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.features[feature.key] ? 'translate-x-6' : 'translate-x-1'}`}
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
  data: any;
  onComplete: () => void;
  onSkip?: () => void;
}) {
  return (
    <div>
      <div className="text-center mb-8">
        <div className="w-20 h-20 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-amber-300" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-100 mb-4">
          ¡Configuración Eco Timing Completada!
        </h1>
        <p className="text-lg text-zinc-400">
          Tu sala está lista para optimizar energía y compliance.
        </p>
      </div>

      <div className="bg-zinc-950 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Resumen</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Sala:</span>
            <span className="text-zinc-100 font-medium">{data.casino.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Displays:</span>
            <span className="text-zinc-100 font-medium">{data.casino.machines}</span>
          </div>
        </div>
      </div>

      <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4 mb-8">
        <div className="text-sm text-amber-200">
          <strong>Pilot activado:</strong> 60 días gratis.
        </div>
      </div>

      <button
        onClick={onComplete}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        Ir al Dashboard Eco Timing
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
