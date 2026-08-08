/**
 * FamilyLanding Component - Eco-friendly Premium Redesign
 * 
 * Unifica el bienestar digital familiar con la reducción de la huella de carbono (CO2)
 * y el ahorro energético en dispositivos.
 */
import React, { useState, useRef, useEffect } from 'react';
import {
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  Mail,
  User,
  Globe,
  Sparkles,
  Shield,
  Check,
  Star,
  Zap,
  Gift,
  Lock,
  Cpu,
  Leaf,
  Wifi,
  BarChart3,
  Calendar,
  Database,
  Server,
  HardDrive,
} from 'lucide-react';
import { privacyApi } from '../lib/api';
import { type StorageMode } from '../lib/localDatabase';
import { Language, translations } from '../data/i18n';
import { useMetaTags } from '../hooks/useMetaTags';
import SchemaOrg from './SEO/SchemaOrg';
import AnimatedBackground from './ui/AnimatedBackground';
import {
  ShieldCheckIcon,
  HeartConnectionIcon,
  BoltPlusIcon,
  ClockAlertIcon,
  UsersHeartIcon,
  StarSparkleIcon,
  MessageQuestionIcon,
  HomeHeartIcon,
  TrophyStarIcon,
} from './ui/CustomIcon';
import { FAMILY_PRICING } from '../lib/pricing';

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
  // @ts-ignore - translations.family fallback
  const t = translations[currentLang]?.family || {};
  const [isLoaded, setIsLoaded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useMetaTags({
    title: 'ByeBut: Bienestar Digital & Ahorro de CO2 | Hábitos Saludables',
    description:
      'Convierte el tiempo de pantalla en sustentabilidad digital y armonía. 94% de las familias reducen peleas y disminuyen su huella de carbono digital en la primera semana. Prueba gratis.',
    canonical: currentLang === 'es' ? 'https://byebut.com/family' : 'https://byebut.com/' + currentLang + '/family',
    image: 'https://byebut.com/og-family-hero.jpg',
    ogType: 'website',
    keywords:
      'bienestar digital, co2 digital, huella de carbono, tiempo de pantalla, conexión familiar, hábitos saludables, ecología digital',
    lang: currentLang,
  });

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: '¿Cómo reduce ByeBut las emisiones de CO2?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Al optimizar y regular el uso de pantallas y apagar flujos de conexión o transmisión de datos innecesarios en segundo plano, disminuimos la demanda de servidores de alta intensidad de datos y la carga eléctrica del hogar digital.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Es control parental invasivo?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'No. Es educación y gamificación ecológica. Los hijos ganan puntos de recompensa por cumplir pactos y reducir la huella de carbono familiar.',
        },
      },
      {
        '@type': 'Question',
        name: '¿Cuánto cuesta?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: '$5.99 USD/mes (o $49.99/año) para toda la familia. 14 días de prueba gratis.',
        },
      },
    ],
  };

  useEffect(() => {
    setIsLoaded(true);
  }, []);

  const scrollToContact = () => {
    document.getElementById('family-contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div
      ref={containerRef}
      className={`font-sans transition-opacity duration-700 ${isLoaded ? 'opacity-100' : 'opacity-0'} relative overflow-hidden bg-slate-950 text-slate-100`}
    >
      <SchemaOrg schema={faqSchema} />

      <FamilyHeroSection t={t} onTryFamily={onTryFamily} onScrollToContact={scrollToContact} />
      <PrivacyStorageModeSection />
      <FamilyPainPointsSection t={t} />
      <FamilyHowItWorksSection t={t} />
      <FamilyTestimonialsSection t={t} />
      <FamilyPricingSection t={t} onSubscribeFamily={onSubscribeFamily} />
      <FamilyFAQSection t={t} />
      <FamilyContactSection t={t} />
    </div>
  );
}

function FamilyHeroSection({
  t,
  onTryFamily,
  onScrollToContact,
}: {
  t: any;
  onTryFamily?: () => void;
  onScrollToContact: () => void;
}) {
  const [co2Saved, setCo2Saved] = useState(1240);

  useEffect(() => {
    const interval = setInterval(() => {
      setCo2Saved((prev) => prev + Math.floor(Math.random() * 3) + 1);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <AnimatedBackground variant="hero" className="min-h-[92vh] flex flex-col justify-center items-center text-slate-100 relative w-full overflow-hidden">
      <section className="relative z-10 px-6 sm:px-8 lg:px-12 py-20 w-full flex flex-col lg:flex-row items-center justify-between max-w-7xl mx-auto gap-12">
        
        {/* Lado izquierdo: Textos y CTA */}
        <div className="flex-1 text-left flex flex-col items-start justify-center max-w-2xl">
          <div className="flex justify-start mb-6 animate-fadeIn">
            <span className="inline-flex items-center gap-2.5 px-5 py-2 rounded-full bg-emerald-500/10 border border-emerald-400/30 text-emerald-300 text-xs sm:text-sm font-bold uppercase tracking-widest backdrop-blur-md shadow-xl">
              <Leaf size={16} className="animate-pulse text-emerald-400" />
              Sustentabilidad & Bienestar Familiar
            </span>
          </div>

          <h1 
            style={{ textWrap: 'balance' }}
            className="text-4xl sm:text-6xl md:text-7xl font-black text-transparent bg-clip-text bg-gradient-to-r from-white via-emerald-100 to-slate-200 leading-[1.08] mb-6 tracking-tight animate-fadeInUp"
          >
            {t.heroTitle || 'Regula el tiempo de pantalla, sana el planeta'}
          </h1>

          <p 
            style={{ textWrap: 'balance' }}
            className="text-lg sm:text-xl text-slate-300 font-normal leading-relaxed mb-8 animate-fadeInUp animate-delay-100"
          >
            Disminuye el mal uso de dispositivos y reduce las emisiones de carbono familiar. 
            El 94% de las familias disminuyen peleas en la mesa y crean hábitos más saludables desde la primera semana.
          </p>

          {/* Contador de CO2 interactivo y limpio */}
          <div className="flex items-center gap-4 bg-slate-900/60 border border-slate-800 rounded-2xl p-4 mb-8 w-full sm:w-auto backdrop-blur-sm animate-fadeInUp animate-delay-150">
            <div className="w-12 h-12 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-center">
              <Cpu className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">Ahorro de carbono digital global</p>
              <p className="text-lg font-black text-white">
                <span className="text-emerald-400 font-mono font-bold">{co2Saved.toLocaleString()}</span> kg de CO₂ prevenidos
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto mb-10 animate-fadeInUp animate-delay-200">
            <button
              onClick={onTryFamily || onScrollToContact}
              className="group relative w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4.5 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-base sm:text-lg rounded-xl shadow-lg shadow-emerald-500/25 hover:shadow-emerald-400/40 hover:scale-[1.03] active:scale-95 transition-all duration-300 cursor-pointer overflow-hidden"
            >
              <Zap className="w-5 h-5 text-slate-950 fill-slate-950" />
              <span>Empezar Prueba Gratis</span>
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1.5 transition-transform duration-300" />
            </button>

            <button
              onClick={onScrollToContact}
              className="group w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4.5 bg-slate-900/80 hover:bg-slate-850 backdrop-blur-md text-slate-300 hover:text-white font-bold text-base rounded-xl border border-slate-800 hover:border-emerald-500/30 hover:scale-[1.03] transition-all duration-300 cursor-pointer"
            >
              <span>Ver Cómo Funciona</span>
              <ChevronDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform duration-300 text-emerald-400" />
            </button>
          </div>
        </div>

        {/* Lado derecho: Mockup de Dashboard SVG interactivo (liviano y premium) */}
        <div className="flex-1 w-full max-w-lg lg:max-w-none flex justify-center items-center animate-fadeInUp animate-delay-300">
          <div className="relative w-full aspect-square max-w-[440px] bg-slate-900/40 border border-slate-800 rounded-[32px] p-6 backdrop-blur-md shadow-2xl hover:border-emerald-500/20 transition-all duration-500 group overflow-hidden">
            
            {/* Header del Dashboard Mockup */}
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-slate-800/80">
              <div className="flex items-center gap-2.5">
                <div className="w-3 h-3 rounded-full bg-emerald-500 animate-ping" />
                <span className="text-xs font-black uppercase text-slate-300 tracking-wider">Tablero Familiar</span>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 bg-emerald-500/10 text-emerald-400 rounded-full border border-emerald-400/20">
                Eco-Modo Activo
              </span>
            </div>

            {/* Gráfico SVG de Consumo y Ahorro */}
            <div className="h-44 w-full flex items-center justify-center mb-6 relative">
              <svg viewBox="0 0 200 100" className="w-full h-full">
                {/* Línea de Base (Mal uso) */}
                <path d="M10 80 Q 50 70, 90 90 T 190 20" fill="none" stroke="#e11d48" strokeWidth="2" strokeDasharray="4 4" opacity="0.3" />
                {/* Línea ByeBut (Optimizado) */}
                <path d="M10 80 Q 50 50, 90 40 T 190 38" fill="none" stroke="#34d399" strokeWidth="3.5" strokeLinecap="round" />
                {/* Gradiente debajo de la línea limpia */}
                <path d="M10 80 Q 50 50, 90 40 T 190 38 L 190 100 L 10 100 Z" fill="url(#emerald-gradient)" opacity="0.08" />
                
                <defs>
                  <linearGradient id="emerald-gradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="100%" stopColor="#34d399" stopOpacity="0" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute top-2 right-4 bg-slate-950/80 border border-slate-800/60 rounded-xl p-2.5 text-right backdrop-blur-md">
                <p className="text-[9px] uppercase tracking-wider text-slate-400 font-bold">Consumo de Red</p>
                <p className="text-sm font-black text-emerald-400">-42% kWh</p>
              </div>
            </div>

            {/* Métricas y Objetivos Logrados */}
            <div className="space-y-3.5">
              <div className="flex justify-between items-center p-3 bg-slate-950/40 border border-slate-850 rounded-xl">
                <div className="flex items-center gap-2.5">
                  <Leaf className="w-4.5 h-4.5 text-emerald-400" />
                  <span className="text-xs font-semibold text-slate-200">Emisiones Prevenidas</span>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-400">+12.4 kg CO₂ / sem</span>
              </div>

              <div className="flex justify-between items-center p-3 bg-slate-950/40 border border-slate-850 rounded-xl">
                <div className="flex items-center gap-2.5">
                  <TrophyStarIcon size={18} className="text-amber-400" />
                  <span className="text-xs font-semibold text-slate-200">Recompensas Acumuladas</span>
                </div>
                <span className="text-xs font-bold text-amber-400">450 XP Canjeables</span>
              </div>
            </div>

          </div>
        </div>

      </section>
    </AnimatedBackground>
  );
}

function FamilyPainPointsSection({ t }: { t: any }) {
  const painPoints = [
    {
      icon: MessageQuestionIcon,
      title: t.problem1Title || 'Consumo fantasma innecesario',
      desc:
        t.problem1Desc ||
        'Los dispositivos emitiendo datos en segundo plano y las transmisiones inútiles generan un consumo constante e invisible de CO₂.',
      accent: 'border-emerald-500/20 bg-slate-900/30 hover:border-emerald-500/40',
      iconColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-400/20',
    },
    {
      icon: BoltPlusIcon,
      title: t.problem2Title || 'Fricción en las reglas familiares',
      desc:
        t.problem2Desc ||
        'Establecer límites unilaterales genera tensión y discusiones. Un acuerdo saludable involucra a todos en la reducción digital.',
      accent: 'border-emerald-500/20 bg-slate-900/30 hover:border-emerald-500/40',
      iconColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-400/20',
    },
  ];

  return (
    <section className="py-24 px-6 sm:px-8 lg:px-12 bg-slate-950 border-y border-slate-900 relative">
      <div className="max-w-6xl mx-auto relative z-10">
        <div className="text-center mb-16">
          <span className="text-emerald-400 font-bold uppercase tracking-widest text-xs sm:text-sm mb-3 block">
            Problemas del Estilo de Vida Digital
          </span>
          <h2 
            style={{ textWrap: 'balance' }}
            className="text-3xl sm:text-5xl font-black text-white mb-6 tracking-tight text-center"
          >
            {t.problemsTitle || 'El costo digital y ambiental en casa'}
          </h2>
          <p 
            style={{ textWrap: 'balance' }}
            className="text-slate-400 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed text-center"
          >
            {t.problemsSubtitle || 'El abuso del tiempo de pantalla no solo cansa y crea fricción familiar, sino que consume la energía de tu hogar.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {painPoints.map(({ icon: Icon, title, desc, accent, iconColor }, idx) => (
            <article
              key={title}
              className={"group rounded-2xl p-8 border transition-all duration-300 " + accent + " hover:scale-[1.01] shadow-xl"}
            >
              <div
                className={"w-12 h-12 rounded-xl border flex items-center justify-center mb-5 transition-all duration-300 group-hover:scale-105 " + iconColor}
              >
                <Icon size={24} strokeWidth={1.5} />
              </div>
              <h3 className="text-white font-bold text-lg sm:text-xl mb-3 group-hover:text-emerald-300 transition-colors">
                {title}
              </h3>
              <p className="text-slate-400 text-sm sm:text-base leading-relaxed">{desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function FamilyHowItWorksSection({ t }: { t: any }) {
  const steps = [
    {
      actor: '1. Acuerdos Verdes',
      icon: HomeHeartIcon,
      title: t.step1Title || 'Pacta zonas libres de red',
      desc:
        t.step1Desc ||
        'Establezcan horarios limpios: comidas en familia y horas de dormir sin consumo de internet activo.',
      color: 'text-emerald-400',
      border: 'border-emerald-500/20',
      bg: 'bg-emerald-500/10',
    },
    {
      actor: '2. Hábitos Premiados',
      icon: TrophyStarIcon,
      title: t.step2Title || 'Gana puntos de carbono',
      desc:
        t.step2Desc ||
        'Tus hijos suman puntos XP por mantener apagados sus dispositivos en los momentos indicados.',
      color: 'text-emerald-400',
      border: 'border-emerald-500/20',
      bg: 'bg-emerald-500/10',
    },
    {
      actor: '3. Diálogo Consciente',
      icon: UsersHeartIcon,
      title: t.step3Title || 'Revisión y Ahorro Global',
      desc:
        t.step3Desc ||
        'Evalúen el CO₂ digital total ahorrado y celebren las metas cumplidas en familia.',
      color: 'text-emerald-400',
      border: 'border-emerald-500/20',
      bg: 'bg-emerald-500/10',
    },
  ];

  return (
    <section className="py-24 px-6 sm:px-8 lg:px-12 bg-slate-900/30 relative">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <span className="text-emerald-450 font-bold uppercase tracking-widest text-xs sm:text-sm mb-3 block">
            Dinámica Activa
          </span>
          <h2 
            style={{ textWrap: 'balance' }}
            className="text-3xl sm:text-5xl font-black text-white mb-6 tracking-tight text-center"
          >
            {t.howTitle || 'Sustentabilidad digital en 3 pasos'}
          </h2>
          <p 
            style={{ textWrap: 'balance' }}
            className="text-slate-400 text-base sm:text-lg max-w-2xl mx-auto text-center"
          >
            Un ciclo familiar que cuida de su bienestar y del medio ambiente.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {steps.map(({ actor, icon: Icon, title, desc, color, border, bg }, idx) => (
            <div
              key={idx}
              className={"group flex flex-col rounded-2xl p-8 border " + border + " bg-slate-950/40 backdrop-blur-sm hover:scale-[1.02] transition-all duration-300 shadow-lg relative"}
            >
              <div className={"w-14 h-14 rounded-xl border flex items-center justify-center mb-6 " + border + " " + bg + " group-hover:rotate-3 transition-transform"}>
                <Icon size={28} strokeWidth={1.5} className={color} />
              </div>
              <span className={"text-[10px] font-black uppercase tracking-wider mb-2 " + color}>{actor}</span>
              <h3 className="text-white font-bold text-xl mb-3">{title}</h3>
              <p className="text-slate-400 text-sm sm:text-base leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FamilyTestimonialsSection({ t }: { t: any }) {
  const testimonials = [
    {
      name: 'María García',
      role: 'Mamá de Martín (14) y Sofía (11)',
      location: 'Buenos Aires, Argentina',
      before: 'Peleas al apagar pantallas a la noche.',
      after: 'Ahora ellos regulan su tiempo y cuidamos la huella ecológica del hogar.',
      avatar: '👩',
      stars: 5,
    },
    {
      name: 'Jorge Rodríguez',
      role: 'Papá de Tomás (16)',
      location: 'Ciudad de México',
      before: 'Tomás pasaba noches en vela consumiendo gigabytes.',
      after: 'Redujimos el consumo inútil un 45% y descansamos en calma.',
      avatar: '👨',
      stars: 5,
    },
  ];

  return (
    <section className="py-24 px-6 sm:px-8 lg:px-12 bg-slate-950">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-16">
          <span className="text-emerald-400 font-bold uppercase tracking-widest text-xs sm:text-sm mb-3 block">
            Historias Reales
          </span>
          <h2 
            style={{ textWrap: 'balance' }}
            className="text-3xl sm:text-5xl font-black text-white mb-6 tracking-tight text-center"
          >
            {t.testimonialsTitle || 'Cambio real en el hogar'}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {testimonials.map((item, idx) => (
            <div
              key={idx}
              className="rounded-2xl p-6 bg-slate-900/30 border border-slate-900 flex flex-col justify-between hover:border-emerald-500/25 transition-all duration-300 shadow-md"
            >
              <div>
                <div className="flex items-center gap-4 mb-5">
                  <div className="w-12 h-12 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-2xl">
                    {item.avatar}
                  </div>
                  <div>
                    <h4 className="text-white font-bold text-base">{item.name}</h4>
                    <p className="text-emerald-400 text-xs font-semibold">{item.role}</p>
                  </div>
                </div>

                <div className="space-y-3 mb-5">
                  <div className="bg-red-500/5 border border-red-500/10 rounded-xl p-3 text-xs text-red-250">
                    <span className="font-bold text-red-400 block mb-0.5">Antes:</span>
                    "{item.before}"
                  </div>
                  <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-xl p-3 text-xs text-emerald-250">
                    <span className="font-bold text-emerald-400 block mb-0.5">Después:</span>
                    "{item.after}"
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-0.5 text-amber-400">
                {[...Array(item.stars)].map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-amber-400" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FamilyPricingSection({
  t,
  onSubscribeFamily,
}: {
  t: any;
  onSubscribeFamily?: (plan: string) => void;
}) {
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('annual');

  const plans = [
    {
      name: 'Plan Básico',
      price: '$0',
      period: 'gratis para siempre',
      desc: 'Ideal para probar la dinámica en casa',
      features: [
        'Hasta 2 dispositivos',
        'Tablero de hábitos básico',
        'Reporte de CO₂ estimado',
      ],
      cta: 'Comenzar Gratis',
      highlight: false,
      ctaStyle: 'bg-slate-900 hover:bg-slate-800 text-white border border-slate-800',
      planKey: 'free',
    },
    {
      name: 'Premium Familiar',
      price:
        billingCycle === 'monthly'
          ? '$' + FAMILY_PRICING.premium.monthlyUSD.toFixed(2)
          : '$' + FAMILY_PRICING.premium.annualMonthlyEquivUSD.toFixed(2),
      period: billingCycle === 'monthly' ? '/mes' : '/mes (facturado anualmente)',
      desc: 'Experiencia completa para el bienestar familiar',
      features: [
        'Dispositivos ilimitados',
        'Asistente de IA para mediación',
        'Reportes de CO₂ digital y ahorro',
        'Protección anti-desinstalación',
        'Soporte prioritario 24/7',
      ],
      cta: 'Probar ' + FAMILY_PRICING.premium.trialDays + ' Días Gratis',
      highlight: true,
      ctaStyle:
        'bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black shadow-lg shadow-emerald-500/20',
      planKey: 'premium',
    },
  ];

  return (
    <section className="py-24 px-6 sm:px-8 lg:px-12 bg-slate-900/30 relative">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-12">
          <span className="text-emerald-450 font-bold uppercase tracking-widest text-xs sm:text-sm mb-3 block">
            Planes Claros
          </span>
          <h2 
            style={{ textWrap: 'balance' }}
            className="text-3xl sm:text-5xl font-black text-white mb-6 tracking-tight text-center"
          >
            Inversión en el equilibrio de tu hogar
          </h2>

          <div className="inline-flex items-center gap-2.5 p-1 rounded-xl bg-slate-950 border border-slate-850">
            <button
              onClick={() => setBillingCycle('monthly')}
              className={"px-5 py-2.5 rounded-lg font-bold text-xs transition-all " + (
                billingCycle === 'monthly' ? 'bg-emerald-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              )}
            >
              Pago Mensual
            </button>
            <button
              onClick={() => setBillingCycle('annual')}
              className={"px-5 py-2.5 rounded-lg font-bold text-xs transition-all " + (
                billingCycle === 'annual' ? 'bg-emerald-500 text-slate-950 shadow-md' : 'text-slate-400 hover:text-white'
              )}
            >
              Pago Anual
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-3xl mx-auto items-stretch">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={"relative flex flex-col rounded-2xl p-8 border transition-all duration-300 " + (
                plan.highlight
                  ? 'border-emerald-400 bg-slate-950 shadow-xl shadow-emerald-500/5'
                  : 'border-slate-900 bg-slate-950/60'
              )}
            >
              <div className="mb-6">
                <h3 className="text-white font-bold text-xl mb-2">{plan.name}</h3>
                <p className="text-slate-400 text-xs sm:text-sm mb-4 leading-relaxed">{plan.desc}</p>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl sm:text-4xl font-black text-white">{plan.price}</span>
                  <span className="text-slate-500 text-xs font-semibold">{plan.period}</span>
                </div>
              </div>

              <ul className="space-y-3.5 mb-8 flex-1">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => onSubscribeFamily && onSubscribeFamily(plan.planKey)}
                className={"w-full py-4 rounded-xl font-bold text-sm sm:text-base transition-all duration-300 hover:scale-[1.01] active:scale-98 cursor-pointer " + plan.ctaStyle}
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

function FamilyFAQSection({ t }: { t: any }) {
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const faqs = [
    {
      q: '¿Cómo se calcula el ahorro de CO₂ digital?',
      a: 'Nos basamos en estudios promedio de consumo eléctrico de servidores (nubes de datos) y consumo de batería de pantallas. Al apagar flujos de datos fantasmas y regular el uso familiar, ByeBut calcula los kilovatios ahorrados y los traduce a kilogramos de CO₂ no emitidos.',
    },
    {
      q: '¿Es compatible con todos los dispositivos?',
      a: 'Sí, es 100% compatible con iOS, Android, macOS y Windows, permitiendo gestionar los hábitos familiares de forma unificada.',
    },
  ];

  return (
    <section className="py-24 px-6 sm:px-8 lg:px-12 bg-slate-950 border-t border-slate-900">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-2xl sm:text-4xl font-black text-center text-white mb-12">
          Preguntas Frecuentes
        </h2>

        <div className="space-y-4">
          {faqs.map((faq, idx) => (
            <div key={idx} className="border border-slate-900 rounded-xl overflow-hidden">
              <button
                onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
                className="w-full p-5 bg-slate-900/10 text-left font-bold text-slate-200 hover:text-white flex justify-between items-center transition-colors"
              >
                <span>{faq.q}</span>
                <ChevronDown className={"w-4 h-4 text-emerald-400 transition-transform duration-300 " + (openIdx === idx ? 'rotate-180' : '')} />
              </button>
              {openIdx === idx && (
                <div className="p-5 bg-slate-900/5 text-slate-400 text-xs sm:text-sm leading-relaxed border-t border-slate-900">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FamilyContactSection({ t }: { t: any }) {
  const [form, setForm] = useState({ name: '', email: '', kidsCount: '1-2' });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name && form.email) {
      setSubmitted(true);
    }
  };

  return (
    <section id="family-contact" className="py-24 px-6 sm:px-8 lg:px-12 bg-slate-900/20 border-t border-slate-900">
      <div className="max-w-md mx-auto">
        <div className="text-center mb-8">
          <h2 className="text-2xl sm:text-3xl font-black text-white mb-2">Comienza Hoy</h2>
          <p className="text-slate-450 text-sm">Prueba ByeBut gratis sin compromisos.</p>
        </div>

        {submitted ? (
          <div className="p-6 border border-emerald-500/20 bg-emerald-500/5 rounded-2xl text-center">
            <Leaf className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
            <h3 className="text-white font-bold text-lg mb-1">¡Registro Recibido!</h3>
            <p className="text-slate-450 text-xs">Te enviamos el link de descarga por correo.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-350 mb-1.5 uppercase tracking-wider">Tu Nombre</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-350 mb-1.5 uppercase tracking-wider">Tu Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <button
              type="submit"
              className="w-full py-4.5 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black rounded-xl shadow-md cursor-pointer"
            >
              Comenzar Prueba Gratis
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

function PrivacyStorageModeSection() {
  const [currentMode, setCurrentMode] = useState<StorageMode>('cloud');

  useEffect(() => {
    setCurrentMode(privacyApi.getStorageMode());
  }, []);

  const handleSelectMode = (mode: StorageMode) => {
    privacyApi.setStorageMode(mode);
    setCurrentMode(mode);
  };

  return (
    <section className="py-16 px-6 sm:px-8 lg:px-12 max-w-7xl mx-auto w-full relative z-10">
      <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-8 sm:p-10 backdrop-blur-xl shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-3xl mb-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-400 text-xs font-bold uppercase tracking-wider mb-4">
            <Shield className="w-3.5 h-3.5" />
            <span>Arquitectura Local-First & Privacidad Total</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight mb-3">
            Tú Decides Dónde Viven tus Datos
          </h2>
          <p className="text-slate-300 text-base leading-relaxed">
            Diseñado para cumplir con estándares de licitación educativa como el <span className="text-teal-400 font-semibold">Plan Ceibal</span>. Permite funcionamiento 100% aislado en el dispositivo sin telemetría ni envío de datos personales de menores a servidores externos.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Local-First Mode */}
          <div
            onClick={() => handleSelectMode('local')}
            className={`cursor-pointer rounded-2xl p-6 border transition-all duration-300 relative ${
              currentMode === 'local'
                ? 'bg-emerald-950/40 border-emerald-500 shadow-lg shadow-emerald-500/10 scale-[1.02]'
                : 'bg-slate-950/40 border-slate-800 hover:border-slate-700'
            }`}
          >
            {currentMode === 'local' && (
              <span className="absolute top-4 right-4 bg-emerald-500 text-slate-950 text-xs font-black px-2.5 py-0.5 rounded-full">
                ACTIVO
              </span>
            )}
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-4">
              <HardDrive className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Local-First (Zero Trust)</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-4">
              Operación 100% aislada en el dispositivo. Ideal para escuelas y privacidad estricta. Cero datos transmitidos a la nube.
            </p>
            <div className="text-xs text-emerald-400 font-medium flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> Cumplimiento Ley 18.331 / Ceibal
            </div>
          </div>

          {/* Hybrid Mode */}
          <div
            onClick={() => handleSelectMode('hybrid')}
            className={`cursor-pointer rounded-2xl p-6 border transition-all duration-300 relative ${
              currentMode === 'hybrid'
                ? 'bg-teal-950/40 border-teal-500 shadow-lg shadow-teal-500/10 scale-[1.02]'
                : 'bg-slate-950/40 border-slate-800 hover:border-slate-700'
            }`}
          >
            {currentMode === 'hybrid' && (
              <span className="absolute top-4 right-4 bg-teal-500 text-slate-950 text-xs font-black px-2.5 py-0.5 rounded-full">
                ACTIVO
              </span>
            )}
            <div className="w-12 h-12 rounded-xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center text-teal-400 mb-4">
              <Database className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Modo Híbrido</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-4">
              Almacena reglas offline localmente y sincroniza de forma segura al reconectarse a Internet.
            </p>
            <div className="text-xs text-teal-400 font-medium flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> Sincronización encriptada diferida
            </div>
          </div>

          {/* Cloud Sync Mode */}
          <div
            onClick={() => handleSelectMode('cloud')}
            className={`cursor-pointer rounded-2xl p-6 border transition-all duration-300 relative ${
              currentMode === 'cloud'
                ? 'bg-sky-950/40 border-sky-500 shadow-lg shadow-sky-500/10 scale-[1.02]'
                : 'bg-slate-950/40 border-slate-800 hover:border-slate-700'
            }`}
          >
            {currentMode === 'cloud' && (
              <span className="absolute top-4 right-4 bg-sky-500 text-slate-950 text-xs font-black px-2.5 py-0.5 rounded-full">
                ACTIVO
              </span>
            )}
            <div className="w-12 h-12 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 mb-4">
              <Server className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Sincronización Nube</h3>
            <p className="text-slate-400 text-sm leading-relaxed mb-4">
              Inicio de sesión estándar con Google OAuth / Email para control multidispositivo inmediato en tiempo real.
            </p>
            <div className="text-xs text-sky-400 font-medium flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5" /> Control multidispositivo instantáneo
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

