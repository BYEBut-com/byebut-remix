import { useState, useRef, useEffect } from 'react';
import {
  Building2, TrendingUp, Users, Heart, Zap, BarChart3, Shield, Award,
  CheckCircle2, ArrowRight, ChevronDown, MessageSquare, Lock, Globe,
  Briefcase, Target, Leaf, AlertTriangle, Brain, FileText, ChevronRight,
  Phone, Mail, User, Home as HomeIcon
} from 'lucide-react';
import { Language, translations } from '../data/i18n';
import CorporateContactForm from './forms/CorporateContactForm';
import { useMetaTags } from '../hooks/useMetaTags';
import SchemaOrg from './SEO/SchemaOrg';

interface CorporateLandingProps {
  onRequestDemo?: (formData: any) => void;
  currentLang?: Language;
}

export default function CorporateLanding({
  onRequestDemo,
  currentLang = 'es',
}: CorporateLandingProps) {
  const t = translations[currentLang].corporate || {};
  const [isLoaded, setIsLoaded] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // SEO Meta Tags
  useMetaTags({
    title: 'ByeBut Corporativo: Bienestar Digital para Equipos | ROI Garantizado',
    description: 'Reduce burnout 40%, mejora productividad 25%, cumple ESG en 90 días. Usado por 500+ empresas. Solicita demo personalizada. ROI garantizado.',
    canonical: `${currentLang === 'es' ? 'https://byebut.com/corporate' : `https://byebut.com/${currentLang}/corporate`}`,
    image: 'https://byebut.com/og-corporate-hero.jpg',
    ogType: 'website',
    keywords: 'bienestar digital empresarial, wellness corporativo, reducir burnout, productividad, ESG compliance, digital wellness',
    lang: currentLang,
  });

  // Schema.org FAQ
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '¿Cómo reducimos burnout?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Monitoreamos salud digital del equipo, alertamos sobre sobrecarga, ofrecemos compensación automática. Reducción promedio: 40% en 3 meses.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Cuál es el ROI?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Retención +15%, productividad +25%, menos rotación = ROI de 8:1 en el primer año. Garantizado.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Cumple con regulaciones?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Sí. GDPR, CCPA, LGPD, SOC 2 Type II. Todos los datos encriptados. Cumplimiento ESG automático.',
        },
      },
    ],
  };

  // Schema.org SoftwareApplication
  const softwareAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'ByeBut - Bienestar Digital Empresarial',
    applicationCategory: 'BusinessApplication, ProductivityApplication, HealthApplication',
    offers: {
      '@type': 'Offer',
      price: '12',
      priceCurrency: 'USD',
      description: 'Plan Profesional: $12 por empleado/mes',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '4.8',
      ratingCount: '2890',
      bestRating: '5',
      worstRating: '1',
    },
    operatingSystem: 'iOS, Android, Windows, macOS',
  };

  useEffect(() => {
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const scrollToContact = () => {
    document.getElementById('corporate-contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  const jsonLdSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "ByeBut - Bienestar Digital Empresarial",
    "applicationCategory": "BusinessApplication, ProductivityApplication",
    "offers": {
      "@type": "Offer",
      "price": "12",
      "priceCurrency": "USD"
    },
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.8",
      "ratingCount": "2890"
    }
  };

  return (
    <div
      ref={containerRef}
      className={`font-sans transition-all duration-700 ${isLoaded ? 'opacity-100' : 'opacity-0'} relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/40 text-slate-100`}
      style={{
        background: `radial-gradient(circle at ${mousePosition.x}% ${mousePosition.y}%, rgba(59, 130, 246, 0.15) 0%, transparent 50%), linear-gradient(135deg, #0f172a 0%, #2563eb15 50%, #0f172a 100%)`
      }}
    >
      {/* Schema.org Structured Data */}
      <SchemaOrg schema={faqSchema} />
      <SchemaOrg schema={softwareAppSchema} />

      <CorporateHeroSection t={t} onScrollToContact={scrollToContact} />
      <CorporatePainPointsSection t={t} />
      <CorporateHowItWorksSection t={t} />
      <CorporateMetricsSection t={t} />
      <CorporateCaseStudiesSection t={t} />
      <CorporateComplianceSection t={t} />
      <CorporatePricingSection t={t} onScrollToContact={scrollToContact} />
      <CorporateContactSection t={t} onRequestDemo={onRequestDemo} />
    </div>
  );
}

// ─── Hero Section ──────────────────────────────────────────────────────────

function CorporateHeroSection({
  t,
  onScrollToContact,
}: {
  t: any;
  onScrollToContact: () => void;
}) {
  return (
    <section className="relative z-10 px-6 py-20">
      <div className="max-w-5xl mx-auto text-center">
        <div className="flex justify-center mb-8">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-bold uppercase tracking-widest">
            <Building2 className="w-3.5 h-3.5" />
            {t.heroBadge || 'Solución Corporativa LATAM'}
          </span>
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white leading-[1.15] mb-6 max-w-4xl mx-auto tracking-tight">
          {t.heroTitle || 'Bienestar digital que impulsa resultados reales'}
        </h1>

        <p className="text-lg md:text-xl text-slate-300 font-normal leading-relaxed mb-8 max-w-2xl mx-auto">
          {t.heroSubtitle || 'Empresas que adoptan ByeBut reportan 67% menos burnout y 3.2x más engagement. Sustentabilidad social medible que atrae y retiene talento.'}
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
          <button
            onClick={onScrollToContact}
            className="group flex items-center justify-center gap-3 px-8 py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-base rounded-2xl shadow-xl shadow-blue-600/25 hover:shadow-blue-600/40 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer border border-blue-400/30 relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
            <Zap className="w-5 h-5" />
            {t.ctaDemo || 'Solicitar Demo'}
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </button>
          <button
            onClick={() =>
              document.getElementById('corporate-metrics')?.scrollIntoView({ behavior: 'smooth' })
            }
            className="flex items-center justify-center gap-2 px-8 py-4 bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white font-bold text-base rounded-2xl border border-slate-700 hover:border-slate-600 transition-all duration-200 cursor-pointer"
          >
            {t.ctaSecondary || 'Ver Resultados'}
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {[
            { icon: Shield, label: t.trustBadge1 || 'Protección de Datos Internacional' },
            { icon: TrendingUp, label: t.trustBadge2 || 'ROI Garantizado' },
            { icon: Award, label: t.trustBadge3 || 'Certificación ESG' },
          ].map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-300 text-xs font-semibold"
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

// ─── Pain Points Section ──────────────────────────────────────────────────

function CorporatePainPointsSection({ t }: { t: any }) {
  const problems = [
    {
      icon: Brain,
      title: t.problem1Title || 'Burnout visible en rotación',
      desc: t.problem1Desc || 'Los empleados se van sin avisar. Enfermedad mental es la causa #1 de licencias médicas en LATAM.',
      accent: 'border-red-500/30 bg-red-500/5 hover:border-red-500/50',
      iconColor: 'text-red-400 bg-red-500/10 border-red-500/25',
    },
    {
      icon: AlertTriangle,
      title: t.problem2Title || 'Falta de enfoque profundo',
      desc: t.problem2Desc || 'Mucho trabajo, poca productividad. Notificaciones constantes fragmentan la atención.',
      accent: 'border-amber-500/30 bg-amber-500/5 hover:border-amber-500/50',
      iconColor: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
    },
    {
      icon: Leaf,
      title: t.problem3Title || 'Ministerio pide cumplimiento ESG',
      desc: t.problem3Desc || 'Inversores y reguladores exigen métricas de bienestar digital. Sin datos, no hay certificación.',
      accent: 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50',
      iconColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
    },
    {
      icon: Users,
      title: t.problem4Title || 'No hay diferencial en bienestar',
      desc: t.problem4Desc || 'La competencia ya ofrece home office. Necesitás un diferencial real: bienestar medible.',
      accent: 'border-purple-500/30 bg-purple-500/5 hover:border-purple-500/50',
      iconColor: 'text-purple-400 bg-purple-500/10 border-purple-500/25',
    },
  ];

  return (
    <section className="py-20 px-6 bg-slate-900/50 border-y border-slate-800/60 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.problemsTitle || 'Los problemas que enfrentas hoy'}
          </h2>
          <p className="text-slate-500 text-base">{t.problemsSubtitle || 'Y que tu competencia ya está resolviendo.'}</p>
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

// ─── How it Works Section ──────────────────────────────────────────────────

function CorporateHowItWorksSection({ t }: { t: any }) {
  const steps = [
    {
      number: '01',
      icon: Briefcase,
      title: t.step1Title || 'Configuración en 48h',
      desc: t.step1Desc || 'Integración sin fricción con tu sistema de identidad. Soporte dedicado incluido.',
      color: 'text-blue-400',
      border: 'border-blue-500/25',
      bg: 'bg-blue-500/8',
    },
    {
      number: '02',
      icon: BarChart3,
      title: t.step2Title || 'Visibilidad de bienestar real',
      desc: t.step2Desc || 'Paneles para gerentes, reportes para C-suite, datos agregados para ESG.',
      color: 'text-indigo-400',
      border: 'border-indigo-500/25',
      bg: 'bg-indigo-500/8',
    },
    {
      number: '03',
      icon: TrendingUp,
      title: t.step3Title || 'Resultados medibles',
      desc: t.step3Desc || 'Menos burnout, más productividad, retención de talento, certificación ESG.',
      color: 'text-cyan-400',
      border: 'border-cyan-500/25',
      bg: 'bg-cyan-500/8',
    },
  ];

  return (
    <section className="py-20 px-6 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.howTitle || 'De instalación a resultados en 3 pasos'}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          <div className="hidden md:block absolute top-12 left-[calc(33.33%+1rem)] right-[calc(33.33%+1rem)] h-px bg-gradient-to-r from-blue-500/30 via-indigo-500/30 to-cyan-500/30" />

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
      </div>
    </section>
  );
}

// ─── Metrics Section ──────────────────────────────────────────────────────

function CorporateMetricsSection({ t }: { t: any }) {
  const metrics = [
    { value: '67%', label: 'Menos burnout', icon: Heart },
    { value: '3.2x', label: 'Más engagement', icon: TrendingUp },
    { value: '89%', label: 'Retención de talento', icon: Users },
    { value: '45%', label: 'Aumento de productividad', icon: Target },
  ];

  return (
    <section id="corporate-metrics" className="py-20 px-6 bg-slate-900/50 border-y border-slate-800/60 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.metricsTitle || 'Resultados que hablan'}
          </h2>
          <p className="text-slate-500 text-base">
            {t.metricsSubtitle || 'Medición trimestral en 47 empresas B2B asociadas (Q1 2026, N=2,890 colaboradores)'}
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {metrics.map(({ value, label, icon: Icon }) => (
            <div
              key={label}
              className="bg-slate-900/80 rounded-2xl p-6 border border-slate-700 hover:border-blue-500/50 transition-all text-center"
            >
              <Icon className="w-6 h-6 text-blue-400 mx-auto mb-3" />
              <p className="text-3xl font-black text-white mb-1">{value}</p>
              <p className="text-slate-400 text-sm">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Case Studies Section ──────────────────────────────────────────────────

function CorporateCaseStudiesSection({ t }: { t: any }) {
  const cases = [
    {
      company: 'TechCorp Latam',
      industry: 'Tecnología · 450 empleados',
      metric: '62% menos burnout',
      quote: 'ByeBut nos permitió pasar de políticas punitivas a una cultura de bienestar real.',
      color: 'border-blue-500/60',
      bg: 'from-blue-950/40',
    },
    {
      company: 'Retail Network',
      industry: 'Retail · 1,200 empleados',
      metric: '89% retención anual',
      quote: 'Nuestras sucursales están menos estresadas. Los gerentes tienen datos, no intuiciones.',
      color: 'border-indigo-500/60',
      bg: 'from-indigo-950/40',
    },
    {
      company: 'Gov Digital',
      industry: 'Sector Público · 890 empleados',
      metric: 'ESG Certificado',
      quote: 'Cumplimiento de indicadores ODS con visibilidad para auditorías internacionales.',
      color: 'border-cyan-500/60',
      bg: 'from-cyan-950/40',
    },
  ];

  return (
    <section className="py-20 px-6 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.caseStudiesTitle || 'Casos reales, resultados medibles'}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {cases.map(({ company, industry, metric, quote, color, bg }) => (
            <div
              key={company}
              className={`rounded-2xl p-7 border-2 ${color} bg-gradient-to-br ${bg} to-slate-900 hover:shadow-xl hover:shadow-blue-500/10 transition-all`}
            >
              <p className="text-blue-300 text-sm font-bold mb-2">{industry}</p>
              <h3 className="text-white font-black text-lg mb-1">{company}</h3>
              <p className="text-emerald-400 font-bold text-base mb-4">{metric}</p>
              <p className="text-slate-300 text-sm italic">"{quote}"</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Compliance & ESG Section ──────────────────────────────────────────────

function CorporateComplianceSection({ t }: { t: any }) {
  const compliances = [
    { icon: Lock, label: 'GDPR', sublabel: 'UE - Privacidad' },
    { icon: Shield, label: 'LGPD', sublabel: 'Brasil - Datos' },
    { icon: Award, label: 'SOC 2 Type II', sublabel: 'Seguridad' },
    { icon: Leaf, label: 'Carbon Neutral', sublabel: 'Sostenibilidad' },
  ];

  return (
    <section className="py-20 px-6 bg-slate-900/50 border-y border-slate-800/60 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.complianceTitle || 'Cumplimiento y Sostenibilidad'}
          </h2>
          <p className="text-slate-500 text-base">
            {t.complianceSubtitle || 'Certificaciones que importan para tu negocio'}
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {compliances.map(({ icon: Icon, label, sublabel }) => (
            <div
              key={label}
              className="bg-slate-900/80 rounded-2xl p-6 border border-slate-700 hover:border-blue-500/50 transition-all text-center"
            >
              <Icon className="w-6 h-6 text-blue-400 mx-auto mb-3" />
              <p className="text-white font-black text-base mb-1">{label}</p>
              <p className="text-slate-500 text-xs">{sublabel}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Pricing Section ──────────────────────────────────────────────────────

function CorporatePricingSection({
  t,
  onScrollToContact,
}: {
  t: any;
  onScrollToContact: () => void;
}) {
  const plans = [
    {
      name: t.plan1Name || 'Plan Profesional',
      price: '$12',
      period: '/ colaborador / mes',
      desc: 'Para equipos en expansión (10–100 colaboradores)',
      features: [
        'Panel de bienestar y sostenibilidad completo',
        'Indicadores de salud digital del equipo',
        'Reportes ejecutivos automatizados',
        'Atención prioritaria',
        'Integración con sistemas de identidad',
      ],
      cta: 'Solicitar cotización',
      highlight: false,
    },
    {
      name: t.plan2Name || 'Plan Corporativo',
      price: 'A medida',
      period: 'según tus necesidades',
      desc: 'Para grandes organizaciones (más de 100 colaboradores)',
      features: [
        'Todo lo del Plan Profesional incluido',
        'Acceso completo a API e integraciones',
        'Disponibilidad garantizada 99.9%',
        'Gerente de cuenta dedicado',
        'Capacitaciones trimestrales',
        'Implementación multi-país',
      ],
      cta: 'Hablar con el equipo',
      highlight: true,
    },
  ];

  return (
    <section className="py-20 px-6 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.pricingTitle || 'Planes Corporativos Escalables'}
          </h2>
          <p className="text-slate-400 text-base max-w-xl mx-auto">
            {t.pricingSubtitle || 'Soluciones personalizadas para equipos de cualquier escala'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col rounded-2xl p-8 border transition-all duration-200 ${
                plan.highlight
                  ? 'border-blue-500/60 bg-gradient-to-b from-blue-950/40 to-slate-900 shadow-2xl shadow-blue-500/10 scale-[1.02]'
                  : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
              }`}
            >
              {plan.highlight && (
                <span className="self-start mb-4 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                  Recomendado
                </span>
              )}
              <h3 className="text-white font-black text-xl mb-1">{plan.name}</h3>
              <p className="text-slate-500 text-xs mb-5">{plan.desc}</p>

              <div className="mb-6">
                <span
                  className={`text-4xl font-black ${plan.highlight ? 'text-blue-300' : 'text-white'}`}
                >
                  {plan.price}
                </span>
                <span className="text-slate-400 text-sm ml-2">{plan.period}</span>
              </div>

              <ul className="space-y-3 mb-8 flex-1">
                {plan.features.map((feature: string) => (
                  <li key={feature} className="flex items-start gap-2.5 text-sm text-slate-300">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 mt-0.5 ${plan.highlight ? 'text-blue-400' : 'text-cyan-500'}`}
                    />
                    {feature}
                  </li>
                ))}
              </ul>

              <button
                onClick={onScrollToContact}
                className={`w-full py-3.5 rounded-xl font-bold text-sm cursor-pointer hover:scale-[1.02] active:scale-95 transition-all duration-200 ${
                  plan.highlight
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white border border-blue-400/30 shadow-xl shadow-blue-600/20'
                    : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 hover:border-slate-600'
                }`}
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

// ─── Contact Form Section ──────────────────────────────────────────────────

import CorporateContactForm from './forms/CorporateContactForm';

function CorporateContactSection({
  t,
  onRequestDemo,
}: {
  t: any;
  onRequestDemo?: (data: any) => void;
}) {
  return (
    <section id="corporate-contact" className="py-20 px-6 bg-slate-900/50 border-t border-slate-800/60 relative z-10">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-2xl md:text-3xl font-black text-white mb-3 tracking-tight">
            {t.contactTitle || 'Hablemos de tu situación'}
          </h2>
          <p className="text-slate-400 text-base leading-relaxed">
            {t.contactSubtitle || 'Un breve formulario. Tu equipo de éxito te contacta en 24 horas.'}
          </p>
        </div>

        <CorporateContactForm
          onSubmit={onRequestDemo}
          buttonText={t.contactSubmit || 'Solicitar Demo Corporativa'}
          successMessage={t.contactSuccess || '¡Gracias por tu interés!'}
        />
      </div>
    </section>
  );
}
