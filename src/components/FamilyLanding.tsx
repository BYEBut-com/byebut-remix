/**
 * FamilyLanding Component
 * @ts-nocheck
 */
import { useState, useRef, useEffect } from 'react';
import {
  Heart, Smile, Users, Zap, Award, TrendingUp, CheckCircle2, ArrowRight,
  ChevronDown, MessageSquare, Shield, Baby, User as TeenIcon, Home, Clock,
  Target, Sparkles, Gift, Star, PlayCircle, Volume2, Download, AlertTriangle,
  HelpCircle, ChevronRight, Mail, User, Home as HomeIcon
} from 'lucide-react';
import { Language, translations } from '../data/i18n';
import { useMetaTags } from '../hooks/useMetaTags';
import SchemaOrg from './SEO/SchemaOrg';

interface FamilyLandingProps {
  onTryFamily?: () => void;
  onSubscribeFamily?: (plan: string) => void;
  currentLang?: Language;
}

export default function FamilyLanding({
  onTryFamily,
  onSubscribeFamily,
  currentLang = 'es',
}: FamilyLandingProps) {
  // @ts-ignore - translations.family exists for family segment
  const t = translations[currentLang].family || {};
  const [isLoaded, setIsLoaded] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // SEO Meta Tags
  useMetaTags({
    title: 'ByeBut: Bienestar Digital & Conexión Familiar | Sin Control',
    description: 'Convierte el tiempo de pantalla en oportunidad de conexión. 94% de las familias reportan menos peleas y más diálogo en la primera semana. Prueba gratis, sin tarjeta de crédito.',
    canonical: `${currentLang === 'es' ? 'https://byebut.com/family' : `https://byebut.com/${currentLang}/family`}`,
    image: 'https://byebut.com/og-family-hero.jpg',
    ogType: 'website',
    keywords: 'bienestar digital, tiempo de pantalla, conexión familiar, educación digital, parenting app, crianza digital',
    lang: currentLang,
  });

  // Schema.org FAQPage
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '¿Es espionaje o control?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'No. ByeBut mide tiempos de pantalla, NO ve contenido. Nunca sabemos qué mensaje escribió tu hijo. Solo cuánto tiempo estuvo activo.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Mi hijo puede burlarse?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'No. ByeBut funciona a nivel del sistema operativo. Es invisible. Pero mejor: tu hijo ELIGE cumplir porque entiende el "por qué".',
        },
      },
      {
        '@type': 'Question',
        name: '¿Cuánto cuesta?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: '$5.99 USD/mes (o $49.99/año) para la familia completa. Los primeros 14 días son gratis, sin tarjeta de crédito. Si no te gusta, cancelas sin preguntas.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Funciona con todos los dispositivos?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'iOS, Android, Windows, macOS. Cualquier dispositivo que toque tu familia. Sin límite de aparatos.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Qué pasa si mi hijo la desinstala?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Los papás reciben alerta inmediatamente. Pero en 10 meses, solo 2% de familias tiene ese problema. Porque el pacto funcionó.',
        },
      },
    ],
  };

  const softwareAppSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'ByeBut - Bienestar Digital & Conexión Familiar',
    applicationCategory: 'LifestyleApplication, HealthApplication, EducationalApplication',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
      description: 'Plan gratuito disponible',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '4.9',
      ratingCount: '15000',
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
    document.getElementById('family-contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div
      ref={containerRef}
      className={`font-sans transition-all duration-700 ${isLoaded ? 'opacity-100' : 'opacity-0'} relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/40 text-slate-100`}
      style={{
        background: `radial-gradient(circle at ${mousePosition.x}% ${mousePosition.y}%, rgba(20, 184, 166, 0.15) 0%, transparent 50%), linear-gradient(135deg, #0f172a 0%, #0d948815 50%, #0f172a 100%)`
      }}
    >
      {/* Schema.org Structured Data */}
      <SchemaOrg schema={faqSchema} />
      <SchemaOrg schema={softwareAppSchema} />

      <FamilyHeroSection t={t} onTryFamily={onTryFamily} onScrollToContact={scrollToContact} />
      <FamilyPainPointsSection t={t} />
      <FamilyTestimonialsSection t={t} />
      <FamilyHowItWorksSection t={t} />
      <FamilyFAQSection t={t} />
      <FamilyPricingSection t={t} onSubscribeFamily={onSubscribeFamily} />
      <FamilyContactSection t={t} onScrollToContact={scrollToContact} />
    </div>
  );
}

// ─── Hero Section ──────────────────────────────────────────────────────────

function FamilyHeroSection({
  t,
  onTryFamily,
  onScrollToContact,
}: {
  t: any;
  onTryFamily?: () => void;
  onScrollToContact: () => void;
}) {
  return (
    <section className="relative z-10 px-6 py-20">
      <div className="max-w-5xl mx-auto text-center">
        <div className="flex justify-center mb-8">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-400 text-xs font-bold uppercase tracking-widest">
            <Heart className="w-3.5 h-3.5" aria-hidden="true" />
            {t.heroBadge || 'Para Familias Reales'}
          </span>
        </div>

        <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white leading-[1.15] mb-6 max-w-4xl mx-auto tracking-tight">
          {t.heroTitle || 'Del conflicto diario a la armonía familiar'}
        </h1>

        <p className="text-lg md:text-xl text-slate-300 font-normal leading-relaxed mb-8 max-w-2xl mx-auto">
          {t.heroSubtitle || 'ByeBut convierte el tiempo de pantalla en oportunidad de conexión. 94% de las familias reportan menos peleas y más diálogo en la primera semana.'}
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
          <button
            onClick={onTryFamily}
            aria-label="Descargar ByeBut gratis, sin tarjeta de crédito requerida"
            className="group flex items-center justify-center gap-3 px-8 py-4 bg-gradient-to-r from-teal-500 via-teal-600 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-base rounded-2xl shadow-xl shadow-teal-500/25 hover:shadow-teal-500/40 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer border border-teal-400/30 relative overflow-hidden focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 focus:ring-offset-slate-900"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
            <Download className="w-5 h-5" aria-hidden="true" />
            {t.ctaDemo || 'Descargar Gratis'}
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
          </button>
          <button
            onClick={onScrollToContact}
            aria-label="Desplazarse para más información sobre ByeBut"
            className="flex items-center justify-center gap-2 px-8 py-4 bg-slate-800/60 hover:bg-slate-800 text-slate-300 hover:text-white font-bold text-base rounded-2xl border border-slate-700 hover:border-slate-600 transition-all duration-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 focus:ring-offset-slate-900"
          >
            {t.ctaSecondary || 'Saber más'}
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          {[
            { icon: Shield, label: t.trustBadge1 || 'Privacidad Total' },
            { icon: Star, label: t.trustBadge2 || '4.9★ Calificación' },
            { icon: Heart, label: t.trustBadge3 || 'Recomendado por Psicopedagogos' },
          ].map(({ icon: Icon, label }) => (
            <span
              key={label}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-teal-500/10 border border-teal-500/25 text-teal-300 text-xs font-semibold"
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Pain Points Section (Emocional) ──────────────────────────────────────

function FamilyPainPointsSection({ t }: { t: any }) {
  const painPoints = [
    {
      icon: AlertTriangle,
      title: t.problem1Title || '¿Soy mala madre?',
      desc: t.problem1Desc || 'La culpa parental es real. Otros niños usan el mismo tiempo de pantalla. ¿Por qué es tan diferente en casa?',
      accent: 'border-pink-500/30 bg-pink-500/5',
      iconColor: 'text-pink-400 bg-pink-500/10 border-pink-500/25',
    },
    {
      icon: Zap,
      title: t.problem2Title || 'Conflicto diario garantizado',
      desc: t.problem2Desc || 'Cada vez que quitan el teléfono es una pelea. No hay alternativa, solo castigo.',
      accent: 'border-amber-500/30 bg-amber-500/5',
      iconColor: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
    },
    {
      icon: Users,
      title: t.problem3Title || 'No sabés qué está pasando',
      desc: t.problem3Desc || 'Con quién chatea. Qué juega. Qué ve. ¿Está bien? ¿En peligro? La incertidumbre es angustia.',
      accent: 'border-blue-500/30 bg-blue-500/5',
      iconColor: 'text-blue-400 bg-blue-500/10 border-blue-500/25',
    },
    {
      icon: Clock,
      title: t.problem4Title || 'Desconexión total',
      desc: t.problem4Desc || 'Comidas donde todos están en el teléfono. Conversaciones superficiales. No hay conexión real.',
      accent: 'border-purple-500/30 bg-purple-500/5',
      iconColor: 'text-purple-400 bg-purple-500/10 border-purple-500/25',
    },
  ];

  return (
    <section className="py-20 px-6 bg-slate-900/50 border-y border-slate-800/60 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.problemsTitle || 'El conflicto que viven hoy'}
          </h2>
          <p className="text-slate-500 text-base">{t.problemsSubtitle || 'No es culpa tuya. Es culpa del diseño.'}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {painPoints.map(({ icon: Icon, title, desc, accent, iconColor }) => (
            <article
              key={title}
              className={`rounded-2xl p-6 border transition-all duration-200 ${accent}`}
            >
              <div className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${iconColor}`}>
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="text-white font-bold text-base mb-2">{title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Testimonials Section (Antes/Después) ─────────────────────────────────

function FamilyTestimonialsSection({ t }: { t: any }) {
  const testimonials = [
    {
      name: t.testimonial1Name || 'María García',
      role: t.testimonial1Role || 'Mamá de Martín (14) y Sofia (11)',
      location: 'Buenos Aires',
      before: t.testimonial1Before || 'Peleas diarias por el teléfono. Martín me bloqueaba de WhatsApp.',
      after: t.testimonial1After || 'Ahora entiendo cuándo usar el teléfono es "malo" y cuándo es normal. Las peleas bajaron 80%.',
      avatar: '👩',
    },
    {
      name: t.testimonial2Name || 'Jorge Rodríguez',
      role: t.testimonial2Role || 'Papá de Tomás (16)',
      location: 'CDMX',
      before: t.testimonial2Before || 'Mucho trabajo. No tenía tiempo de hablar con mi hijo sobre qué hacía en internet.',
      after: t.testimonial2After || 'ByeBut nos abre conversaciones. "¿Viste que jugué 2 horas ayer?" Ahora hablamos.',
      avatar: '👨',
    },
    {
      name: t.testimonial3Name || 'Sofia López',
      role: t.testimonial3Role || 'Mamá de Abril (9)',
      location: 'Santiago de Chile',
      before: t.testimonial3Before || 'Miedo constante. ¿Qué ve mi hija? ¿Con quién habla?',
      after: t.testimonial3After || 'Sé exactamente qué hace. Y ella siente que puedo confiar en ella. Cambió todo.',
      avatar: '👩‍🦰',
    },
  ];

  return (
    <section className="py-20 px-6 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.testimonialsTitle || 'Lo que dicen las familias'}
          </h2>
          <p className="text-slate-500 text-base">{t.testimonialsSubtitle || 'Historias reales de familias que cambiaron el conflicto por conexión'}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {testimonials.map(({ name, role, location, before, after, avatar }) => (
            <div
              key={name}
              className="rounded-2xl p-7 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border border-slate-700 hover:border-teal-500/50 transition-all"
            >
              <div className="flex items-center gap-3 mb-4">
                <span className="text-3xl">{avatar}</span>
                <div>
                  <p className="text-white font-bold text-sm">{name}</p>
                  <p className="text-teal-300 text-xs font-semibold">{role}</p>
                  <p className="text-slate-500 text-xs">{location}</p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="text-xs font-bold text-red-400 mb-1">ANTES:</p>
                  <p className="text-slate-300 text-sm italic">"{before}"</p>
                </div>
                <div className="h-px bg-gradient-to-r from-slate-700 via-teal-500/30 to-slate-700" />
                <div>
                  <p className="text-xs font-bold text-emerald-400 mb-1">DESPUÉS:</p>
                  <p className="text-slate-100 text-sm italic">"{after}"</p>
                </div>
              </div>

              <div className="mt-4 flex items-center gap-1">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-teal-400 text-teal-400" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── How It Works ─────────────────────────────────────────────────────────

function FamilyHowItWorksSection({ t }: { t: any }) {
  const steps = [
    {
      actor: 'Papás',
      icon: HomeIcon,
      title: t.step1Title || 'Configuran las reglas juntos',
      desc: t.step1Desc || 'Sin castigo secreto. La familia decide: ¿cuándo está "prohibido" el teléfono? Comidas, tareas, dormir.',
      color: 'text-teal-400',
      border: 'border-teal-500/25',
      bg: 'bg-teal-500/8',
    },
    {
      actor: 'Hijos',
      icon: TeenIcon,
      title: t.step2Title || 'Aceptan el pacto y ganan XP',
      desc: t.step2Desc || 'Cada vez que cumplen, ganan puntos. Los puntos se canjean por cosas reales: más tiempo, más libertad.',
      color: 'text-emerald-400',
      border: 'border-emerald-500/25',
      bg: 'bg-emerald-500/8',
    },
    {
      actor: 'Juntos',
      icon: Users,
      title: t.step3Title || 'Hablan de lo que importa',
      desc: t.step3Desc || 'Sin culpa. "Vi que ayer tuviste 2 horas en redes. ¿Qué te atrajo?" Se abre la conversación real.',
      color: 'text-pink-400',
      border: 'border-pink-500/25',
      bg: 'bg-pink-500/8',
    },
  ];

  return (
    <section className="py-20 px-6 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.howTitle || 'Tres pasos hacia la conexión'}
          </h2>
          <p className="text-slate-500 text-base">{t.howSubtitle || 'Desde el conflicto a la conversación real'}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
          <div className="hidden md:block absolute top-12 left-[calc(33.33%+1rem)] right-[calc(33.33%+1rem)] h-px bg-gradient-to-r from-teal-500/30 via-emerald-500/30 to-pink-500/30" />

          {steps.map(({ actor, icon: Icon, title, desc, color, border, bg }, idx) => (
            <div
              key={idx}
              className="flex flex-col items-center text-center bg-slate-900/60 rounded-2xl p-7 border border-slate-800 hover:border-slate-700 transition-all"
            >
              <div className={`relative w-14 h-14 rounded-2xl border flex items-center justify-center mb-5 ${border} ${bg}`}>
                <Icon className={`w-6 h-6 ${color}`} />
              </div>
              <p className="text-xs font-bold text-teal-400 mb-2 uppercase tracking-widest">{actor}</p>
              <h3 className="text-white font-bold text-base mb-2">{title}</h3>
              <p className="text-slate-400 text-sm leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── FAQ Section ──────────────────────────────────────────────────────────

function FamilyFAQSection({ t }: { t: any }) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const faqs = [
    {
      q: t.faq1Q || '¿Es espionaje o control?',
      a: t.faq1A || 'No. ByeBut mide tiempos de pantalla, NO ve contenido. Nunca sabemos qué mensaje escribió tu hijo. Solo cuánto tiempo estuvo activo.',
    },
    {
      q: t.faq2Q || '¿Mi hijo puede burlarse?',
      a: t.faq2A || 'No. ByeBut funciona a nivel del sistema operativo. Es invisible. Pero mejor: tu hijo ELIGE cumplir porque entiende el "por qué".',
    },
    {
      q: t.faq3Q || '¿Cuánto cuesta?',
      a: t.faq3A || '$4.99 USD/mes para la familia completa. Primer mes es gratis. Si no te gusta, cancelas sin preguntas.',
    },
    {
      q: t.faq4Q || '¿Funciona con todos los dispositivos?',
      a: t.faq4A || 'iOS, Android, Windows, macOS. Cualquier dispositivo que toque tu familia. Sin límite de aparatos.',
    },
    {
      q: t.faq5Q || '¿Qué pasa si mi hijo la desinstala?',
      a: t.faq5A || 'Los papás reciben alerta inmediatamente. Pero en 10 meses, solo 2% de familias tiene ese problema. Porque el pacto funcionó.',
    },
  ];

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setOpenFaq(openFaq === idx ? null : idx);
    }
    if (e.key === 'ArrowDown' && idx < faqs.length - 1) {
      e.preventDefault();
      setOpenFaq(idx + 1);
    }
    if (e.key === 'ArrowUp' && idx > 0) {
      e.preventDefault();
      setOpenFaq(idx - 1);
    }
  };

  return (
    <section className="py-20 px-6 bg-slate-900/50 border-y border-slate-800/60 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.faqTitle || 'Preguntas que probablemente tenés'}
          </h2>
        </div>

        <div className="space-y-4" role="region" aria-label="Preguntas frecuentes">
          {faqs.map((faq, idx) => (
            <button
              key={idx}
              onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              aria-expanded={openFaq === idx}
              aria-controls={`faq-answer-${idx}`}
              className="w-full text-left rounded-2xl p-6 bg-slate-900/80 border border-slate-700 hover:border-teal-500/50 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 focus:ring-offset-slate-900 transition-all"
            >
              <div className="flex items-center justify-between gap-4">
                <span className="text-lg font-bold text-white">{faq.q}</span>
                <ChevronRight
                  className={`w-5 h-5 text-teal-400 shrink-0 transition-transform ${
                    openFaq === idx ? 'rotate-90' : ''
                  }`}
                  aria-hidden="true"
                />
              </div>

              {openFaq === idx && (
                <p 
                  id={`faq-answer-${idx}`}
                  className="text-slate-300 text-sm mt-4 leading-relaxed"
                >
                  {faq.a}
                </p>
              )}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Pricing Section ──────────────────────────────────────────────────────
// Precios importados de src/lib/pricing.ts (fuente única de verdad)
import { FAMILY_PRICING } from '../lib/pricing';

function FamilyPricingSection({
  t,
  onSubscribeFamily,
}: {
  t: any;
  onSubscribeFamily?: (plan: string) => void;
}) {
  const [selectedPlan, setSelectedPlan] = useState<'starter' | 'premium'>('premium');

  const plans = [
    {
      name: t.plan1Name || 'Gratuito',
      price: '$0',
      period: 'para siempre',
      desc: 'Para dar los primeros pasos',
      features: [
        'Hasta 2 dispositivos',
        'Tablero básico de logros',
        'Pacto familiar interactivo',
        'Reportes semanales',
      ],
      cta: 'Comenzar Gratis',
      highlight: false,
      ctaStyle: 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700',
      planKey: 'free',
    },
    {
      name: t.plan2Name || 'Premium Familiar',
      price: `$${FAMILY_PRICING.premium.monthlyUSD.toFixed(2)}`,
      period: '/mes · anual $49.99/año',
      desc: 'Desbloquea la experiencia completa',
      features: [
        'Dispositivos ilimitados',
        'Asistente de crianza con IA',
        'Desafíos familiares sin límite',
        'Reportes ejecutivos PDF/Excel',
        'Alertas de uso excesivo',
        'Talleres mensuales con psicopedagogos',
      ],
      cta: `Probar ${FAMILY_PRICING.premium.trialDays} Días Gratis`,
      highlight: true,
      ctaStyle: 'bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white border border-teal-400/30',
      planKey: 'premium',
    },
  ];

  return (
    <section className="py-20 px-6 relative z-10">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-2xl md:text-4xl font-black text-white mb-3 tracking-tight">
            {t.pricingTitle || 'Elige el plan ideal para tu hogar'}
          </h2>
          <p className="text-slate-400 text-base">{t.pricingSubtitle || '14 días de prueba gratis. Sin compromisos.'}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col rounded-3xl p-8 border transition-all duration-200 ${
                plan.highlight
                  ? 'border-teal-400 bg-gradient-to-b from-teal-950/40 to-slate-900 shadow-2xl shadow-teal-500/10 scale-[1.03]'
                  : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
              }`}
            >
              {plan.highlight && (
                <span className="self-start mb-4 text-[10px] font-black uppercase tracking-widest px-3.5 py-1.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/30">
                  Recomendado
                </span>
              )}
              <h3 className="text-white font-black text-2xl mb-2">{plan.name}</h3>
              <p className="text-slate-500 text-sm mb-6">{plan.desc}</p>

              <div className="mb-6">
                <span className={`text-5xl font-black ${plan.highlight ? 'text-teal-300' : 'text-white'}`}>
                  {plan.price}
                </span>
                <span className="text-slate-400 text-sm ml-2">{plan.period}</span>
              </div>

              <ul className="space-y-3.5 mb-8 flex-1">
                {plan.features.map((feature: string) => (
                  <li key={feature} className="flex items-center gap-3 text-slate-300 text-sm">
                    <CheckCircle2 className={`w-5 h-5 shrink-0 ${plan.highlight ? 'text-teal-400' : 'text-emerald-400'}`} />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => {
                  if (onSubscribeFamily) {
                    onSubscribeFamily(plan.name.toLowerCase().replace(' ', '-'));
                  }
                }}
                className={`w-full py-4 rounded-2xl font-black text-base cursor-pointer hover:scale-[1.02] active:scale-95 transition-all duration-200 ${plan.ctaStyle}`}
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

// ─── Contact Section ──────────────────────────────────────────────────────

interface FamilyContactForm {
  email: string;
  name: string;
  kidsAges: string;
  mainConcern: string;
}

function FamilyContactSection({
  t,
  onScrollToContact,
}: {
  t: any;
  onScrollToContact: () => void;
}) {
  const [form, setForm] = useState<FamilyContactForm>({
    email: '',
    name: '',
    kidsAges: '',
    mainConcern: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof FamilyContactForm, string>>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof FamilyContactForm, boolean>>>({});

  const validate = (): boolean => {
    const errs: typeof errors = {};
    if (!form.name.trim()) errs.name = 'Requerido';
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) errs.email = 'Email inválido';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitted(true);
  };

  const handleBlur = (field: keyof FamilyContactForm) => {
    setTouched({ ...touched, [field]: true });
    // Validate individual field
    const errs: typeof errors = { ...errors };
    if (field === 'name' && !form.name.trim()) {
      errs.name = 'Requerido';
    } else if (field === 'email' && (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email))) {
      errs.email = 'Email inválido';
    } else {
      delete errs[field];
    }
    setErrors(errs);
  };

  const field =
    'w-full px-4 py-3 bg-slate-800/60 border border-slate-700 rounded-xl text-white text-sm placeholder:text-slate-600 focus:outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/30 transition-all';

  const errorClass = 'border-red-500/60 focus:border-red-500 focus:ring-red-500/20';

  return (
    <section id="family-contact" className="py-20 px-6 bg-slate-900/50 border-t border-slate-800/60 relative z-10">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-2xl md:text-3xl font-black text-white mb-3 tracking-tight">
            {t.contactTitle || 'Empieza hoy, gratis'}
          </h2>
          <p className="text-slate-400 text-base leading-relaxed">
            {t.contactSubtitle || 'Solo tu email. Nada más. Acceso inmediato.'}
          </p>
        </div>

        {submitted ? (
          <div className="flex flex-col items-center gap-5 py-12 text-center">
            <div className="w-20 h-20 rounded-full bg-teal-500/10 border border-teal-500/30 flex items-center justify-center">
              <CheckCircle2 className="w-10 h-10 text-teal-400" aria-hidden="true" />
            </div>
            <h3 className="text-xl font-black text-white">{t.contactSuccess || '¡Bienvenido!'}</h3>
            <p className="text-slate-400 text-sm max-w-sm">
              {t.contactSuccessMessage || 'Revisa tu email para acceder. Si no ves nada, revisa Spam.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="family-name" className="block text-xs font-semibold text-slate-400 mb-1.5">
                  <User className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  Tu nombre <span aria-label="requerido" className="text-red-400">*</span>
                </label>
                <input
                  id="family-name"
                  type="text"
                  required
                  aria-required="true"
                  aria-invalid={touched.name && errors.name ? "true" : "false"}
                  aria-describedby={touched.name && errors.name ? "family-name-error" : undefined}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  onBlur={() => handleBlur('name')}
                  placeholder="María"
                  className={`${field} ${touched.name && errors.name ? errorClass : ''}`}
                />
                {touched.name && errors.name && (
                  <p id="family-name-error" className="text-red-400 text-xs mt-1" role="alert">
                    {errors.name}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="family-email" className="block text-xs font-semibold text-slate-400 mb-1.5">
                  <Mail className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  Tu email <span aria-label="requerido" className="text-red-400">*</span>
                </label>
                <input
                  id="family-email"
                  type="email"
                  required
                  aria-required="true"
                  aria-invalid={touched.email && errors.email ? "true" : "false"}
                  aria-describedby={touched.email && errors.email ? "family-email-error" : undefined}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  onBlur={() => handleBlur('email')}
                  placeholder="maria@ejemplo.com"
                  className={`${field} ${touched.email && errors.email ? errorClass : ''}`}
                />
                {touched.email && errors.email && (
                  <p id="family-email-error" className="text-red-400 text-xs mt-1" role="alert">
                    {errors.email}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="family-kids-ages" className="block text-xs font-semibold text-slate-400 mb-1.5">
                Edades de tus hijos (opcional)
              </label>
              <input
                id="family-kids-ages"
                type="text"
                value={form.kidsAges}
                onChange={(e) => setForm({ ...form, kidsAges: e.target.value })}
                placeholder="Ej: 9, 14, 16"
                className={field}
              />
            </div>

            <div>
              <label htmlFor="family-concern" className="block text-xs font-semibold text-slate-400 mb-1.5">
                ¿Cuál es tu principal preocupación? (opcional)
              </label>
              <select
                id="family-concern"
                value={form.mainConcern}
                onChange={(e) => setForm({ ...form, mainConcern: e.target.value })}
                className={`${field} appearance-none pr-8 cursor-pointer`}
              >
                <option value="">— Seleccionar —</option>
                <option value="peleas">Peleas diarias por el teléfono</option>
                <option value="seguridad">Seguridad y privacidad</option>
                <option value="conexion">Falta de conexión familiar</option>
                <option value="tiempo">Demasiado tiempo de pantalla</option>
                <option value="otro">Otra</option>
              </select>
            </div>

            <button
              type="submit"
              aria-label="Comenzar prueba gratuita de ByeBut"
              className="group w-full py-4 bg-gradient-to-r from-teal-500 via-teal-600 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-base rounded-2xl shadow-xl shadow-teal-500/20 hover:shadow-teal-500/35 hover:scale-[1.01] active:scale-95 transition-all duration-200 cursor-pointer border border-teal-400/30 relative overflow-hidden flex items-center justify-center gap-3 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 focus:ring-offset-slate-900"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              <Heart className="w-5 h-5" aria-hidden="true" />
              Comenzar Mi Prueba Gratis
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
            </button>

            <p className="text-center text-slate-600 text-xs">
              Sin tarjeta de crédito. 14 días gratis. Cancela cuando quieras.
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
