'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';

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

  const handleComplete = () => {
    router.push('/dashboard/government');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-cyan-100 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => (
              <div key={step} className="flex items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    index <= currentStepIndex
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-600'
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
                      index < currentStepIndex ? 'bg-blue-600' : 'bg-gray-200'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-lg p-8">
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
            <CompleteStep data={onboardingData} onComplete={handleComplete} />
          )}
        </div>
      </div>
    </div>
  );
}

function WelcomeStep({ data, setData, onNext }: { data: any; setData: any; onNext: () => void }) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 mb-4">
        Mejora la Salud Pública Digital de tu Comunidad
      </h1>
      <p className="text-lg text-gray-600 mb-8">
        Configura ByeBut Government para mejorar salud mental, ESG compliance y transparency.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-gray-700 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            { value: 'public-health', label: 'Public Health', desc: 'Mejora salud mental' },
            { value: 'esg', label: 'ESG Compliance', desc: 'Automatización de compliance' },
            { value: 'transparency', label: 'Transparency', desc: 'Dashboard público' },
            { value: 'energy', label: 'Energy Savings', desc: '30-40% reduction' },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setData({ ...data, priority: option.value })}
              className={`p-4 rounded-lg border-2 text-left transition-colors ${
                data.priority === option.value
                  ? 'border-blue-600 bg-blue-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="font-semibold text-gray-900">{option.label}</div>
              <div className="text-sm text-gray-600">{option.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <button
        onClick={onNext}
        className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700 transition-colors"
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
      <h1 className="text-3xl font-bold text-gray-900 mb-4">Configura tu Organización</h1>
      <p className="text-lg text-gray-600 mb-8">
        Ingresa los datos básicos de tu departamento gubernamental.
      </p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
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
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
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
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="local">Local</option>
            <option value="regional">Regional</option>
            <option value="national">Nacional</option>
          </select>
        </div>

        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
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
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700"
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
      <h1 className="text-3xl font-bold text-gray-900 mb-4">Setup Public Dashboard</h1>
      <p className="text-lg text-gray-600 mb-8">Configura transparencia y acceso público.</p>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
          <div>
            <div className="font-semibold text-gray-900">Enable Public Access</div>
            <div className="text-sm text-gray-600">Dashboard visible para comunidad</div>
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
            className={`w-12 h-6 rounded-full transition-colors ${data.publicDashboard.enabled ? 'bg-blue-600' : 'bg-gray-300'}`}
          >
            <div
              className={`w-5 h-5 bg-white rounded-full transform transition-transform ${data.publicDashboard.enabled ? 'translate-x-6' : 'translate-x-1'}`}
            />
          </button>
        </div>

        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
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
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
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
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700"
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
      <h1 className="text-3xl font-bold text-gray-900 mb-4">Configura Programas</h1>
      <p className="text-lg text-gray-600 mb-8">Habilita programas de wellbeing e intervención.</p>

      <div className="space-y-4">
        {[
          { key: 'digitalWellbeing', label: 'Digital Wellbeing Program' },
          { key: 'mentalHealth', label: 'Mental Health Intervention' },
          { key: 'communityEngagement', label: 'Community Engagement' },
        ].map((program) => (
          <div
            key={program.key}
            className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
          >
            <div className="font-semibold text-gray-900">{program.label}</div>
            <button
              onClick={() =>
                setData({
                  ...data,
                  programs: { ...data.programs, [program.key]: !data.programs[program.key] },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.programs[program.key] ? 'bg-blue-600' : 'bg-gray-300'}`}
            >
              <div
                className={`w-5 h-5 bg-white rounded-full transform transition-transform ${data.programs[program.key] ? 'translate-x-6' : 'translate-x-1'}`}
              />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700"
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
      <h1 className="text-3xl font-bold text-gray-900 mb-4">Habilita Features</h1>
      <p className="text-lg text-gray-600 mb-8">Activa tracking y reporting.</p>

      <div className="space-y-4">
        {[
          { key: 'publicHealthTracking', label: 'Public Health Tracking' },
          { key: 'esgReporting', label: 'ESG Reporting' },
          { key: 'energyTracking', label: 'Energy Tracking' },
        ].map((feature) => (
          <div
            key={feature.key}
            className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
          >
            <div className="font-semibold text-gray-900">{feature.label}</div>
            <button
              onClick={() =>
                setData({
                  ...data,
                  features: { ...data.features, [feature.key]: !data.features[feature.key] },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${data.features[feature.key] ? 'bg-blue-600' : 'bg-gray-300'}`}
            >
              <div
                className={`w-5 h-5 bg-white rounded-full transform transition-transform ${data.features[feature.key] ? 'translate-x-6' : 'translate-x-1'}`}
              />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function CompleteStep({ data, onComplete }: { data: any; onComplete: () => void }) {
  return (
    <div>
      <div className="text-center mb-8">
        <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-blue-600" />
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-4">
          ¡Configuración Government Completada!
        </h1>
        <p className="text-lg text-gray-600">
          Tu departamento está listo para mejorar salud pública digital.
        </p>
      </div>

      <div className="bg-gray-50 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Resumen</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-600">Departamento:</span>
            <span className="text-gray-900 font-medium">{data.organization.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Jurisdicción:</span>
            <span className="text-gray-900 font-medium">{data.organization.jurisdiction}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-600">Beneficiarios:</span>
            <span className="text-gray-900 font-medium">{data.organization.beneficiaries}</span>
          </div>
        </div>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-8">
        <div className="text-sm text-blue-800">
          <strong>Pilot activado:</strong> 90 días gratis.
        </div>
      </div>

      <button
        onClick={onComplete}
        className="w-full bg-blue-600 text-white py-3 rounded-lg font-semibold hover:bg-blue-700"
      >
        Ir al Dashboard Government
      </button>
    </div>
  );
}
