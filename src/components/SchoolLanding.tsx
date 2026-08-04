import { useState } from 'react';
import {
  GraduationCap, Shield, BarChart3, MessageSquare, AlertTriangle,
  FileText, Check, ArrowRight, ChevronDown, CheckCircle2,
  Users, Lock, Server, BookOpen, Bell, TrendingUp,
  Building2, Globe, Phone, Mail, User, ChevronRight,
} from 'lucide-react';
import { Language, translations } from '../data/i18n';
import type { InstitutionContactForm, InstitutionRole } from '../types';

// ─── Props ────────────────────────────────────────────────────────────────────

export interface SchoolLandingProps {
  onRequestDemo: (formData: InstitutionContactForm) => void;
  currentLang?: Language;
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function SchoolLanding({
  onRequestDemo,
  currentLang = 'es',
}: SchoolLandingProps) {
  const t = translations[currentLang].schools;

  const scrollToContact = () => {
    document.getElementById('school-contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="bg-slate-950 text-slate-100 font-sans">
      <SchoolHeroSection t={t} onScrollToContact={scrollToContact} />
      <SchoolProblemsSection t={t} />
      <SchoolHowItWorksSection t={t} />
      <SchoolPrivacySection t={t} />
      <SchoolPricingSection t={t} onScrollToContact={scrollToContact} />
      <SchoolContactSection t={t} onRequestDemo={onRequestDemo} />
    </div>
  );
}

// ─── Hero ─────────────────────────────────────────────────────────────────────

function SchoolHeroSection({
  t,
  onScrollToContact,
}: {
  t: ReturnType<typeof translations['es']['schools'] extends infer R ? () => R : never> extends never
    ? any
    : any;
  onScrollToContact: () => void;
}) {
  return (
    <section className="relative overflow-hidden pt-20 pb-24 px-6">
      {/* Subtle grid background */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(#34d399 1px, transparent 1px), linear-gradient(90deg, #34d399 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      <div className="relative max-w-5xl mx-auto">
        {/* Badge */}
        <div className="flex justify-center mb-8">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-bold uppercase tracking-widest">
            <GraduationCap className="w-3.5 h-3.5" />
            {t.heroBadge}
          </span>
        </div>

        {/* Title */}
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white text-center leading-[1.15] tracking-tight mb-6 max-w-4xl mx-auto">
          {t.heroTitle}
        </h1>

        {/* Subtitle */}
        <p className="text-slate-400 text-lg md:text-xl text-center max-w-2xl mx-auto leading-relaxed mb-10">
          {t.heroSubtitle}
        </p>

        {/* CTAs */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-14">
          <button
            onClick={onScrollToContact}
            className="group flex items-center justify-center gap-3 px-8 py-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-black text-base rounded-2xl shadow-xl shadow-emerald-500/20 hover:shadow-emerald-500/35 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer border border-emerald-400/30 relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
            <GraduationCap className="w-5 h-5" />
            {t.ctaDemo}
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </button>
          <button
            onClick={() =>
              document.getElementById('school-how')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="flex items-center justify-center gap-2 px-8 py-4 bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white font-bold text-base rounded-2xl border border-slate-700 hover:border-slate-600 transition-all duration-200 cursor-pointer"
          >
            {t.ctaSecondary}
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>

        {/* Trust badges */}
        <div className="flex flex-wrap justify-center gap-3">
          {[
            { icon: Shield, label: t.trustBadge1, color: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/8' },
            { icon: FileText, label: t.trustBadge2, color: 'text-slate-300 border-slate-600/50 bg-slate-800/60' },
            { icon: TrendingUp, label: t.trustBadge3, color: 'text-teal-400 border-teal-500/25 bg-teal-500/8' },
          ].map(({ icon: Icon, label, color }) => (
            <span
              key={label}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-semibold ${color}`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Problems ─────────────────────────────────────────────────────────────────

function SchoolProblemsSection({ t }: { t: any }) {
  const problems = [
    {
      icon: Bell,
      title: t.problem1Title,
      desc: t.problem1Desc,
      accent: 'border-amber-500/30 bg-amber-500/5 hover:border-amber-500/50',
      iconColor: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
    },
    {
      icon: BarChart3,
      title: t.problem2Title,
      desc: t.problem2Desc,
      accent: 'border-blue-500/30 bg-blue-500/5 hover:border-blue-500/50',
      iconColor: 'text-blue-400 bg-blue-500/10 border-blue-500/25',
    },
    {
      icon: AlertTriangle,
      title: t.problem3Title,
      desc: t.problem3Desc,
      accent: 'border-red-500/30 bg-red-500/5 hover:border-red-500/50',
      iconColor: 'text-red-400 bg-red-500/10 border-red-500/25',
    },
    {
      icon: FileText,
      title: t.problem4Title,
      desc: t.problem4Desc,
      accent: 'border-purple-500/30 bg-purple-500/5 hover:border-purple-500/50',
      iconColor: 'text-purple-400 bg-purple-500/10 border-purple-500/25',
    },
  ];

  return (
    <section className="py-20 px-6 bg-slate-900/50 border-y border-slate-800/60">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.problemsTitle}
          </h2>
          <p className="text-slate-500 text-base">{t.problemsSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {problems.map(({ icon: Icon, title, desc, accent, iconColor }) => (
            <div
              key={title}
              className={`rounded-2xl p-6 border transition-all duration-200 ${accent}`}
            >
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${iconColor}`}>
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="text-white font-bold text-base mb-2">{title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── How it works ─────────────────────────────────────────────────────────────

function SchoolHowItWorksSection({ t }: { t: any }) {
  const steps = [
    {
      number: '01',
      icon: Server,
      title: t.step1Title,
      desc: t.step1Desc,
      color: 'text-emerald-400',
      border: 'border-emerald-500/25',
      bg: 'bg-emerald-500/8',
    },
    {
      number: '02',
      icon: BookOpen,
      title: t.step2Title,
      desc: t.step2Desc,
      color: 'text-teal-400',
      border: 'border-teal-500/25',
      bg: 'bg-teal-500/8',
    },
    {
      number: '03',
      icon: BarChart3,
      title: t.step3Title,
      desc: t.step3Desc,
      color: 'text-cyan-400',
      border: 'border-cyan-500/25',
      bg: 'bg-cyan-500/8',
    },
  ];

  return (
    <section id="school-how" className="py-20 px-6">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.howTitle}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          {/* Connector line (desktop) */}
          <div className="hidden md:block absolute top-12 left-[calc(33.33%+1rem)] right-[calc(33.33%+1rem)] h-px bg-gradient-to-r from-emerald-500/30 via-teal-500/30 to-cyan-500/30" />

          {steps.map(({ number, icon: Icon, title, desc, color, border, bg }) => (
            <div
              key={number}
              className="flex flex-col items-center text-center bg-slate-900/60 rounded-2xl p-7 border border-slate-800 hover:border-slate-700 transition-all duration-200"
            >
              <div className={`relative w-14 h-14 rounded-2xl border flex items-center justify-center mb-5 ${border} ${bg}`}>
                <Icon className={`w-6 h-6 ${color}`} />
                <span className={`absolute -top-2 -right-2 text-[10px] font-black px-1.5 py-0.5 rounded-full border ${color} ${border} bg-slate-950`}>
                  {number}
                </span>
              </div>
              <h3 className="text-white font-bold text-base mb-2">{title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>

        {/* Dashboard preview mockup */}
        <div className="mt-14 bg-slate-900/80 rounded-2xl border border-slate-700/60 p-6 overflow-hidden">
          <div className="flex items-center gap-2 mb-5">
            <div className="w-3 h-3 rounded-full bg-red-500/70" />
            <div className="w-3 h-3 rounded-full bg-amber-500/70" />
            <div className="w-3 h-3 rounded-full bg-emerald-500/70" />
            <span className="ml-3 text-xs text-slate-500 font-mono">Panel docente — Vista en tiempo real</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Dispositivos activos', value: '28/30', icon: Users, color: 'text-emerald-400' },
              { label: 'En tarea asignada', value: '24', icon: CheckCircle2, color: 'text-teal-400' },
              { label: 'Fuera del aula virtual', value: '4', icon: AlertTriangle, color: 'text-amber-400' },
              { label: 'Alertas del día', value: '0', icon: Bell, color: 'text-slate-400' },
            ].map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="bg-slate-800/60 rounded-xl p-4 border border-slate-700/40">
                <Icon className={`w-4 h-4 mb-2 ${color}`} />
                <p className="text-xl font-black text-white">{value}</p>
                <p className="text-xs text-slate-500 mt-0.5">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Privacy ──────────────────────────────────────────────────────────────────

function SchoolPrivacySection({ t }: { t: any }) {
  const points = [
    t.privacyPoint1,
    t.privacyPoint2,
    t.privacyPoint3,
    t.privacyPoint4,
  ];

  return (
    <section className="py-20 px-6 bg-slate-900/50 border-y border-slate-800/60">
      <div className="max-w-5xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          {/* Left: text */}
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold uppercase tracking-widest mb-6">
              <Lock className="w-3.5 h-3.5" />
              LocalFirst · Datos bajo tu control
            </div>
            <h2 className="text-2xl md:text-3xl font-black text-white leading-tight mb-4 tracking-tight">
              {t.privacyTitle}
            </h2>
            <p className="text-slate-400 text-base leading-relaxed mb-8">
              {t.privacySubtitle}
            </p>
            <ul className="space-y-4">
              {points.map((point: string, i: number) => (
                <li key={i} className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <p className="text-slate-300 text-sm leading-relaxed">{point}</p>
                </li>
              ))}
            </ul>
            <a
              href="/docs"
              className="inline-flex items-center gap-2 mt-8 text-emerald-400 hover:text-emerald-300 text-sm font-semibold transition-colors"
            >
              {t.privacyCta}
              <ChevronRight className="w-4 h-4" />
            </a>
          </div>

          {/* Right: architecture diagram */}
          <div className="bg-slate-950 rounded-2xl border border-slate-800 p-6 font-mono text-xs">
            <p className="text-slate-500 mb-4 uppercase tracking-widest text-[10px]">
              Flujo de datos — Arquitectura LocalFirst
            </p>
            {[
              { label: 'Dispositivos de alumnos', color: 'text-emerald-400', arrow: true },
              { label: 'Servidor de tu institución', color: 'text-teal-400', arrow: true, badge: '← ByeBut instalado aquí' },
              { label: 'Panel de docentes y directivos', color: 'text-cyan-400', arrow: false },
            ].map(({ label, color, arrow, badge }, i) => (
              <div key={i}>
                <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border border-slate-800 bg-slate-900/60 ${color}`}>
                  <span className="font-bold">[{label}]</span>
                  {badge && (
                    <span className="ml-auto text-emerald-600 text-[10px] font-bold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                      {badge}
                    </span>
                  )}
                </div>
                {arrow && (
                  <div className="flex items-center justify-center py-1 text-slate-700">↓</div>
                )}
              </div>
            ))}
            <div className="mt-4 pt-4 border-t border-slate-800 flex items-start gap-2">
              <Shield className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
              <p className="text-slate-500 text-[11px] leading-relaxed">
                ByeBut <span className="text-slate-300 font-bold">NO</span> tiene acceso a los datos de tus alumnos. Solo proveemos el software.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Pricing ──────────────────────────────────────────────────────────────────

function SchoolPricingSection({
  t,
  onScrollToContact,
}: {
  t: any;
  onScrollToContact: () => void;
}) {
  const plans = [
    {
      name: t.plan1Name,
      price: t.plan1Price,
      period: t.plan1Period,
      desc: t.plan1Desc,
      features: t.plan1Features as string[],
      cta: t.plan1Cta,
      highlight: false,
      ctaStyle:
        'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 hover:border-slate-600',
    },
    {
      name: t.plan2Name,
      price: t.plan2Price,
      period: t.plan2Period,
      desc: t.plan2Desc,
      features: t.plan2Features as string[],
      cta: t.plan2Cta,
      highlight: true,
      ctaStyle:
        'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white border border-emerald-400/30 shadow-lg shadow-emerald-500/20',
    },
    {
      name: t.plan3Name,
      price: t.plan3Price,
      period: t.plan3Period,
      desc: t.plan3Desc,
      features: t.plan3Features as string[],
      cta: t.plan3Cta,
      highlight: false,
      ctaStyle:
        'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 hover:border-slate-600',
    },
  ];

  return (
    <section className="py-20 px-6">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.pricingTitle}
          </h2>
          <p className="text-slate-400 text-base max-w-xl mx-auto">{t.pricingSubtitle}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col rounded-2xl p-7 border transition-all duration-200 ${
                plan.highlight
                  ? 'border-emerald-500/60 bg-gradient-to-b from-emerald-950/40 to-slate-900 shadow-2xl shadow-emerald-500/10 scale-[1.02]'
                  : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
              }`}
            >
              {plan.highlight && (
                <span className="self-start mb-4 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Más elegido
                </span>
              )}
              <h3 className="text-white font-black text-xl mb-1">{plan.name}</h3>
              <p className="text-slate-500 text-xs mb-5">{plan.desc}</p>

              <div className="mb-6">
                <span className={`text-4xl font-black ${plan.highlight ? 'text-emerald-300' : 'text-white'}`}>
                  {plan.price}
                </span>
                <span className="text-slate-400 text-sm ml-2">{plan.period}</span>
              </div>

              <ul className="space-y-3 mb-8 flex-1">
                {plan.features.map((feature: string) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-slate-300">
                    <Check className={`w-4 h-4 shrink-0 mt-0.5 ${plan.highlight ? 'text-emerald-400' : 'text-teal-500'}`} />
                    {feature}
                  </li>
                ))}
              </ul>

              <button
                onClick={onScrollToContact}
                className={`w-full py-3.5 rounded-xl font-bold text-sm cursor-pointer hover:scale-[1.02] active:scale-95 transition-all duration-200 ${plan.ctaStyle}`}
              >
                {plan.cta}
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Contact form ─────────────────────────────────────────────────────────────

const COUNTRIES = [
  'Argentina', 'México', 'Colombia', 'Chile', 'Uruguay', 'Brasil',
  'Perú', 'Ecuador', 'Bolivia', 'Paraguay', 'Venezuela', 'Otro',
];

function SchoolContactSection({
  t,
  onRequestDemo,
}: {
  t: any;
  onRequestDemo: (data: InstitutionContactForm) => void;
}) {
  const [form, setForm] = useState<InstitutionContactForm>({
    name: '',
    role: 'director',
    institutionName: '',
    country: '',
    studentCount: 0,
    email: '',
    phone: '',
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof InstitutionContactForm, string>>>({});

  const roleOptions: { value: InstitutionRole; label: string }[] = [
    { value: 'director', label: t.contactRoleDirector },
    { value: 'tic_coordinator', label: t.contactRoleTic },
    { value: 'teacher', label: t.contactRoleTeacher },
    { value: 'admin', label: t.contactRoleAdmin },
    { value: 'ministry', label: t.contactRoleMinistry },
    { value: 'other', label: t.contactRoleOther },
  ];

  const validate = (): boolean => {
    const errs: typeof errors = {};
    if (!form.name.trim()) errs.name = 'Requerido';
    if (!form.institutionName.trim()) errs.institutionName = 'Requerido';
    if (!form.country) errs.country = 'Requerido';
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) errs.email = 'Email inválido';
    if (!form.studentCount || form.studentCount <= 0) errs.studentCount = 'Requerido';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitted(true);
    onRequestDemo(form);
  };

  const field =
    'w-full px-4 py-3 bg-slate-800/60 border border-slate-700 rounded-xl text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 transition-all';

  const errorClass = 'border-red-500/60 focus:border-red-500';

  return (
    <section id="school-contact" className="py-20 px-6 bg-slate-900/50 border-t border-slate-800/60">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-2xl md:text-3xl font-black text-white mb-3 tracking-tight">
            {t.contactTitle}
          </h2>
          <p className="text-slate-400 text-base leading-relaxed">{t.contactSubtitle}</p>
        </div>

        {submitted ? (
          <div className="flex flex-col items-center gap-5 py-12 text-center">
            <div className="w-20 h-20 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-400" />
            </div>
            <h3 className="text-xl font-black text-white">{t.contactSuccess}</h3>
            <p className="text-slate-400 text-sm max-w-sm">
              Revisamos tu caso y te contactamos con la persona de nuestro equipo educativo que mejor
              pueda ayudarte.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Name + Role */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  <User className="w-3.5 h-3.5 inline mr-1" />
                  {t.contactName} *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej: María González"
                  className={`${field} ${errors.name ? errorClass : ''}`}
                />
                {errors.name && <p className="text-red-400 text-xs mt-1">{errors.name}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  <GraduationCap className="w-3.5 h-3.5 inline mr-1" />
                  {t.contactRole} *
                </label>
                <div className="relative">
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as InstitutionRole })}
                    className={`${field} appearance-none pr-8 cursor-pointer`}
                  >
                    {roleOptions.map((opt) => (
                      <option key={opt.value} value={opt.value} className="bg-slate-800">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Institution + Country */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  <Building2 className="w-3.5 h-3.5 inline mr-1" />
                  {t.contactInstitution} *
                </label>
                <input
                  type="text"
                  value={form.institutionName}
                  onChange={(e) => setForm({ ...form, institutionName: e.target.value })}
                  placeholder="Ej: Colegio San Martín"
                  className={`${field} ${errors.institutionName ? errorClass : ''}`}
                />
                {errors.institutionName && (
                  <p className="text-red-400 text-xs mt-1">{errors.institutionName}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  <Globe className="w-3.5 h-3.5 inline mr-1" />
                  {t.contactCountry} *
                </label>
                <div className="relative">
                  <select
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    className={`${field} appearance-none pr-8 cursor-pointer ${errors.country ? errorClass : ''}`}
                  >
                    <option value="" className="bg-slate-800">
                      — Seleccionar —
                    </option>
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c} className="bg-slate-800">
                        {c}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
                </div>
                {errors.country && <p className="text-red-400 text-xs mt-1">{errors.country}</p>}
              </div>
            </div>

            {/* Students + Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  <Users className="w-3.5 h-3.5 inline mr-1" />
                  {t.contactStudents} *
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.studentCount || ''}
                  onChange={(e) => setForm({ ...form, studentCount: parseInt(e.target.value) || 0 })}
                  placeholder="Ej: 450"
                  className={`${field} ${errors.studentCount ? errorClass : ''}`}
                />
                {errors.studentCount && (
                  <p className="text-red-400 text-xs mt-1">{errors.studentCount}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  <Mail className="w-3.5 h-3.5 inline mr-1" />
                  {t.contactEmail} *
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="director@colegio.edu"
                  className={`${field} ${errors.email ? errorClass : ''}`}
                />
                {errors.email && <p className="text-red-400 text-xs mt-1">{errors.email}</p>}
              </div>
            </div>

            {/* Phone (optional) */}
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                <Phone className="w-3.5 h-3.5 inline mr-1" />
                {t.contactPhone}
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+54 11 1234-5678"
                className={field}
              />
            </div>

            {/* Message (optional) */}
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                <MessageSquare className="w-3.5 h-3.5 inline mr-1" />
                {t.contactMessage}
              </label>
              <textarea
                rows={3}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                placeholder="Ej: Tenemos 3 sedes y necesitamos gestión centralizada..."
                className={`${field} resize-none`}
              />
            </div>

            {/* Submit */}
            <button
              type="submit"
              className="group w-full py-4 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-black text-base rounded-2xl shadow-xl shadow-emerald-500/20 hover:shadow-emerald-500/35 hover:scale-[1.01] active:scale-95 transition-all duration-200 cursor-pointer border border-emerald-400/30 relative overflow-hidden flex items-center justify-center gap-3"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              <GraduationCap className="w-5 h-5" />
              {t.contactSubmit}
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </button>

            <p className="text-center text-slate-600 text-xs">{t.contactPrivacy}</p>
          </form>
        )}
      </div>
    </section>
  );
}
