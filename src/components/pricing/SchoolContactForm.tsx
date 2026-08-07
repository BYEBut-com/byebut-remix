/**
 * SchoolContactForm — Formulario de contacto para planes escolares
 * ────────────────────────────────────────────────────────────────
 * Usado por: School Institutional, School On-Premise, School Public/Ceibal
 * Sin checkout activo — deriva al equipo de ventas B2B/B2G
 */
import { useState } from 'react';
import {
  GraduationCap, Send, CheckCircle2, X, AlertCircle,
  Building2, Users, Globe, Phone, Mail, FileText, ArrowLeft,
} from 'lucide-react';

type SchoolType = 'school-pilot' | 'school-basic' | 'school-institutional' | 'school-onpremise' | 'school-public';

interface SchoolContactFormProps {
  planId?: SchoolType;
  onClose?: () => void;
}

const PLAN_LABELS: Record<SchoolType, { label: string; color: string; description: string }> = {
  'school-pilot':          { label: 'Piloto Gratuito (60 días)',       color: 'emerald', description: 'Sin costo. Sin tarjeta. Hasta 50 alumnos.' },
  'school-basic':          { label: 'Plan Básico — $1.50/alumno/año',  color: 'teal',    description: 'Desde 50 alumnos. Cotización personalizada.' },
  'school-institutional':  { label: 'Plan Institucional — $2.50/alumno/año', color: 'teal', description: 'Desde 100 alumnos. Respuesta en 24 hs.' },
  'school-onpremise':      { label: 'On-Premise / Red de Colegios',    color: 'violet',  description: 'Precio a medida. Instalación en tus servidores.' },
  'school-public':         { label: 'Escuela Pública / Plan Ceibal',   color: 'blue',    description: 'Propuesta institucional B2G. Datos en Uruguay.' },
};

type Step = 'form' | 'sending' | 'success' | 'error';

export default function SchoolContactForm({ planId = 'school-institutional', onClose }: SchoolContactFormProps) {
  const plan = PLAN_LABELS[planId];

  const [step,       setStep]       = useState<Step>('form');
  const [errorMsg,   setErrorMsg]   = useState('');

  const [form, setForm] = useState({
    institutionName: '',
    role:            '',
    email:           '',
    phone:           '',
    country:         'Uruguay',
    studentCount:    '',
    message:         '',
  });

  const [errors, setErrors] = useState<Partial<typeof form>>({});

  const update = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setErrors((er) => ({ ...er, [key]: '' }));
  };

  const validate = () => {
    const errs: Partial<typeof form> = {};
    if (!form.institutionName.trim()) errs.institutionName = 'Requerido';
    if (!form.role.trim())            errs.role            = 'Requerido';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Email inválido';
    if (!form.studentCount.trim() || isNaN(Number(form.studentCount))) errs.studentCount = 'Ingresá un número';
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setStep('sending');
    try {
      // POST al endpoint de contact (manejo server-side con email)
      const res = await fetch('/api/schools/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, planId, planLabel: plan.label }),
      });
      if (!res.ok) throw new Error('Error del servidor');
      setStep('success');
    } catch (err: any) {
      setErrorMsg('No pudimos enviar tu solicitud. Por favor escribinos a hola@byebut.com');
      setStep('error');
    }
  };

  const colorMap: Record<string, { badge: string; border: string; button: string }> = {
    emerald: { badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25', border: 'border-emerald-500/50', button: 'from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500' },
    teal:    { badge: 'bg-teal-500/15 text-teal-300 border-teal-500/25',           border: 'border-teal-500/50',    button: 'from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500'   },
    violet:  { badge: 'bg-violet-500/15 text-violet-300 border-violet-500/25',     border: 'border-violet-500/50',  button: 'from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500' },
    blue:    { badge: 'bg-blue-500/15 text-blue-300 border-blue-500/25',           border: 'border-blue-500/50',    button: 'from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500'     },
  };
  const colors = colorMap[plan.color] ?? colorMap.teal;

  const Field = ({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) => (
    <div>
      <label htmlFor={id} className="block text-xs font-bold text-slate-300 mb-1.5">{label}</label>
      {children}
      {error && <p className="text-red-400 text-xs mt-1 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{error}</p>}
    </div>
  );

  const inputClass = (err?: string) =>
    `w-full px-4 py-2.5 rounded-xl bg-slate-800 border text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all ${err ? 'border-red-500' : 'border-slate-700'}`;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto" role="dialog" aria-modal="true">
      <div className="relative w-full max-w-lg bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 rounded-3xl border border-slate-700/60 shadow-2xl my-4">

        {/* Fondo deco */}
        <div className="absolute -top-16 -right-16 w-56 h-56 bg-teal-500/6 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between px-7 pt-7 pb-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-white font-black text-sm">Contacto para Escuelas</p>
              <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full border text-[10px] font-black uppercase ${colors.badge}`}>
                {plan.label}
              </span>
            </div>
          </div>
          {onClose && (
            <button id="school-contact-close" onClick={onClose} className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-all cursor-pointer" aria-label="Cerrar">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="relative z-10 px-7 py-6">

          {step === 'form' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-slate-400 text-sm">{plan.description} Completá el formulario y te contactamos en menos de 24 horas hábiles.</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field id="sc-institution" label="Nombre de la institución" error={errors.institutionName}>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input id="sc-institution" type="text" value={form.institutionName} onChange={update('institutionName')} placeholder="Colegio San Martín" className={`${inputClass(errors.institutionName)} pl-9`} />
                  </div>
                </Field>

                <Field id="sc-role" label="Tu rol" error={errors.role}>
                  <div className="relative">
                    <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <select id="sc-role" value={form.role} onChange={update('role')} className={`${inputClass(errors.role)} pl-9 appearance-none`}>
                      <option value="">Seleccioná tu rol</option>
                      <option value="director">Director/a</option>
                      <option value="tic">Responsable TIC</option>
                      <option value="docente">Docente</option>
                      <option value="administrativo">Administrativo/a</option>
                      <option value="rector">Rector/a</option>
                      <option value="otro">Otro</option>
                    </select>
                  </div>
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field id="sc-email" label="Email de contacto" error={errors.email}>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input id="sc-email" type="email" autoComplete="email" value={form.email} onChange={update('email')} placeholder="director@colegio.uy" className={`${inputClass(errors.email)} pl-9`} />
                  </div>
                </Field>

                <Field id="sc-phone" label="Teléfono (opcional)">
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input id="sc-phone" type="tel" value={form.phone} onChange={update('phone')} placeholder="+598 99 123 456" className={`${inputClass()} pl-9`} />
                  </div>
                </Field>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field id="sc-country" label="País">
                  <div className="relative">
                    <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <select id="sc-country" value={form.country} onChange={update('country')} className={`${inputClass()} pl-9 appearance-none`}>
                      <option>Uruguay</option>
                      <option>Argentina</option>
                      <option>Chile</option>
                      <option>Brasil</option>
                      <option>México</option>
                      <option>Colombia</option>
                      <option>Perú</option>
                      <option>Otro</option>
                    </select>
                  </div>
                </Field>

                <Field id="sc-students" label="Cantidad de alumnos aprox." error={errors.studentCount}>
                  <div className="relative">
                    <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input id="sc-students" type="number" min="1" value={form.studentCount} onChange={update('studentCount')} placeholder="250" className={`${inputClass(errors.studentCount)} pl-9`} />
                  </div>
                </Field>
              </div>

              <Field id="sc-message" label="¿Algo que quieras contarnos? (opcional)">
                <div className="relative">
                  <FileText className="absolute left-3 top-3.5 w-4 h-4 text-slate-500" />
                  <textarea id="sc-message" rows={3} value={form.message} onChange={update('message')} placeholder="Contexto de tu institución, urgencias, requerimientos especiales…" className={`${inputClass()} pl-9 resize-none`} />
                </div>
              </Field>

              <button
                id="school-contact-submit"
                type="submit"
                className={`group relative w-full py-4 rounded-2xl bg-gradient-to-r ${colors.button} text-white font-black text-sm shadow-xl transition-all hover:scale-[1.02] active:scale-95 overflow-hidden cursor-pointer`}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                <span className="relative flex items-center justify-center gap-2">
                  <Send className="w-4 h-4" /> Enviar solicitud
                </span>
              </button>

              <p className="text-center text-slate-600 text-xs">
                Respondemos en menos de 24 hs hábiles · Sin spam · Sin presiones
              </p>
            </form>
          )}

          {step === 'sending' && (
            <div className="flex flex-col items-center justify-center py-16 space-y-4">
              <div className="w-14 h-14 rounded-full bg-teal-500/15 flex items-center justify-center animate-pulse">
                <Send className="w-7 h-7 text-teal-400 animate-bounce" />
              </div>
              <p className="text-white font-bold">Enviando tu solicitud…</p>
            </div>
          )}

          {step === 'success' && (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-4">
              <div className="w-20 h-20 rounded-full bg-teal-500/20 flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10 text-teal-400" />
              </div>
              <p className="text-white font-black text-2xl">¡Recibimos tu solicitud!</p>
              <p className="text-slate-400 text-sm max-w-xs">
                Un especialista de ByeBut para instituciones educativas se va a contactar con vos en las próximas 24 horas hábiles.
              </p>
              <div className="px-4 py-3 rounded-xl bg-slate-800/60 border border-slate-700 text-sm text-slate-300">
                <span className="font-bold text-white">{form.email}</span>
              </div>
              {onClose && (
                <button onClick={onClose} className="mt-2 px-6 py-2.5 rounded-2xl border border-slate-600 text-slate-300 font-bold text-sm hover:bg-slate-800 transition-all cursor-pointer">
                  Cerrar
                </button>
              )}
            </div>
          )}

          {step === 'error' && (
            <div className="space-y-5">
              <div className="flex flex-col items-center text-center py-8 space-y-3">
                <AlertCircle className="w-10 h-10 text-red-400" />
                <p className="text-white font-bold">No pudimos enviar</p>
                <p className="text-slate-400 text-sm">{errorMsg}</p>
              </div>
              <button onClick={() => setStep('form')} className="w-full py-3 rounded-2xl border border-slate-600 text-white font-bold text-sm hover:bg-slate-800 transition-all cursor-pointer flex items-center justify-center gap-2 cursor-pointer">
                <ArrowLeft className="w-4 h-4" /> Volver al formulario
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
