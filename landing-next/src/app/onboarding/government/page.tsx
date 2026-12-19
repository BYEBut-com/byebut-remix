'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { markOnboardingCompleted } from '@/lib/onboarding';
import { VerticalOnboardingBanner } from '@/components/onboarding/VerticalOnboardingBanner';

type Step = 'welcome' | 'organization' | 'publicDashboard' | 'programs' | 'features' | 'complete';

export default function GovernmentOnboardingWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [onboardingData, setOnboardingData] = useState({
    priority: 'public-health',
    organization: {
      name: '',
      jurisdiction: 'local',
      beneficiaries: 10000,
      population: 50000,
    },
    publicDashboard: {
      enabled: true,
      transparencyLevel: 'medium',
      dataSharing: 'anonymized',
    },
    programs: {
      digitalWellbeing: true,
      mentalHealth: true,
      communityEngagement: true,
    },
    features: {
      publicHealthTracking: true,
      esgReporting: true,
      energyTracking: true,
    },
  });

  const steps: Step[] = [
    'welcome',
    'organization',
    'publicDashboard',
    'programs',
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
    router.push('/dashboard/government');
  };

  const handleSkip = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/government');
  };

  return (
    <div data-vertical="government" className="chronos-wizard-shell py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <VerticalOnboardingBanner vertical="government" />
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
                    className={`w-8 h-1 mx-1 ${
                      index < currentStepIndex ? 'bg-[var(--chronos-accent)]' : 'bg-slate-800/80'
                    }`}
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
          {currentStep === 'organization' && (
            <OrganizationStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'publicDashboard' && (
            <PublicDashboardStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'programs' && (
            <ProgramsStep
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
        Mejora la Salud Pública Digital de tu Comunidad
      </h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura ByeBut Government para mejorar salud mental, ESG compliance y transparency.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-slate-200 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            { value: 'public-health', label: 'Public Health', desc: 'Mejora salud mental' },
            { value: 'esg', label: 'ESG Compliance', desc: 'Automatización de compliance' },
            { value: 'transparency', label: 'Transparency', desc: 'Dashboard público' },
            {
              value: 'energy',
              label: 'Energy Savings',
              desc: 'Seguimiento de consumo y ahorro medido',
            },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setData({ ...data, priority: option.value })}
              className={`p-4 rounded-lg border-2 text-left transition-colors ${
                data.priority === option.value
                  ? 'border-emerald-500 bg-sky-500/10'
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

function OrganizationStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura tu Organización</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Ingresa los datos básicos de tu departamento gubernamental.
      </p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-nombre-del-departamento"
          >
            Nombre del departamento
          </label>
          <input
            id="fld-nombre-del-departamento"
            type="text"
            value={data.organization.name}
            onChange={(e) =>
              setData({ ...data, organization: { ...data.organization, name: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-jurisdiccion"
          >
            Jurisdicción
          </label>
          <select
            id="fld-jurisdiccion"
            value={data.organization.jurisdiction}
            onChange={(e) =>
              setData({
                ...data,
                organization: { ...data.organization, jurisdiction: e.target.value },
              })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="local">Local</option>
            <option value="regional">Regional</option>
            <option value="national">Nacional</option>
          </select>
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-cantidad-de-beneficiarios"
          >
            Cantidad de beneficiarios
          </label>
          <input
            id="fld-cantidad-de-beneficiarios"
            type="number"
            value={data.organization.beneficiaries}
            onChange={(e) =>
              setData({
                ...data,
                organization: { ...data.organization, beneficiaries: parseInt(e.target.value) },
              })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500"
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

function PublicDashboardStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Public Dashboard</h1>
      <p className="text-lg text-zinc-400 mb-8">Configura transparencia y acceso público.</p>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg">
          <div>
            <div className="font-semibold text-zinc-100">Enable Public Access</div>
            <div className="text-sm text-zinc-400">Dashboard visible para comunidad</div>
          </div>
          <button
            onClick={() =>
              setData({
                ...data,
                publicDashboard: {
                  ...data.publicDashboard,
                  enabled: !data.publicDashboard.enabled,
                },
              })
            }
            className={`w-12 h-6 rounded-full transition-colors ${data.publicDashboard.enabled ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
          >
            <div
              className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.publicDashboard.enabled ? 'translate-x-6' : 'translate-x-1'}`}
            />
          </button>
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-transparency-level"
          >
            Transparency Level
          </label>
          <select
            id="fld-transparency-level"
            value={data.publicDashboard.transparencyLevel}
            onChange={(e) =>
              setData({
                ...data,
                publicDashboard: { ...data.publicDashboard, transparencyLevel: e.target.value },
              })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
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

function ProgramsStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura Programas</h1>
      <p className="text-lg text-zinc-400 mb-8">Habilita programas de wellbeing e intervención.</p>

      <div className="space-y-4">
        {[
          { key: 'digitalWellbeing', label: 'Digital Wellbeing Program' },
          { key: 'mentalHealth', label: 'Mental Health Intervention' },
          { key: 'communityEngagement', label: 'Community Engagement' },
        ].map((program) => (
          <div
            key={program.key}
            className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg"
          >
            <div className="font-semibold text-zinc-100">{program.label}</div>
            <button
              onClick={() =>
                setData({
                  ...data,
                  programs: { ...data.programs, [program.key]: !data.programs[program.key] },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.programs[program.key] ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'}`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${data.programs[program.key] ? 'translate-x-6' : 'translate-x-1'}`}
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
          { key: 'publicHealthTracking', label: 'Public Health Tracking' },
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
        <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-emerald-400" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-100 mb-4">
          ¡Configuración Government Completada!
        </h1>
        <p className="text-lg text-zinc-400">
          Tu departamento está listo para mejorar salud pública digital.
        </p>
      </div>

      <div className="bg-zinc-950 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Resumen</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Departamento:</span>
            <span className="text-zinc-100 font-medium">{data.organization.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Jurisdicción:</span>
            <span className="text-zinc-100 font-medium">{data.organization.jurisdiction}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Beneficiarios:</span>
            <span className="text-zinc-100 font-medium">{data.organization.beneficiaries}</span>
          </div>
        </div>
      </div>

      <div className="bg-sky-500/10 border border-sky-500/30 rounded-lg p-4 mb-8">
        <div className="text-sm text-sky-200">
          <strong>Pilot activado:</strong> 90 días gratis.
        </div>
      </div>

      <button
        onClick={onComplete}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      >
        Ir al Dashboard Government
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
