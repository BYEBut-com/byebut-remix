'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, ChevronLeft } from 'lucide-react';
import { markOnboardingCompleted } from '@/lib/onboarding';
import { VerticalOnboardingBanner } from '@/components/onboarding/VerticalOnboardingBanner';

type Step =
  'welcome' | 'company' | 'employees' | 'policies' | 'features' | 'integrations' | 'complete';

export default function EnterpriseOnboardingWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [onboardingData, setOnboardingData] = useState({
    priority: 'burnout',
    company: {
      name: '',
      employees: 100,
      segment: 'tech',
      billingEmail: '',
    },
    employees: {
      bulkInvite: false,
      ssoEnabled: false,
    },
    policies: {
      screenTimeWork: 0,
      curfewAfterWork: true,
      allowedApps: 'all',
    },
    features: {
      burnoutDetection: true,
      esgReporting: true,
      energyTracking: true,
      carbonCertificates: true,
    },
    integrations: {
      slack: false,
      teams: false,
      calendar: false,
      esgTool: false,
    },
  });

  const steps: Step[] = [
    'welcome',
    'company',
    'employees',
    'policies',
    'features',
    'integrations',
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
    // Persistir la organización real — la consumen /api/v1/organizations
    // y todos los endpoints /api/enterprise-metrics/:orgId/*
    try {
      const res = await fetch('/api/v1/organizations', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: onboardingData.company.name || 'Mi empresa',
        }),
      });
      if (!res.ok) {
        console.warn('[EnterpriseOnboarding] organization creation failed:', res.status);
      }
    } catch (err) {
      console.warn('[EnterpriseOnboarding] organization creation error:', err);
    }
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/enterprise');
  };

  const handleSkip = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/enterprise');
  };

  return (
    <div className="min-h-screen bg-zinc-900 from-indigo-50 to-purple-100 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <VerticalOnboardingBanner vertical="enterprise" />
        {/* Progress Steps */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => (
              <div key={step} className="flex items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    index <= currentStepIndex
                      ? 'bg-indigo-600 text-white'
                      : 'bg-gray-200 text-zinc-400'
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
                      index < currentStepIndex ? 'bg-indigo-600' : 'bg-gray-200'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step Content */}
        <div className="bg-zinc-900 rounded-2xl shadow-lg p-8">
          {currentStep === 'welcome' && (
            <WelcomeStep data={onboardingData} setData={setOnboardingData} onNext={handleNext} />
          )}
          {currentStep === 'company' && (
            <CompanyStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'employees' && (
            <EmployeesStep
              data={onboardingData}
              setData={setOnboardingData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'policies' && (
            <PoliciesStep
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
          {currentStep === 'integrations' && (
            <IntegrationsStep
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
        Reduce Burnout Digital + Automatiza ESG Reporting
      </h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura ByeBut Enterprise para reducir turnover 20-30% ($100k-$300k savings) y automatizar
        reportes ESG.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-gray-700 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            { value: 'burnout', label: 'Burnout Reduction', desc: '20-30% turnover reduction' },
            { value: 'esg', label: 'ESG Reporting', desc: 'Automatización de compliance' },
            { value: 'brand', label: 'Brand Sustainability', desc: 'Carbon neutrality data' },
            { value: 'energy', label: 'Energy Savings', desc: '30-40% reduction' },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => setData({ ...data, priority: option.value })}
              className={`p-4 rounded-lg border-2 text-left transition-colors ${
                data.priority === option.value
                  ? 'border-indigo-600 bg-indigo-50'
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
        className="w-full bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors"
      >
        Continuar
      </button>
    </div>
  );
}

function CompanyStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura tu Empresa</h1>
      <p className="text-lg text-zinc-400 mb-8">Ingresa los datos básicos de tu organización.</p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
            htmlFor="fld-nombre-de-la-empresa"
          >
            Nombre de la empresa
          </label>
          <input
            id="fld-nombre-de-la-empresa"
            type="text"
            value={data.company.name}
            onChange={(e) =>
              setData({ ...data, company: { ...data.company, name: e.target.value } })
            }
            placeholder="Acme Corporation"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
            htmlFor="fld-cantidad-de-employees"
          >
            Cantidad de employees
          </label>
          <input
            id="fld-cantidad-de-employees"
            type="number"
            value={data.company.employees}
            onChange={(e) =>
              setData({
                ...data,
                company: { ...data.company, employees: parseInt(e.target.value) },
              })
            }
            min="10"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2" htmlFor="fld-segmento">
            Segmento
          </label>
          <select
            id="fld-segmento"
            value={data.company.segment}
            onChange={(e) =>
              setData({ ...data, company: { ...data.company, segment: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="tech">Tech</option>
            <option value="finance">Finance</option>
            <option value="healthcare">Healthcare</option>
            <option value="retail">Retail</option>
            <option value="other">Other</option>
          </select>
        </div>

        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
            htmlFor="fld-email-de-billing"
          >
            Email de billing
          </label>
          <input
            id="fld-email-de-billing"
            type="email"
            value={data.company.billingEmail}
            onChange={(e) =>
              setData({ ...data, company: { ...data.company, billingEmail: e.target.value } })
            }
            placeholder="billing@acme.com"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function EmployeesStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Employee Access</h1>
      <p className="text-lg text-zinc-400 mb-8">Configura cómo tus employees accederán a ByeBut.</p>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg">
          <div>
            <div className="font-semibold text-zinc-100">Bulk Invite (CSV)</div>
            <div className="text-sm text-zinc-400">Importar lista de employees</div>
          </div>
          <button
            onClick={() =>
              setData({
                ...data,
                employees: { ...data.employees, bulkInvite: !data.employees.bulkInvite },
              })
            }
            className={`w-12 h-6 rounded-full transition-colors ${
              data.employees.bulkInvite ? 'bg-indigo-600' : 'bg-gray-300'
            }`}
          >
            <div
              className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${
                data.employees.bulkInvite ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg">
          <div>
            <div className="font-semibold text-zinc-100">SSO Integration</div>
            <div className="text-sm text-zinc-400">Single Sign-On (SAML/OIDC)</div>
          </div>
          <button
            onClick={() =>
              setData({
                ...data,
                employees: { ...data.employees, ssoEnabled: !data.employees.ssoEnabled },
              })
            }
            className={`w-12 h-6 rounded-full transition-colors ${
              data.employees.ssoEnabled ? 'bg-indigo-600' : 'bg-gray-300'
            }`}
          >
            <div
              className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${
                data.employees.ssoEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function PoliciesStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura Políticas</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Define reglas de uso de dispositivos durante y después del trabajo.
      </p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
            htmlFor="fld-screen-time-durante-trabajo-ho"
          >
            Screen time durante trabajo (horas/día)
          </label>
          <input
            id="fld-screen-time-durante-trabajo-ho"
            type="number"
            value={data.policies.screenTimeWork}
            onChange={(e) =>
              setData({
                ...data,
                policies: { ...data.policies, screenTimeWork: parseInt(e.target.value) },
              })
            }
            min="0"
            max="8"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg">
          <div>
            <div className="font-semibold text-zinc-100">Curfew después del trabajo</div>
            <div className="text-sm text-zinc-400">
              Desactivar dispositivos fuera de horario laboral
            </div>
          </div>
          <button
            onClick={() =>
              setData({
                ...data,
                policies: { ...data.policies, curfewAfterWork: !data.policies.curfewAfterWork },
              })
            }
            className={`w-12 h-6 rounded-full transition-colors ${
              data.policies.curfewAfterWork ? 'bg-indigo-600' : 'bg-gray-300'
            }`}
          >
            <div
              className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${
                data.policies.curfewAfterWork ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div>
          <label
            className="block text-sm font-medium text-gray-700 mb-2"
            htmlFor="fld-apps-permitidas"
          >
            Apps permitidas
          </label>
          <select
            id="fld-apps-permitidas"
            value={data.policies.allowedApps}
            onChange={(e) =>
              setData({ ...data, policies: { ...data.policies, allowedApps: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          >
            <option value="all">Todas las apps</option>
            <option value="work">Solo apps de trabajo</option>
            <option value="custom">Custom list</option>
          </select>
        </div>
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors"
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
      <p className="text-lg text-zinc-400 mb-8">
        Activa burnout detection, ESG reporting y energy tracking.
      </p>

      <div className="space-y-4">
        {[
          {
            key: 'burnoutDetection',
            label: 'Burnout Detection',
            desc: '20-30% turnover reduction',
          },
          { key: 'esgReporting', label: 'ESG Reporting', desc: 'Automatización de compliance' },
          { key: 'energyTracking', label: 'Energy Tracking', desc: '30-40% energy reduction' },
          {
            key: 'carbonCertificates',
            label: 'Carbon Certificates',
            desc: 'Carbon neutrality data',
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
                data.features[feature.key] ? 'bg-indigo-600' : 'bg-gray-300'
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
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function IntegrationsStep({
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
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Integraciones</h1>
      <p className="text-lg text-zinc-400 mb-8">Conecta ByeBut con tus herramientas existentes.</p>

      <div className="space-y-4">
        {[
          { key: 'slack', label: 'Slack', desc: 'Notificaciones en Slack' },
          { key: 'teams', label: 'Microsoft Teams', desc: 'Notificaciones en Teams' },
          { key: 'calendar', label: 'Calendar', desc: 'Integración con Google/Outlook' },
          { key: 'esgTool', label: 'ESG Tool', desc: 'Si tienes herramienta ESG existente' },
        ].map((integration) => (
          <div
            key={integration.key}
            className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg"
          >
            <div>
              <div className="font-semibold text-zinc-100">{integration.label}</div>
              <div className="text-sm text-zinc-400">{integration.desc}</div>
            </div>
            <button
              onClick={() =>
                setData({
                  ...data,
                  integrations: {
                    ...data.integrations,
                    [integration.key]: !data.integrations[integration.key],
                  },
                })
              }
              className={`w-12 h-6 rounded-full transition-colors ${
                data.integrations[integration.key] ? 'bg-indigo-600' : 'bg-gray-300'
              }`}
            >
              <div
                className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${
                  data.integrations[integration.key] ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        ))}
      </div>

      <div className="flex gap-4 mt-8">
        <button
          onClick={onBack}
          className="flex-1 bg-gray-200 text-gray-700 py-3 rounded-lg font-semibold hover:bg-gray-300 transition-colors"
        >
          Atrás
        </button>
        <button
          onClick={onNext}
          className="flex-1 bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors"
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
        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-green-600" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-100 mb-4">
          ¡Configuración Enterprise Completada!
        </h1>
        <p className="text-lg text-zinc-400">
          Tu empresa está lista para reducir burnout y automatizar ESG reporting.
        </p>
      </div>

      <div className="bg-zinc-950 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Resumen de Configuración</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Empresa:</span>
            <span className="text-zinc-100 font-medium">{data.company.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Employees:</span>
            <span className="text-zinc-100 font-medium">{data.company.employees}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Segmento:</span>
            <span className="text-zinc-100 font-medium">{data.company.segment}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Prioridad:</span>
            <span className="text-zinc-100 font-medium">{data.priority}</span>
          </div>
        </div>
      </div>

      <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-8">
        <div className="flex items-start">
          <svg
            className="w-6 h-6 text-green-600 mr-3 mt-0.5"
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
          <div className="text-sm text-green-800">
            <strong>Trial activado:</strong> Tienes 30 días gratis de ByeBut Enterprise. ROI
            esperado: 12x-44x Year 1 ($100k-$300k savings en turnover).
          </div>
        </div>
      </div>

      <button
        onClick={onComplete}
        className="w-full bg-indigo-600 text-white py-3 rounded-lg font-semibold hover:bg-indigo-700 transition-colors"
      >
        Ir al Dashboard Enterprise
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
