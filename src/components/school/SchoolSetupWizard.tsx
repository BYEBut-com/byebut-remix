/**
 * SchoolSetupWizard.tsx
 * Wizard de instalación para instituciones educativas
 * 4 pasos: Institución → Docentes → Instalar agentes → Verificar
 */

import { useState, useEffect } from 'react';
import {
  Building2, Users, Download, CheckCircle2, ArrowRight, X, QrCode,
  Monitor, Smartphone, ChevronRight, AlertCircle, Loader2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// ─── Types ──────────────────────────────────────────────────────────────────

type WizardStep = 'institution' | 'teachers' | 'install' | 'verify';

interface InstitutionData {
  name: string;
  country: string;
  studentCount: number;
  contactEmail: string;
  contactPhone?: string;
}

interface TeacherData {
  name: string;
  email: string;
}

// ─── Platform Detection (reutilizado de InstallWizard) ─────────────────────

function detectPlatform(): 'windows' | 'mac' | 'linux' | 'mobile' {
  if (typeof navigator === 'undefined') return 'windows';

  const ua = navigator.userAgent;
  const uaLower = ua.toLowerCase();

  if (/iphone|ipod|ipad|android/i.test(ua)) return 'mobile';
  if (/mac os x|macintosh/i.test(ua)) return 'mac';
  if (/win(dows|32|64|nt|ce)/i.test(ua)) return 'windows';
  if (/linux/i.test(uaLower) && !/android/i.test(uaLower)) return 'linux';

  return 'windows';
}

// ─── Progress Bar ───────────────────────────────────────────────────────────

function ProgressBar({ progress }: { progress: number }) {
  return (
    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
      <div
        className="h-full bg-gradient-to-r from-teal-500 to-emerald-500 rounded-full transition-all duration-700 ease-out"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

// ─── Step Indicator ─────────────────────────────────────────────────────────

function StepIndicator({ steps, current }: { steps: WizardStep[]; current: WizardStep }) {
  const labels: Record<WizardStep, string> = {
    institution: 'Institución',
    teachers: 'Docentes',
    install: 'Instalar',
    verify: 'Verificar'
  };

  const idx = steps.indexOf(current);

  return (
    <div className="flex items-center justify-between mb-8">
      {steps.map((step, i) => (
        <div key={step} className="flex items-center flex-1">
          <div className="flex flex-col items-center">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 ${
                i <= idx
                  ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-white'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              {i < idx ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <span className="font-bold text-sm">{i + 1}</span>
              )}
            </div>
            <span
              className={`text-xs mt-2 font-semibold ${
                i <= idx ? 'text-teal-400' : 'text-slate-600'
              }`}
            >
              {labels[step]}
            </span>
          </div>
          {i < steps.length - 1 && (
            <div
              className={`flex-1 h-0.5 mx-2 transition-all duration-300 ${
                i < idx ? 'bg-teal-500' : 'bg-slate-800'
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Step 1: Institution Form ───────────────────────────────────────────────

function InstitutionStep({
  data,
  onChange,
  onNext
}: {
  data: InstitutionData;
  onChange: (data: InstitutionData) => void;
  onNext: () => void;
}) {
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!data.name.trim()) errs.name = 'El nombre es obligatorio';
    if (!data.country.trim()) errs.country = 'El país es obligatorio';
    if (data.studentCount < 1) errs.studentCount = 'Debe ser al menos 1';
    if (!data.contactEmail.trim()) errs.contactEmail = 'El email es obligatorio';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contactEmail)) errs.contactEmail = 'Email inválido';
    
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = () => {
    if (validate()) {
      onNext();
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center mb-6">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-500 flex items-center justify-center">
          <Building2 className="w-8 h-8 text-white" />
        </div>
        <h3 className="text-2xl font-black text-white mb-2">Datos de la institución</h3>
        <p className="text-slate-400 text-sm">Completá la información básica de tu escuela</p>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-sm font-semibold text-slate-300 block mb-2">
            Nombre de la institución *
          </label>
          <input
            type="text"
            value={data.name}
            onChange={e => onChange({ ...data, name: e.target.value })}
            placeholder="Ej: Colegio San Martín"
            className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
          />
          {errors.name && (
            <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {errors.name}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">País *</label>
            <select
              value={data.country}
              onChange={e => onChange({ ...data, country: e.target.value })}
              className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
            >
              <option value="">Seleccioná</option>
              <option value="AR">Argentina</option>
              <option value="UY">Uruguay</option>
              <option value="CL">Chile</option>
              <option value="BR">Brasil</option>
              <option value="MX">México</option>
              <option value="CO">Colombia</option>
              <option value="PE">Perú</option>
              <option value="OTHER">Otro</option>
            </select>
            {errors.country && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {errors.country}
              </p>
            )}
          </div>

          <div>
            <label className="text-sm font-semibold text-slate-300 block mb-2">
              Cantidad de alumnos *
            </label>
            <input
              type="number"
              value={data.studentCount || ''}
              onChange={e => onChange({ ...data, studentCount: parseInt(e.target.value) || 0 })}
              placeholder="450"
              min="1"
              className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
            />
            {errors.studentCount && (
              <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {errors.studentCount}
              </p>
            )}
          </div>
        </div>

        <div>
          <label className="text-sm font-semibold text-slate-300 block mb-2">
            Email de contacto *
          </label>
          <input
            type="email"
            value={data.contactEmail}
            onChange={e => onChange({ ...data, contactEmail: e.target.value })}
            placeholder="director@colegio.edu.ar"
            className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
          />
          {errors.contactEmail && (
            <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              {errors.contactEmail}
            </p>
          )}
        </div>

        <div>
          <label className="text-sm font-semibold text-slate-300 block mb-2">
            Teléfono (opcional)
          </label>
          <input
            type="tel"
            value={data.contactPhone || ''}
            onChange={e => onChange({ ...data, contactPhone: e.target.value })}
            placeholder="+54 11 1234-5678"
            className="w-full px-4 py-3 bg-slate-800 border border-slate-600 rounded-xl text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 transition-all"
          />
        </div>
      </div>

      <button
        onClick={handleSubmit}
        className="w-full py-4 px-6 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-base rounded-xl shadow-lg hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
      >
        Continuar
        <ArrowRight className="w-5 h-5" />
      </button>
    </div>
  );
}

// ─── Step 2: Teachers ────────────────────────────────────────────────────────

function TeachersStep({
  teachers,
  onChange,
  onNext
}: {
  teachers: TeacherData[];
  onChange: (teachers: TeacherData[]) => void;
  onNext: () => void;
}) {
  const addTeacher = () => {
    onChange([...teachers, { name: '', email: '' }]);
  };

  const updateTeacher = (idx: number, data: TeacherData) => {
    const updated = [...teachers];
    updated[idx] = data;
    onChange(updated);
  };

  const removeTeacher = (idx: number) => {
    onChange(teachers.filter((_, i) => i !== idx));
  };

  const canContinue = teachers.length > 0 && teachers.every(t => t.name.trim() && t.email.trim());

  return (
    <div className="space-y-6">
      <div className="text-center mb-6">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
          <Users className="w-8 h-8 text-white" />
        </div>
        <h3 className="text-2xl font-black text-white mb-2">Agregar docentes</h3>
        <p className="text-slate-400 text-sm">Cada docente tendrá acceso a su panel de control</p>
      </div>

      <div className="space-y-3">
        {teachers.map((teacher, idx) => (
          <div key={idx} className="flex items-start gap-3 p-4 bg-slate-800/40 rounded-xl border border-slate-700">
            <div className="flex-1 space-y-3">
              <input
                type="text"
                value={teacher.name}
                onChange={e => updateTeacher(idx, { ...teacher, name: e.target.value })}
                placeholder="Nombre del docente"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
              />
              <input
                type="email"
                value={teacher.email}
                onChange={e => updateTeacher(idx, { ...teacher, email: e.target.value })}
                placeholder="email@colegio.edu.ar"
                className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
              />
            </div>
            <button
              onClick={() => removeTeacher(idx)}
              className="w-8 h-8 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <button
        onClick={addTeacher}
        className="w-full py-3 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-600 hover:border-slate-500 text-slate-300 font-semibold rounded-xl transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
      >
        <Users className="w-4 h-4" />
        Agregar otro docente
      </button>

      <button
        onClick={onNext}
        disabled={!canContinue}
        className="w-full py-4 px-6 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 disabled:from-slate-700 disabled:to-slate-700 disabled:cursor-not-allowed text-white font-black text-base rounded-xl shadow-lg hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
      >
        Continuar
        <ArrowRight className="w-5 h-5" />
      </button>
    </div>
  );
}

// ─── Step 3: Install Agents ─────────────────────────────────────────────────

function InstallStep({ onNext }: { onNext: () => void }) {
  const platform = detectPlatform();
  const [selectedPlatform, setSelectedPlatform] = useState<'windows' | 'mobile'>(
    platform === 'mobile' ? 'mobile' : 'windows'
  );

  const downloadUrls = {
    windows: '/api/downloads/windows/byebut-student-agent.exe',
    mobile: 'https://byebut.app/qr/student-agent'
  };

  const handleDownload = () => {
    if (selectedPlatform === 'mobile') {
      // Mostrar QR o abrir link
      window.open(downloadUrls.mobile, '_blank');
    } else {
      // Descargar .exe
      const link = document.createElement('a');
      link.href = downloadUrls.windows;
      link.setAttribute('download', '');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center mb-6">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
          <Download className="w-8 h-8 text-white" />
        </div>
        <h3 className="text-2xl font-black text-white mb-2">Instalar en dispositivos</h3>
        <p className="text-slate-400 text-sm">Instalá ByeBut en las computadoras de los alumnos</p>
      </div>

      {/* Platform selector */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => setSelectedPlatform('windows')}
          className={`p-4 rounded-xl border transition-all duration-200 cursor-pointer ${
            selectedPlatform === 'windows'
              ? 'bg-teal-500/15 border-teal-500/60 text-teal-300'
              : 'bg-slate-800/60 border-slate-700/50 text-slate-400 hover:border-slate-600'
          }`}
        >
          <Monitor className="w-6 h-6 mx-auto mb-2" />
          <p className="text-sm font-semibold">Windows</p>
        </button>

        <button
          onClick={() => setSelectedPlatform('mobile')}
          className={`p-4 rounded-xl border transition-all duration-200 cursor-pointer ${
            selectedPlatform === 'mobile'
              ? 'bg-teal-500/15 border-teal-500/60 text-teal-300'
              : 'bg-slate-800/60 border-slate-700/50 text-slate-400 hover:border-slate-600'
          }`}
        >
          <Smartphone className="w-6 h-6 mx-auto mb-2" />
          <p className="text-sm font-semibold">Android</p>
        </button>
      </div>

      {/* Instrucciones visuales */}
      <div className="bg-slate-800/40 rounded-xl p-5 space-y-3">
        <p className="text-sm font-bold text-slate-300 flex items-center gap-2">
          <ChevronRight className="w-4 h-4 text-teal-400" />
          Instrucciones de instalación
        </p>
        {selectedPlatform === 'windows' ? (
          <ol className="space-y-2 text-sm text-slate-400 list-decimal list-inside">
            <li>Descargá el instalador (.exe) haciendo clic abajo</li>
            <li>Ejecutá el archivo descargado como Administrador</li>
            <li>Seguí las instrucciones en pantalla</li>
            <li>El agente se registra automáticamente</li>
          </ol>
        ) : (
          <ol className="space-y-2 text-sm text-slate-400 list-decimal list-inside">
            <li>Escaneá el código QR con el dispositivo del alumno</li>
            <li>Descargá la app desde Google Play</li>
            <li>Abrí la app e ingresá el código de la institución</li>
            <li>¡Listo! El dispositivo queda conectado</li>
          </ol>
        )}
      </div>

      {/* Download button */}
      <button
        onClick={handleDownload}
        className="w-full py-4 px-6 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-black text-base rounded-xl shadow-lg hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
      >
        {selectedPlatform === 'mobile' ? (
          <>
            <QrCode className="w-5 h-5" />
            Ver código QR
          </>
        ) : (
          <>
            <Download className="w-5 h-5" />
            Descargar instalador
          </>
        )}
      </button>

      <button
        onClick={onNext}
        className="w-full py-3 px-4 bg-slate-700 hover:bg-slate-600 text-slate-300 font-semibold rounded-xl transition-all cursor-pointer"
      >
        Ya instalé en los dispositivos →
      </button>
    </div>
  );
}

// ─── Step 4: Verify ──────────────────────────────────────────────────────────

function VerifyStep({ onComplete }: { onComplete: () => void }) {
  const [checking, setChecking] = useState(true);
  const [devicesConnected, setDevicesConnected] = useState(0);

  useEffect(() => {
    // Simular verificación
    const timer = setTimeout(() => {
      setChecking(false);
      setDevicesConnected(3); // Mock - en producción consultar API
    }, 2000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-6">
      <div className="text-center mb-6">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center">
          {checking ? (
            <Loader2 className="w-8 h-8 text-white animate-spin" />
          ) : (
            <CheckCircle2 className="w-8 h-8 text-white" />
          )}
        </div>
        <h3 className="text-2xl font-black text-white mb-2">
          {checking ? 'Verificando dispositivos...' : '¡Configuración completa!'}
        </h3>
        <p className="text-slate-400 text-sm">
          {checking
            ? 'Buscando dispositivos conectados'
            : `Detectamos ${devicesConnected} dispositivos conectados`}
        </p>
      </div>

      {!checking && (
        <>
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-5 text-center">
            <p className="text-emerald-300 font-bold mb-2">
              ✅ ¡Todo listo para empezar!
            </p>
            <p className="text-sm text-slate-400">
              Los dispositivos están conectados y los docentes pueden acceder a sus aulas
            </p>
          </div>

          <button
            onClick={onComplete}
            className="w-full py-4 px-6 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-base rounded-xl shadow-lg hover:scale-[1.02] active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
          >
            Ir al panel de control
            <ArrowRight className="w-5 h-5" />
          </button>
        </>
      )}

      {checking && (
        <div className="space-y-2">
          <ProgressBar progress={66} />
          <p className="text-xs text-center text-slate-500">
            Esto puede tomar unos segundos...
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────────────────

export default function SchoolSetupWizard({ onClose }: { onClose?: () => void }) {
  const navigate = useNavigate();
  const steps: WizardStep[] = ['institution', 'teachers', 'install', 'verify'];
  const [currentStep, setCurrentStep] = useState<WizardStep>('institution');
  const [institutionData, setInstitutionData] = useState<InstitutionData>({
    name: '',
    country: '',
    studentCount: 0,
    contactEmail: ''
  });
  const [teachers, setTeachers] = useState<TeacherData[]>([{ name: '', email: '' }]);

  const stepIndex = steps.indexOf(currentStep);
  const progress = ((stepIndex + 1) / steps.length) * 100;

  const handleNext = () => {
    const idx = steps.indexOf(currentStep);
    if (idx < steps.length - 1) {
      setCurrentStep(steps[idx + 1]);
    }
  };

  const handleComplete = () => {
    // En producción: guardar datos en backend
    navigate('/school-dashboard');
  };

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      navigate('/');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-3xl font-black text-white">Configuración inicial</h2>
            <button
              onClick={handleClose}
              className="w-10 h-10 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <ProgressBar progress={progress} />
        </div>

        {/* Step Indicator */}
        <StepIndicator steps={steps} current={currentStep} />

        {/* Step Content */}
        <div className="bg-slate-900/60 backdrop-blur border border-slate-800 rounded-2xl p-8">
          {currentStep === 'institution' && (
            <InstitutionStep
              data={institutionData}
              onChange={setInstitutionData}
              onNext={handleNext}
            />
          )}
          {currentStep === 'teachers' && (
            <TeachersStep teachers={teachers} onChange={setTeachers} onNext={handleNext} />
          )}
          {currentStep === 'install' && <InstallStep onNext={handleNext} />}
          {currentStep === 'verify' && <VerifyStep onComplete={handleComplete} />}
        </div>
      </div>
    </div>
  );
}
