import { useState } from 'react';
import {
  User, Mail, Building2, Users, Briefcase, Target, Phone, CheckCircle2,
  AlertCircle, Zap, ArrowRight, ChevronDown
} from 'lucide-react';

export interface CorporateFormData {
  name: string;
  email: string;
  company: string;
  companySize: string;
  industry: string;
  goals: string;
  phone?: string;
  message?: string;
}

interface CorporateContactFormProps {
  onSubmit?: (data: CorporateFormData) => void;
  buttonText?: string;
  successMessage?: string;
  className?: string;
}

export default function CorporateContactForm({
  onSubmit,
  buttonText = 'Solicitar Demo Corporativa',
  successMessage = '¡Gracias por tu interés!',
  className = '',
}: CorporateContactFormProps) {
  const [form, setForm] = useState<CorporateFormData>({
    name: '',
    email: '',
    company: '',
    companySize: '',
    industry: '',
    goals: '',
    phone: '',
    message: '',
  });

  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof CorporateFormData, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof CorporateFormData, boolean>>>({});

  const validate = (): boolean => {
    const errs: typeof errors = {};
    if (!form.name.trim()) errs.name = 'Requerido';
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) errs.email = 'Email inválido';
    if (!form.company.trim()) errs.company = 'Requerido';
    if (!form.companySize) errs.companySize = 'Requerido';
    if (!form.industry) errs.industry = 'Requerido';
    setErrors(errs);
    // Mark all required fields as touched when validating on submit
    setTouched({
      name: true,
      email: true,
      company: true,
      companySize: true,
      industry: true,
    });
    return Object.keys(errs).length === 0;
  };

  const handleBlur = (field: keyof CorporateFormData) => {
    setTouched({ ...touched, [field]: true });
    // Validate single field
    const fieldErrors: typeof errors = {};
    if (field === 'name' && !form.name.trim()) fieldErrors.name = 'Requerido';
    if (field === 'email' && (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email))) {
      fieldErrors.email = 'Email inválido';
    }
    if (field === 'company' && !form.company.trim()) fieldErrors.company = 'Requerido';
    if (field === 'companySize' && !form.companySize) fieldErrors.companySize = 'Requerido';
    if (field === 'industry' && !form.industry) fieldErrors.industry = 'Requerido';
    
    setErrors(prev => ({ ...prev, ...fieldErrors }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    
    setSubmitted(true);
    if (onSubmit) {
      onSubmit(form);
    }
  };

  const field =
    'w-full px-4 py-3 bg-slate-800/60 border border-slate-700 rounded-xl text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/30 transition-all';

  const errorClass = 'border-red-500/60 focus:border-red-500 focus:ring-red-500/30';
  const successClass = 'border-emerald-500/60';

  if (submitted) {
    return (
      <div className={`flex flex-col items-center gap-5 py-12 text-center ${className}`} role="status" aria-live="polite">
        <div className="w-20 h-20 rounded-full bg-blue-500/10 border border-blue-500/30 flex items-center justify-center">
          <CheckCircle2 className="w-10 h-10 text-blue-400" aria-hidden="true" />
        </div>
        <h3 className="text-xl font-black text-white">{successMessage}</h3>
        <p className="text-slate-400 text-sm max-w-sm">
          Te contactaremos dentro de 24 horas hábiles con un plan personalizado.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className={`space-y-5 ${className}`}>
      {/* Name + Email Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="corp-name" className="block text-xs font-semibold text-slate-400 mb-1.5">
            <User className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
            Tu nombre <span aria-label="requerido" className="text-red-400">*</span>
          </label>
          <div className="relative">
            <input
              id="corp-name"
              type="text"
              required
              aria-required="true"
              aria-invalid={touched.name && errors.name ? "true" : "false"}
              aria-describedby={touched.name && errors.name ? "corp-name-error" : undefined}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              onBlur={() => handleBlur('name')}
              placeholder="Juan García"
              className={`${field} ${touched.name && errors.name ? errorClass : ''} ${
                touched.name && !errors.name && form.name ? successClass : ''
              }`}
            />
            {touched.name && errors.name && (
              <AlertCircle className="absolute right-3 top-3.5 w-4 h-4 text-red-400" aria-hidden="true" />
            )}
            {touched.name && !errors.name && form.name && (
              <CheckCircle2 className="absolute right-3 top-3.5 w-4 h-4 text-emerald-400" aria-hidden="true" />
            )}
          </div>
          {touched.name && errors.name && (
            <p id="corp-name-error" className="text-red-400 text-xs mt-1" role="alert">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="corp-email" className="block text-xs font-semibold text-slate-400 mb-1.5">
            <Mail className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
            Email <span aria-label="requerido" className="text-red-400">*</span>
          </label>
          <div className="relative">
            <input
              id="corp-email"
              type="email"
              required
              aria-required="true"
              aria-invalid={touched.email && errors.email ? "true" : "false"}
              aria-describedby={touched.email && errors.email ? "corp-email-error" : undefined}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              onBlur={() => handleBlur('email')}
              placeholder="juan@empresa.com"
              className={`${field} ${touched.email && errors.email ? errorClass : ''} ${
                touched.email && !errors.email && form.email ? successClass : ''
              }`}
            />
            {touched.email && errors.email && (
              <AlertCircle className="absolute right-3 top-3.5 w-4 h-4 text-red-400" aria-hidden="true" />
            )}
            {touched.email && !errors.email && form.email && (
              <CheckCircle2 className="absolute right-3 top-3.5 w-4 h-4 text-emerald-400" aria-hidden="true" />
            )}
          </div>
          {touched.email && errors.email && (
            <p id="corp-email-error" className="text-red-400 text-xs mt-1" role="alert">
              {errors.email}
            </p>
          )}
        </div>
      </div>

      {/* Company + Size Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="corp-company" className="block text-xs font-semibold text-slate-400 mb-1.5">
            <Building2 className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
            Empresa <span aria-label="requerido" className="text-red-400">*</span>
          </label>
          <div className="relative">
            <input
              id="corp-company"
              type="text"
              required
              aria-required="true"
              aria-invalid={touched.company && errors.company ? "true" : "false"}
              aria-describedby={touched.company && errors.company ? "corp-company-error" : undefined}
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              onBlur={() => handleBlur('company')}
              placeholder="TechCorp Latam"
              className={`${field} ${touched.company && errors.company ? errorClass : ''} ${
                touched.company && !errors.company && form.company ? successClass : ''
              }`}
            />
            {touched.company && errors.company && (
              <AlertCircle className="absolute right-3 top-3.5 w-4 h-4 text-red-400" aria-hidden="true" />
            )}
            {touched.company && !errors.company && form.company && (
              <CheckCircle2 className="absolute right-3 top-3.5 w-4 h-4 text-emerald-400" aria-hidden="true" />
            )}
          </div>
          {touched.company && errors.company && (
            <p id="corp-company-error" className="text-red-400 text-xs mt-1" role="alert">
              {errors.company}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="corp-size" className="block text-xs font-semibold text-slate-400 mb-1.5">
            <Users className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
            Tamaño <span aria-label="requerido" className="text-red-400">*</span>
          </label>
          <div className="relative">
            <select
              id="corp-size"
              required
              aria-required="true"
              aria-invalid={touched.companySize && errors.companySize ? "true" : "false"}
              aria-describedby={touched.companySize && errors.companySize ? "corp-size-error" : undefined}
              value={form.companySize}
              onChange={(e) => setForm({ ...form, companySize: e.target.value })}
              onBlur={() => handleBlur('companySize')}
              className={`${field} appearance-none pr-10 cursor-pointer ${
                touched.companySize && errors.companySize ? errorClass : ''
              } ${touched.companySize && !errors.companySize && form.companySize ? successClass : ''}`}
            >
              <option value="">— Seleccionar —</option>
              <option value="10-50">10-50 empleados</option>
              <option value="51-200">51-200 empleados</option>
              <option value="201-500">201-500 empleados</option>
              <option value="500+">500+ empleados</option>
            </select>
            <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-slate-500 pointer-events-none" aria-hidden="true" />
          </div>
          {touched.companySize && errors.companySize && (
            <p id="corp-size-error" className="text-red-400 text-xs mt-1" role="alert">
              {errors.companySize}
            </p>
          )}
        </div>
      </div>

      {/* Industry + Phone Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="corp-industry" className="block text-xs font-semibold text-slate-400 mb-1.5">
            <Briefcase className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
            Industria <span aria-label="requerido" className="text-red-400">*</span>
          </label>
          <div className="relative">
            <select
              id="corp-industry"
              required
              aria-required="true"
              aria-invalid={touched.industry && errors.industry ? "true" : "false"}
              aria-describedby={touched.industry && errors.industry ? "corp-industry-error" : undefined}
              value={form.industry}
              onChange={(e) => setForm({ ...form, industry: e.target.value })}
              onBlur={() => handleBlur('industry')}
              className={`${field} appearance-none pr-10 cursor-pointer ${
                touched.industry && errors.industry ? errorClass : ''
              } ${touched.industry && !errors.industry && form.industry ? successClass : ''}`}
            >
              <option value="">— Seleccionar —</option>
              <option value="tech">Tecnología</option>
              <option value="retail">Retail</option>
              <option value="finance">Finanzas</option>
              <option value="healthcare">Salud</option>
              <option value="government">Gobierno</option>
              <option value="education">Educación</option>
              <option value="manufacturing">Manufactura</option>
              <option value="other">Otra</option>
            </select>
            <ChevronDown className="absolute right-3 top-3.5 w-4 h-4 text-slate-500 pointer-events-none" aria-hidden="true" />
          </div>
          {touched.industry && errors.industry && (
            <p id="corp-industry-error" className="text-red-400 text-xs mt-1" role="alert">
              {errors.industry}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="corp-phone" className="block text-xs font-semibold text-slate-400 mb-1.5">
            <Phone className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
            Teléfono (opcional)
          </label>
          <input
            id="corp-phone"
            type="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="+54 11 1234-5678"
            className={field}
          />
        </div>
      </div>

      {/* Goals Textarea */}
      <div>
        <label htmlFor="corp-goals" className="block text-xs font-semibold text-slate-400 mb-1.5">
          <Target className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
          ¿Cuál es tu principal objetivo? (opcional)
        </label>
        <textarea
          id="corp-goals"
          rows={3}
          value={form.goals}
          onChange={(e) => setForm({ ...form, goals: e.target.value })}
          placeholder="Ej: Reducir burnout, mejorar productividad, cumplimiento ESG..."
          className={`${field} resize-none`}
        />
      </div>

      {/* Additional Message */}
      <div>
        <label htmlFor="corp-message" className="block text-xs font-semibold text-slate-400 mb-1.5">
          Mensaje adicional (opcional)
        </label>
        <textarea
          id="corp-message"
          rows={2}
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          placeholder="Cuéntanos más sobre tu situación..."
          className={`${field} resize-none`}
        />
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        aria-label="Enviar formulario de contacto corporativo para solicitar demo"
        className="group w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-base rounded-2xl shadow-xl shadow-blue-600/20 hover:shadow-blue-600/35 hover:scale-[1.01] active:scale-95 transition-all duration-200 cursor-pointer border border-blue-400/30 relative overflow-hidden flex items-center justify-center gap-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-900"
      >
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
        <Zap className="w-5 h-5" aria-hidden="true" />
        {buttonText}
        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
      </button>

      <p className="text-center text-slate-600 text-xs">
        Tu información está protegida. No compartimos datos con terceros.
      </p>
    </form>
  );
}
