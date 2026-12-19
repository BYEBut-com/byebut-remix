'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { markOnboardingCompleted } from '@/lib/onboarding';
import { VerticalOnboardingBanner } from '@/components/onboarding/VerticalOnboardingBanner';

type Step = 'welcome' | 'office' | 'staffPolicies' | 'energyTracking' | 'features' | 'complete';

interface OfficeOnboardingData {
  priority: string;
  office: {
    name: string;
    employees: number;
    officeSize: number;
    hybridWorkPolicy: string;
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
    burnoutDetection: boolean;
    energyTracking: boolean;
    esgReporting: boolean;
  };
}

interface OfficeStepProps {
  data: OfficeOnboardingData;
  setData: (data: OfficeOnboardingData) => void;
  onNext: () => void;
  onBack?: () => void;
}

export default function OfficeOnboardingWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [onboardingData, setOnboardingData] = useState<OfficeOnboardingData>({
    priority: 'productivity',
    office: { name: '', employees: 100, officeSize: 20000, hybridWorkPolicy: 'flexible' },
    staffPolicies: { devicePolicies: true, breakScreenTime: 15, wellnessProgram: true },
    energyTracking: { deviceEnrollment: true, meterIntegration: true, baselineCalibration: true },
    features: {
      staffProductivity: true,
      burnoutDetection: true,
      energyTracking: true,
      esgReporting: true,
    },
  });

  const steps: Step[] = [
    'welcome',
    'office',
    'staffPolicies',
    'energyTracking',
    'features',
    'complete',
  ];
  const currentStepIndex = steps.indexOf(currentStep);

  const handleSetData = (data: OfficeOnboardingData) => {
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
    router.push('/dashboard/office');
  };
  const handleSkip = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/office');
  };

  return (
    <div data-vertical="office" className="chronos-wizard-shell py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <VerticalOnboardingBanner vertical="office" />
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
          {currentStep === 'office' && (
            <OfficeStep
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

function WelcomeStep({ data, setData, onNext }: OfficeStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">
        Mejora Productividad y Wellbeing en el Office
      </h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura ByeBut Office para mejorar focus staff y reducir burnout.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-slate-200 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            { value: 'productivity', label: 'Productivity', desc: 'Mejora focus + wellbeing' },
            {
              value: 'burnout',
              label: 'Burnout Reduction',
              desc: 'Seguimiento de pausas y carga digital',
            },
            {
              value: 'energy',
              label: 'Energy Efficiency',
              desc: 'Seguimiento de consumo y ahorro medido',
            },
            { value: 'esg', label: 'ESG Compliance', desc: 'Automatización' },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setData({ ...data, priority: option.value })}
              className={`p-4 rounded-lg border-2 text-left transition-colors ${data.priority === option.value ? 'border-indigo-600 bg-indigo-500/10' : 'border-zinc-800 hover:border-zinc-700'}`}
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

function OfficeStep({ data, setData, onNext, onBack }: OfficeStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura tu Office</h1>
      <p className="text-lg text-zinc-400 mb-8">Ingresa los datos básicos de tu office.</p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-nombre-del-office"
          >
            Nombre del office
          </label>
          <input
            id="fld-nombre-del-office"
            type="text"
            value={data.office.name}
            onChange={(e) => setData({ ...data, office: { ...data.office, name: e.target.value } })}
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-cantidad-de-employees"
          >
            Cantidad de employees
          </label>
          <input
            id="fld-cantidad-de-employees"
            type="number"
            value={data.office.employees}
            onChange={(e) =>
              setData({ ...data, office: { ...data.office, employees: parseInt(e.target.value) } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-office-size-sq-ft"
          >
            Office size (sq ft)
          </label>
          <input
            id="fld-office-size-sq-ft"
            type="number"
            value={data.office.officeSize}
            onChange={(e) =>
              setData({ ...data, office: { ...data.office, officeSize: parseInt(e.target.value) } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-hybrid-work-policy"
          >
            Hybrid Work Policy
          </label>
          <select
            id="fld-hybrid-work-policy"
            value={data.office.hybridWorkPolicy}
            onChange={(e) =>
              setData({ ...data, office: { ...data.office, hybridWorkPolicy: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"
          >
            <option value="flexible">Flexible</option>
            <option value="hybrid">Hybrid</option>
            <option value="office">Office-only</option>
          </select>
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

function StaffPoliciesStep({ data, setData, onNext, onBack }: OfficeStepProps) {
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
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500"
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

function EnergyTrackingStep({ data, setData, onNext, onBack }: OfficeStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Energy Tracking</h1>
      <p className="text-lg text-zinc-400 mb-8">Configura enrollment de devices y meters.</p>

      <div className="space-y-4">
        {[
          { key: 'deviceEnrollment', label: 'Device Enrollment (workstations, displays)' },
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

function FeaturesStep({ data, setData, onNext, onBack }: OfficeStepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Habilita Features</h1>
      <p className="text-lg text-zinc-400 mb-8">Activa tracking y reporting.</p>

      <div className="space-y-4">
        {[
          { key: 'staffProductivity', label: 'Staff Productivity Tracking' },
          { key: 'burnoutDetection', label: 'Burnout Detection' },
          { key: 'energyTracking', label: 'Energy Tracking' },
          { key: 'esgReporting', label: 'ESG Reporting' },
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
  data: OfficeOnboardingData;
  onComplete: () => void;
  onSkip?: () => void;
}) {
  return (
    <div>
      <div className="text-center mb-8">
        <div className="w-20 h-20 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-indigo-300" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-100 mb-4">¡Configuración Office Completada!</h1>
        <p className="text-lg text-zinc-400">
          Tu office está listo para mejorar productividad y wellbeing.
        </p>
      </div>

      <div className="bg-zinc-950 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Resumen</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Office:</span>
            <span className="text-zinc-100 font-medium">{data.office.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Employees:</span>
            <span className="text-zinc-100 font-medium">{data.office.employees}</span>
          </div>
        </div>
      </div>

      <div className="bg-indigo-500/100/10 border border-indigo-500/30 rounded-lg p-4 mb-8">
        <div className="text-sm text-indigo-200">
          <strong>Pilot activado:</strong> 60 días gratis.
        </div>
      </div>

      <button
        onClick={onComplete}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        Ir al Dashboard Office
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
