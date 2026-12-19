'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, ChevronLeft } from 'lucide-react';
import { markOnboardingCompleted } from '@/lib/onboarding';
import { VerticalOnboardingBanner } from '@/components/onboarding/VerticalOnboardingBanner';

type Step =
  'welcome' | 'institution' | 'teachers' | 'rules' | 'parentPortal' | 'features' | 'complete';

interface SchoolOnboardingData {
  priority: string;
  institution: {
    name: string;
    students: number;
    grades: string;
  };
  teachers: {
    adminEmail: string;
    teacherCount: number;
  };
  rules: {
    screenTimeClass: number;
    allowedAppsBreaks: string;
    contentFilter: string;
  };
  parentPortal: {
    enabled: boolean;
    notifications: boolean;
    parentPermissions: string;
  };
  features: {
    esg?: boolean | undefined;
    energy?: boolean | undefined;
    energyTracking: boolean;
    esgReporting: boolean;
    studentWellbeing: boolean;
  };
}

interface StepProps<T = SchoolOnboardingData> {
  data: T;
  setData: (data: T) => void;
  onNext: () => void;
  onBack?: () => void;
}

export default function SchoolOnboardingWizard() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<Step>('welcome');
  const [onboardingData, setOnboardingData] = useState<SchoolOnboardingData>({
    priority: 'focus',
    institution: {
      name: '',
      students: 500,
      grades: '1-12',
    },
    teachers: {
      adminEmail: '',
      teacherCount: 30,
    },
    rules: {
      screenTimeClass: 0,
      allowedAppsBreaks: 'all',
      contentFilter: 'basic',
    },
    parentPortal: {
      enabled: true,
      notifications: true,
      parentPermissions: 'view',
    },
    features: {
      esg: false,
      energy: false,
      energyTracking: true,
      esgReporting: true,
      studentWellbeing: true,
    },
  });

  const steps: Step[] = [
    'welcome',
    'institution',
    'teachers',
    'rules',
    'parentPortal',
    'features',
    'complete',
  ];
  const currentStepIndex = steps.indexOf(currentStep);

  const handleSetData = (data: SchoolOnboardingData) => {
    setOnboardingData(data);
  };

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
    // Persistir la institución como account account_type='school' —
    // es lo que consume GET /api/v1/schools/institutions/mine
    try {
      const res = await fetch('/api/v1/dashboard/accounts', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_type: 'school',
          account_name: onboardingData.institution.name || 'Mi institución',
          metadata: {
            student_count: onboardingData.institution.students,
            grades: onboardingData.institution.grades,
            teacher_count: onboardingData.teachers.teacherCount,
            admin_email: onboardingData.teachers.adminEmail,
            features: onboardingData.features,
          },
        }),
      });
      if (!res.ok) {
        console.warn('[SchoolOnboarding] account creation failed:', res.status);
      }
    } catch (err) {
      console.warn('[SchoolOnboarding] account creation error:', err);
    }
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/school');
  };

  const handleSkip = async () => {
    await markOnboardingCompleted(onboardingData);
    router.push('/dashboard/school');
  };

  return (
    <div data-vertical="school" className="chronos-wizard-shell py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <VerticalOnboardingBanner vertical="school" />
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
            <WelcomeStep data={onboardingData} setData={handleSetData} onNext={handleNext} />
          )}
          {currentStep === 'institution' && (
            <InstitutionStep
              data={onboardingData}
              setData={handleSetData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'teachers' && (
            <TeachersStep
              data={onboardingData}
              setData={handleSetData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'rules' && (
            <RulesStep
              data={onboardingData}
              setData={handleSetData}
              onNext={handleNext}
              onBack={handleBack}
            />
          )}
          {currentStep === 'parentPortal' && (
            <ParentPortalStep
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

function WelcomeStep({ data, setData, onNext }: StepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">
        Mejora el Bienestar Estudiantil y el Foco en Clase
      </h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura ByeBut Schools para mejorar resultados académicos, engagement parental y reporting
        ESG.
      </p>

      <div className="mb-8">
        <span className="block text-sm font-medium text-slate-200 mb-4">
          ¿Cuál es tu prioridad principal?
        </span>
        <div className="grid grid-cols-2 gap-4">
          {[
            { value: 'focus', label: 'Focus en Clase', desc: 'Mejora resultados académicos' },
            { value: 'parent', label: 'Parent Engagement', desc: 'Portal para padres' },
            { value: 'esg', label: 'ESG Reporting', desc: 'Automatización de compliance' },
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
                  ? 'border-green-600 bg-emerald-500/10'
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

function InstitutionStep({ data, setData, onNext, onBack }: StepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura tu Institución</h1>
      <p className="text-lg text-zinc-400 mb-8">Ingresa los datos básicos de tu escuela.</p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-nombre-de-la-escuela"
          >
            Nombre de la escuela
          </label>
          <input
            id="fld-nombre-de-la-escuela"
            type="text"
            value={data.institution.name}
            onChange={(e) =>
              setData({ ...data, institution: { ...data.institution, name: e.target.value } })
            }
            placeholder="Academia Nacional"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-cantidad-de-estudiantes"
          >
            Cantidad de estudiantes
          </label>
          <input
            id="fld-cantidad-de-estudiantes"
            type="number"
            value={data.institution.students}
            onChange={(e) =>
              setData({
                ...data,
                institution: { ...data.institution, students: parseInt(e.target.value) },
              })
            }
            min="50"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-200 mb-2" htmlFor="fld-grados">
            Grados
          </label>
          <select
            id="fld-grados"
            value={data.institution.grades}
            onChange={(e) =>
              setData({ ...data, institution: { ...data.institution, grades: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          >
            <option value="1-6">Primaria (1-6)</option>
            <option value="7-12">Secundaria (7-12)</option>
            <option value="1-12">Primaria + Secundaria (1-12)</option>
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

function TeachersStep({ data, setData, onNext, onBack }: StepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Profesores</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Configura acceso para profesores y administradores.
      </p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-email-de-administrador"
          >
            Email de administrador
          </label>
          <input
            id="fld-email-de-administrador"
            type="email"
            value={data.teachers.adminEmail}
            onChange={(e) =>
              setData({ ...data, teachers: { ...data.teachers, adminEmail: e.target.value } })
            }
            placeholder="admin@escuela.edu"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-cantidad-de-profesores"
          >
            Cantidad de profesores
          </label>
          <input
            id="fld-cantidad-de-profesores"
            type="number"
            value={data.teachers.teacherCount}
            onChange={(e) =>
              setData({
                ...data,
                teachers: { ...data.teachers, teacherCount: parseInt(e.target.value) },
              })
            }
            min="1"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          />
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

function RulesStep({ data, setData, onNext, onBack }: StepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Configura Reglas Estudiantiles</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Define reglas de uso de dispositivos durante clase y breaks.
      </p>

      <div className="space-y-6">
        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-screen-time-durante-clase-hora"
          >
            Screen time durante clase (horas/día)
          </label>
          <input
            id="fld-screen-time-durante-clase-hora"
            type="number"
            value={data.rules.screenTimeClass}
            onChange={(e) =>
              setData({
                ...data,
                rules: { ...data.rules, screenTimeClass: parseInt(e.target.value) },
              })
            }
            min="0"
            max="8"
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          />
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-apps-permitidas-durante-breaks"
          >
            Apps permitidas durante breaks
          </label>
          <select
            id="fld-apps-permitidas-durante-breaks"
            value={data.rules.allowedAppsBreaks}
            onChange={(e) =>
              setData({ ...data, rules: { ...data.rules, allowedAppsBreaks: e.target.value } })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          >
            <option value="all">Todas las apps</option>
            <option value="educational">Solo apps educativas</option>
            <option value="custom">Custom list</option>
          </select>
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
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          >
            <option value="basic">Básico</option>
            <option value="advanced">Avanzado</option>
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

function ParentPortalStep({ data, setData, onNext, onBack }: StepProps) {
  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Setup Parent Portal</h1>
      <p className="text-lg text-zinc-400 mb-8">Configura acceso para padres y notificaciones.</p>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg">
          <div>
            <div className="font-semibold text-zinc-100">Habilitar Parent Portal</div>
            <div className="text-sm text-zinc-400">Acceso real-time para padres</div>
          </div>
          <button
            onClick={() =>
              setData({
                ...data,
                parentPortal: { ...data.parentPortal, enabled: !data.parentPortal.enabled },
              })
            }
            className={`w-12 h-6 rounded-full transition-colors ${
              data.parentPortal.enabled ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'
            }`}
          >
            <div
              className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${
                data.parentPortal.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between p-4 bg-zinc-950 rounded-lg">
          <div>
            <div className="font-semibold text-zinc-100">Notificaciones a Padres</div>
            <div className="text-sm text-zinc-400">Alertas de wellbeing y comportamiento</div>
          </div>
          <button
            onClick={() =>
              setData({
                ...data,
                parentPortal: {
                  ...data.parentPortal,
                  notifications: !data.parentPortal.notifications,
                },
              })
            }
            className={`w-12 h-6 rounded-full transition-colors ${
              data.parentPortal.notifications ? 'bg-[var(--chronos-accent)]' : 'bg-slate-700'
            }`}
          >
            <div
              className={`w-5 h-5 bg-zinc-900 rounded-full transform transition-transform ${
                data.parentPortal.notifications ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div>
          <label
            className="block text-sm font-medium text-slate-200 mb-2"
            htmlFor="fld-permisos-de-padres"
          >
            Permisos de Padres
          </label>
          <select
            id="fld-permisos-de-padres"
            value={data.parentPortal.parentPermissions}
            onChange={(e) =>
              setData({
                ...data,
                parentPortal: { ...data.parentPortal, parentPermissions: e.target.value },
              })
            }
            className="w-full px-4 py-2 border border-zinc-700 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-green-500"
          >
            <option value="view">Solo ver</option>
            <option value="control">Ver + Control</option>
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

function FeaturesStep({ data, setData, onNext, onBack }: StepProps) {
  const features = [
    {
      key: 'energyTracking' as const,
      label: 'Energy Tracking',
      desc: 'Seguimiento de consumo y ahorro medido',
    },
    { key: 'esgReporting' as const, label: 'ESG Reporting', desc: 'Automatización de compliance' },
    {
      key: 'studentWellbeing' as const,
      label: 'Student Wellbeing',
      desc: 'Analytics de wellbeing',
    },
  ];

  return (
    <div>
      <h1 className="text-3xl font-bold text-zinc-100 mb-4">Habilita Features</h1>
      <p className="text-lg text-zinc-400 mb-8">
        Activa tracking de energía, ESG reporting y wellbeing analytics.
      </p>

      <div className="space-y-4">
        {features.map((feature) => (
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
}: {
  data: SchoolOnboardingData;
  onComplete: () => void;
  onSkip?: () => void;
}) {
  return (
    <div>
      <div className="text-center mb-8">
        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <Check className="w-10 h-10 text-emerald-300" />
        </div>
        <h1 className="text-3xl font-bold text-zinc-100 mb-4">
          ¡Configuración Schools Completada!
        </h1>
        <p className="text-lg text-zinc-400">
          Tu escuela está lista para mejorar wellbeing estudiantil y focus en clase.
        </p>
      </div>

      <div className="bg-zinc-950 rounded-lg p-6 mb-8">
        <h2 className="text-lg font-semibold text-zinc-100 mb-4">Resumen de Configuración</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Escuela:</span>
            <span className="text-zinc-100 font-medium">{data.institution.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Estudiantes:</span>
            <span className="text-zinc-100 font-medium">{data.institution.students}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Grados:</span>
            <span className="text-zinc-100 font-medium">{data.institution.grades}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Prioridad:</span>
            <span className="text-zinc-100 font-medium">{data.priority}</span>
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
            <strong>Pilot activado:</strong> Tienes 60 días gratis de ByeBut Schools. Focus
            improvement esperado: 23%, Parent engagement mejorado.
          </div>
        </div>
      </div>

      <button
        onClick={onComplete}
        className="w-full chronos-sheen bg-[var(--chronos-accent)] text-zinc-950 font-semibold py-3 rounded-lg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 transition-colors"
      >
        Ir al Dashboard Schools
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
