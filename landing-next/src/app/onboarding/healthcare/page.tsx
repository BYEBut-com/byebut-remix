'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { markOnboardingCompleted } from '@/lib/onboarding';
import { VerticalOnboardingBanner } from '@/components/onboarding/VerticalOnboardingBanner';

type Step =
  'welcome' | 'hospital' | 'patientEnvironment' | 'staffWellbeing' | 'features' | 'complete';

export default function HealthcareOnboardingWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [onboardingData, setOnboardingData] = useState({
    priority: 'patient-wellbeing',
    hospital: {
      name: '',
      beds: 100,
      staff: 200,
      departments: ['Emergency', 'ICU', 'Surgery'],
    },
    patientEnvironment: {
      deviceControl: true,
      ecoDimming: true,
      digitalHygiene: true,
    },
    staffWellbeing: {
      devicePolicies: true,
      burnoutDetection: true,
      wellnessProgram: true,
    },
    features: {
      patientWellbeingTracking: true,
      staffBurnoutDetection: true,
      esgReporting: true,
      energyTracking: true,
    },
  });

  const steps: Step[] = [
    'welcome',
    'hospital',
    'patientEnvironment',
    'staffWellbeing',
    'features',
    'complete',
  ];
  const currentStepIndex = steps.indexOf(currentStep);

  const handleNext = () => {
    if (currentStepIndex < steps.length - 1) {
      setCurrentStep(steps[currentStepIndex + 1]);
    }
  };

  const handleBack = () => {
    if (currentStepIndex > 0) {
      setCurrentStep(steps[currentStepIndex - 1]);
    }
  };

  const handleComplete = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/healthcare');
  };

  const handleSkip = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/healthcare');
  };

  return (
    <div data-vertical="healthcare" className="chronos-wizard-shell py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <VerticalOnboardingBanner vertical="healthcare" />
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => (
              <div key={step} className="flex items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
                    index <= currentStepIndex
                      ? 'bg-[var(--chronos-accent)] text-zinc-950 font-semibold'
                      : 'bg-slate-800/80 text-slate-400'
                  }`}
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
          {currentStep === 'hospital' && (
            <HospitalStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'patientEnvironment' && (
            <PatientEnvironmentStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'staffWellbeing' && (
            <StaffWellbeingStep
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
        Mejora el Wellbeing de Pacientes y Staff Médico
      </h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura ByeBut Healthcare para mejorar atención al paciente y reducir burnout de staff.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-slate-200 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            {
              value: 'patient-wellbeing',
              label: 'Patient Wellbeing',
              desc: 'Mejora recovery rates',
            },
            {
              value: 'staff-burnout',
              label: 'Staff Burnout',
              desc: 'Seguimiento de pausas y carga digital',
            },
            { value: 'esg', label: 'ESG Compliance', desc: 'Automatización' },
            {
              value: 'energy',
              label: 'Energy Savings',
              desc: 'Seguimiento de consumo y ahorro medido',
            },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setData({ ...data, priority: option.value })}
              className={`p-4 rounded-lg border-2 text-left transition-colors ${data.priority === option.value ? 'border-pink-600 bg-teal-500/10' : 'border-zinc-800 hover:border-zinc-700'}`}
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

function HospitalStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura tu Hospital</h1>
      <p className="text-lg text-zinc-400 mb-8">Ingresa los datos básicos de tu hospital.</p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-nombre-del-hospital"
          >
            Nombre del hospital
          </label>
          <input
            id="fld-nombre-del-hospital"
            type="text"
            value={data.hospital.name}
            onChange={(e) =>
              setData({ ...data, hospital: { ...data.hospital, name: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-pink-500"
          />
        </div>
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-cantidad-de-camas"
          >
            Cantidad de camas
          </label>
          <input
            id="fld-cantidad-de-camas"
            type="number"
            value={data.hospital.beds}
            onChange={(e) =>
              setData({ ...data, hospital: { ...data.hospital, beds: parseInt(e.target.value) } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-pink-500"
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
            value={data.hospital.staff}
            onChange={(e) =>
              setData({ ...data, hospital: { ...data.hospital, staff: parseInt(e.target.value) } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-pink-500"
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

function PatientEnvironmentStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Patient Environment</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura control de dispositivos en habitaciones.
      </p>

      <div className="space-y-4">
        {[
          { key: 'deviceControl', label: 'Device Control en Habitaciones' },
          { key: 'ecoDimming', label: 'Eco-Dimming Schedule' },
          { key: 'digitalHygiene', label: 'Digital Hygiene Policies' },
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
                  patientEnvironment: {
                    ...data.patientEnvironment,
                    [feature.key]: !data.patientEnvironment[feature.key],
                  },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.patientEnvironment[feature.key] ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.patientEnvironment[feature.key] ? 'translate-x-6' : 'translate-x-1'}`}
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

function StaffWellbeingStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Staff Wellbeing</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura políticas de dispositivos para staff médico.
      </p>

      <div className="space-y-4">
        {[
          { key: 'devicePolicies', label: 'Staff Device Policies' },
          { key: 'burnoutDetection', label: 'Burnout Detection' },
          { key: 'wellnessProgram', label: 'Wellness Program Integration' },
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
                  staffWellbeing: {
                    ...data.staffWellbeing,
                    [feature.key]: !data.staffWellbeing[feature.key],
                  },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.staffWellbeing[feature.key] ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.staffWellbeing[feature.key] ? 'translate-x-6' : 'translate-x-1'}`}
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
      <p className="text-lg text-zinc-400 mb-8">Activa tracking y reporting.</p>

      <div className="space-y-4">
        {[
          { key: 'patientWellbeingTracking', label: 'Patient Wellbeing Tracking' },
          { key: 'staffBurnoutDetection', label: 'Staff Burnout Detection' },
          { key: 'esgReporting', label: 'ESG Reporting' },
          { key: 'energyTracking', label: 'Energy Tracking' },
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
        <div className="w-20 h-20 bg-pink-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-teal-300" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-100 mb-4">
          ¡Configuración Healthcare Completada!
        </h1>
        <p className="text-lg text-zinc-400">
          Tu hospital está listo para mejorar wellbeing de pacientes y staff.
        </p>
      </div>

      <div className="bg-zinc-950 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Resumen</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Hospital:</span>
            <span className="text-zinc-100 font-medium">{data.hospital.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Camas:</span>
            <span className="text-zinc-100 font-medium">{data.hospital.beds}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Staff:</span>
            <span className="text-zinc-100 font-medium">{data.hospital.staff}</span>
          </div>
        </div>
      </div>

      <div className="bg-teal-500/10 border border-teal-500/30 rounded-lg p-4 mb-8">
        <div className="text-sm text-teal-200">
          <strong>Pilot activado:</strong> 90 días gratis.
        </div>
      </div>

      <button
        onClick={onComplete}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        Ir al Dashboard Healthcare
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
