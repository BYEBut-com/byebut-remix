import { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, Play, ArrowRight, Star, ShieldCheck, Users, Building2, 
  TreePine, Zap, Award, TrendingUp, Lock, Eye, Check, 
  ChevronRight, Heart, Globe, BarChart3, Target, Zap as Bolt,
  Flame, Gift, Crown, MousePointer2, Sparkles as SparklesIcon,
  HelpCircle, ChevronDown, Sliders, CheckCircle2,
  X, MessageSquare, Shield, Download, Monitor, Apple, Smartphone, Terminal
} from 'lucide-react';
import InstallWizard from './InstallWizard';
import { Language, translations } from '../data/i18n';

interface DualSegmentLandingProps {
  onTryFamily: () => void;
  onTryCorporate: () => void;
  onSubscribeFamily: (plan: string) => void;
  onSubscribeCorporate: (plan: string) => void;
  currentLang?: Language;
  onTryDemo?: () => void;
}

export default function DualSegmentLanding({
  onTryFamily,
  onTryCorporate,
  onSubscribeFamily,
  onSubscribeCorporate,
  currentLang = 'es',
  onTryDemo
}: DualSegmentLandingProps) {
  const t = translations[currentLang];
  const [activeSegment, setActiveSegment] = useState<'family' | 'corporate'>('family');
  const [isLoaded, setIsLoaded] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [scrollProgress, setScrollProgress] = useState(0);
  const [showInstallWizard, setShowInstallWizard] = useState(false);
  const [wizardPlatform, setWizardPlatform] = useState<'windows' | 'mac' | 'linux' | 'mobile' | undefined>(undefined);

  const openWizard = (platform?: 'windows' | 'mac' | 'linux' | 'mobile') => {
    setWizardPlatform(platform);
    setShowInstallWizard(true);
  };
  const containerRef = useRef<HTMLDivElement>(null);

  // Animate on mount with staggered effect
  useEffect(() => {
    setIsLoaded(true);
  }, []);

  // Mouse tracking for parallax effects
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

  // Scroll progress indicator
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = (scrollTop / docHeight) * 100;
      setScrollProgress(progress);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const jsonLdSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "ByeBut - Bienestar Digital & Conexión Familiar",
    "operatingSystem": "Web, iOS, Android",
    "applicationCategory": "LifestyleApplication, HealthApplication, ProductivityApplication",
    "offers": {
      "@type": "Offer",
      "price": "4.99",
      "priceCurrency": "USD"
    },
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.9",
      "ratingCount": "15000"
    }
  };

  return (
    <div 
      ref={containerRef}
      className={`font-sans transition-all duration-700 ${isLoaded ? 'opacity-100' : 'opacity-0'} relative overflow-hidden ${
        activeSegment === 'family'
          ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/40 text-slate-100'
          : 'bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/40 text-slate-100'
      }`}
      style={{
        background: activeSegment === 'family' 
          ? `radial-gradient(circle at ${mousePosition.x}% ${mousePosition.y}%, rgba(20, 184, 166, 0.15) 0%, transparent 50%), linear-gradient(135deg, #0f172a 0%, #0d948815 50%, #0f172a 100%)`
          : `radial-gradient(circle at ${mousePosition.x}% ${mousePosition.y}%, rgba(59, 130, 246, 0.15) 0%, transparent 50%), linear-gradient(135deg, #0f172a 0%, #2563eb15 50%, #0f172a 100%)`
      }}
    >
      {/* SEO Schema Injection */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdSchema) }}
      />

      {/* Scroll Progress Bar */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-500 via-blue-500 to-purple-500 z-50 transition-all duration-300" style={{ width: `${scrollProgress}%` }} />
      
      {/* Floating Particles Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" style={{ contain: 'strict' }}>
        {[...Array(12)].map((_, i) => (
          <div
            key={i}
            className={`absolute w-2 h-2 rounded-full animate-float ${
              activeSegment === 'family' ? 'bg-teal-400/20' : 'bg-blue-400/20'
            }`}
            style={{
              left: `${(i * 8.3) % 100}%`,
              top: `${(i * 12.5) % 100}%`,
              animationDelay: `${(i * 0.4) % 5}s`,
              animationDuration: `${6 + (i % 5)}s`
            }}
          />
        ))}
      </div>

      {/* Hero Section Dual */}
      <DualHeroSection 
        activeSegment={activeSegment}
        setActiveSegment={setActiveSegment}
        onTryFamily={onTryDemo || onTryFamily}
        onTryCorporate={onTryCorporate}
        t={t}
      />

      {/* DownloadBar — Zero Friction Native App Download */}
      <DownloadBar onOpenWizard={openWizard} t={t} />

      {/* Bento Grid Feature Showcase */}
      <BentoGridFeatures 
        activeSegment={activeSegment}
        onTryFamily={onTryFamily}
        onTryCorporate={onTryCorporate}
      />

      {/* Pricing with Optimized CTAs */}
      <DualPricingSection
        activeSegment={activeSegment}
        onSubscribeFamily={onSubscribeFamily}
        onSubscribeCorporate={onSubscribeCorporate}
      />

      {/* Final CTA with Loss Aversion */}
      <FinalConversionSection
        activeSegment={activeSegment}
        onTryFamily={onTryFamily}
        onTryCorporate={onTryCorporate}
      />

      {/* Install Wizard Modal */}
      <InstallWizard
        isOpen={showInstallWizard}
        onClose={() => { setShowInstallWizard(false); setWizardPlatform(undefined); }}
        showConnectStep={false}
        initialPlatform={wizardPlatform}
      />
    </div>
  );
}

// ============================================================================
// SUBCOMPONENTES CON NEUROMARKETING Y ALTA CREDIBILIDAD
// ============================================================================

// ─── DownloadBar ─────────────────────────────────────────────────────────────

function DownloadBar({ onOpenWizard, t }: { onOpenWizard: (platform?: 'windows' | 'mac' | 'linux' | 'mobile') => void; t: any }) {
  const [hoveredPlatform, setHoveredPlatform] = useState<string | null>(null);

  const platforms: { id: 'windows' | 'mac' | 'linux' | 'mobile'; label: string; sublabel: string; Icon: React.ComponentType<{ className?: string }>; color: string }[] = [
    { id: 'windows', label: 'Windows', sublabel: '.exe · .msi', Icon: Monitor, color: 'hover:text-blue-400 hover:border-blue-500/40' },
    { id: 'mac', label: 'macOS', sublabel: 'Apple Silicon · Intel', Icon: Apple, color: 'hover:text-slate-200 hover:border-slate-400/40' },
    { id: 'linux', label: 'Linux', sublabel: '.AppImage · .deb', Icon: Terminal, color: 'hover:text-orange-400 hover:border-orange-500/40' },
    { id: 'mobile', label: 'iOS · Android', sublabel: 'App Store · Play Store', Icon: Smartphone, color: 'hover:text-green-400 hover:border-green-500/40' },
  ];

  return (
    <section className="relative z-10 px-6 py-12">
      <div className="max-w-screen-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-500/10 border border-teal-500/20 text-teal-400 text-xs font-bold uppercase tracking-wider mb-4">
            <Download className="w-3.5 h-3.5" />
            Descarga directa · Sin intermediarios
          </div>
          <h2 className="text-2xl md:text-3xl font-black text-white mb-3 leading-tight">
            Instalación en <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-400 to-emerald-400">menos de 2 minutos</span>
          </h2>
          <p className="text-slate-400 text-sm max-w-lg mx-auto leading-relaxed">
            Hacé clic en tu sistema operativo. Se descarga el instalador, lo abrís, seguís los pasos y ByeBut queda activo automáticamente.
          </p>
        </div>

        {/* Platform grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          {platforms.map(({ id, label, sublabel, Icon, color }) => (
            <button
              key={id}
              onClick={() => onOpenWizard(id)}
              onMouseEnter={() => setHoveredPlatform(id)}
              onMouseLeave={() => setHoveredPlatform(null)}
              className={`group relative flex flex-col items-center gap-3 p-5 bg-slate-800/60 border border-slate-700/60 rounded-2xl transition-all duration-200 cursor-pointer text-slate-400 ${color} hover:bg-slate-800 hover:scale-[1.04] hover:shadow-xl active:scale-95`}
            >
              {/* Shimmer */}
              <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <div className={`w-12 h-12 rounded-xl bg-slate-700/60 border border-slate-600/40 flex items-center justify-center transition-all duration-200 group-hover:scale-110 ${hoveredPlatform === id ? 'rotate-3' : ''}`}>
                <Icon className="w-6 h-6" />
              </div>
              <div className="text-center">
                <p className="font-black text-white text-sm">{label}</p>
                <p className="text-xs text-slate-500 mt-0.5">{sublabel}</p>
              </div>
              <div className="flex items-center gap-1 text-xs font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                <Download className="w-3 h-3" />
                Descargar
              </div>
            </button>
          ))}
        </div>

        {/* One big CTA button */}
        <div className="flex flex-col items-center gap-3">
          <button
            onClick={() => onOpenWizard()}
            className="group flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-teal-500 via-teal-600 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-base rounded-2xl shadow-xl shadow-teal-500/20 hover:shadow-teal-500/40 hover:scale-[1.03] active:scale-95 transition-all duration-200 cursor-pointer border border-teal-400/30 relative overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
            <Download className="w-5 h-5 group-hover:animate-bounce" />
            <span>{t.landing?.downloadNow || 'Descargar ByeBut ahora — es gratis'}</span>
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </button>
          <div className="flex items-center gap-5 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><ShieldCheck className="w-3 h-3 text-teal-700" /> {t.landing?.noCreditCard || 'Sin tarjeta de crédito'}</span>
            <span className="flex items-center gap-1.5"><Check className="w-3 h-3 text-teal-700" /> {t.landing?.noRegistration || 'Sin registro previo'}</span>
            <span className="flex items-center gap-1.5"><Zap className="w-3 h-3 text-teal-700" /> {t.landing?.activeInMinutes || 'Activo en 2 minutos'}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
interface DualHeroSectionProps {
  activeSegment: 'family' | 'corporate';
  setActiveSegment: (segment: 'family' | 'corporate') => void;
  onTryFamily: () => void;
  onTryCorporate: () => void;
  t: any;
}

function DualHeroSection({
  activeSegment,
  setActiveSegment,
  onTryFamily,
  onTryCorporate,
  t
}: DualHeroSectionProps) {
  return (
    <section className="py-12 px-6 relative z-10">
      <div className="max-w-screen-2xl mx-auto text-center">
        {/* Unified Segment Selector Switcher Pill */}
        <div className="flex justify-center mb-10">
          <div className="bg-slate-800/90 backdrop-blur-xl rounded-2xl p-1.5 shadow-2xl border border-slate-700/60 inline-flex">
            <button
              onClick={() => setActiveSegment('family')}
              className={`px-8 py-3 rounded-xl font-bold text-sm transition-all duration-300 relative overflow-hidden group cursor-pointer ${
                activeSegment === 'family'
                  ? 'bg-gradient-to-r from-teal-500 to-emerald-500 text-white shadow-lg shadow-teal-500/30 scale-105'
                  : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <Users className="w-4 h-4 inline mr-2" />
              {t.landing?.forFamilies || 'Para Familias'}
            </button>
            <button
              onClick={() => setActiveSegment('corporate')}
              className={`px-8 py-3 rounded-xl font-bold text-sm transition-all duration-300 relative overflow-hidden group cursor-pointer ${
                activeSegment === 'corporate'
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30 scale-105'
                  : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <Building2 className="w-4 h-4 inline mr-2" />
              {t.landing?.forCompanies || 'Para Empresas'}
            </button>
          </div>
        </div>

        {/* Dynamic Hero Body with Micro-interactions */}
        <div className="transition-all duration-500 transform">
          {activeSegment === 'family' ? (
            <FamilyHeroContent onTry={onTryFamily} t={t} />
          ) : (
            <CorporateHeroContent onTry={onTryCorporate} />
          )}
        </div>
      </div>
    </section>
  );
}

function FamilyHeroContent({ onTry, t }: { onTry: () => void; t: any }) {
  const [buttonHovered, setButtonHovered] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div className="flex flex-col items-center">
      {/* H1 Principal Transformador */}
      <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white leading-[1.15] mb-6 max-w-screen-xl tracking-tight">
        {t.landing?.familyHeroTitle || 'Del conflicto diario a la armonía familiar'}
      </h1>

      {/* Subtítulo con Métrica Sustentada en Español LATAM */}
      <div className="relative mb-8 max-w-2xl">
        <p className="text-lg md:text-xl text-slate-300 font-normal leading-relaxed">
          ByeBut convierte el tiempo de pantalla en oportunidad de conexión. <span className="font-bold text-teal-300 underline decoration-teal-500/50 underline-offset-4 cursor-pointer relative" onMouseEnter={() => setShowTooltip(true)} onMouseLeave={() => setShowTooltip(false)}>
            94% de las familias*
          </span> reportan menos peleas y más diálogo en la primera semana.
        </p>

        {/* Tooltip de Neuromarketing */}
        {showTooltip && (
          <div className="absolute left-1/2 -translate-x-1/2 -top-14 bg-slate-900 text-slate-200 text-xs py-2 px-4 rounded-xl border border-teal-500/40 shadow-2xl z-30 w-72 text-center animate-fadeIn">
            * Basado en encuesta post-instalación realizada a 1,247 familias beta en Argentina, México y Chile durante enero-marzo 2026.
          </div>
        )}
      </div>

      {/* Primary CTA Container */}
      <div className="w-full max-w-md mb-4">
        <button
          onClick={onTry}
          onMouseEnter={() => setButtonHovered(true)}
          onMouseLeave={() => setButtonHovered(false)}
          className="w-full py-4 px-8 bg-gradient-to-r from-teal-500 via-teal-600 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-lg rounded-2xl shadow-xl shadow-teal-500/25 transition-all duration-300 flex items-center justify-center gap-3 relative overflow-hidden group transform hover:scale-[1.03] active:scale-95 cursor-pointer border border-teal-400/30"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
          <Play className={`w-5 h-5 fill-white transition-transform duration-300 ${buttonHovered ? 'scale-110' : ''}`} />
          <span>PROBAR GRATIS AHORA</span>
          <ArrowRight className={`w-5 h-5 transition-transform duration-300 ${buttonHovered ? 'translate-x-2' : ''}`} />
        </button>

        {/* Copy de Reducción de Fricción en Español LATAM */}
        <div className="flex items-center justify-center gap-4 text-slate-400 text-xs mt-4 font-medium">
          <span className="flex items-center gap-1"><Check className="w-3.5 h-3.5 text-teal-400" /> Sin tarjeta de crédito</span>
          <span className="text-slate-600">•</span>
          <span className="flex items-center gap-1"><Check className="w-3.5 h-3.5 text-teal-400" /> Cancela cuando quieras</span>
          <span className="text-slate-600">•</span>
          <span className="flex items-center gap-1"><Check className="w-3.5 h-3.5 text-teal-400" /> 14 días de garantía</span>
        </div>
      </div>

      {/* Trust Badges en Español LATAM con Micro-interacciones Hover */}
      <div className="flex flex-wrap justify-center gap-3 mt-6">
        <div className="flex items-center gap-2 bg-slate-800/80 px-4 py-2 rounded-full border border-slate-700 text-slate-300 text-xs font-semibold shadow-md hover:border-teal-400/60 hover:scale-105 transition-all cursor-default">
          <ShieldCheck className="w-4 h-4 text-teal-400" />
          <span>Privacidad y Seguridad Garantizada</span>
        </div>
        <div className="flex items-center gap-2 bg-slate-800/80 px-4 py-2 rounded-full border border-slate-700 text-slate-300 text-xs font-semibold shadow-md hover:border-amber-400/60 hover:scale-105 transition-all cursor-default">
          <div className="flex text-amber-400">
            {[...Array(5)].map((_, i) => (
              <Star key={i} className="w-3 h-3 fill-amber-400" />
            ))}
          </div>
          <span>Calificación 4.9/5 (Más de 15,000 Familias)</span>
        </div>
        <div className="flex items-center gap-2 bg-slate-800/80 px-4 py-2 rounded-full border border-slate-700 text-slate-300 text-xs font-semibold shadow-md hover:border-pink-400/60 hover:scale-105 transition-all cursor-default">
          <Heart className="w-4 h-4 text-pink-400" />
          <span>Recomendado por Psicopedagogos</span>
        </div>
      </div>
    </div>
  );
}

function CorporateHeroContent({ onTry }: { onTry: () => void }) {
  const [buttonHovered, setButtonHovered] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div className="flex flex-col items-center">
      {/* H1 Principal Transformador */}
      <h1 className="text-4xl sm:text-5xl md:text-6xl font-black text-white leading-[1.15] mb-6 max-w-screen-xl tracking-tight">
        Bienestar digital que impulsa <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-400 to-cyan-300">resultados reales</span>
      </h1>

      {/* Subtítulo con Métrica Sustentada en Español LATAM */}
      <div className="relative mb-8 max-w-2xl">
        <p className="text-lg md:text-xl text-slate-300 font-normal leading-relaxed">
          Empresas que adoptan ByeBut reportan <span className="font-bold text-blue-300 underline decoration-blue-500/50 underline-offset-4 cursor-pointer relative" onMouseEnter={() => setShowTooltip(true)} onMouseLeave={() => setShowTooltip(false)}>
            67% menos burnout*
          </span> y 3.2x más engagement. Sustentabilidad social medible que atrae y retiene talento.
        </p>

        {/* Tooltip de Neuromarketing */}
        {showTooltip && (
          <div className="absolute left-1/2 -translate-x-1/2 -top-14 bg-slate-900 text-slate-200 text-xs py-2 px-4 rounded-xl border border-blue-500/40 shadow-2xl z-30 w-72 text-center animate-fadeIn">
            * Medición trimestral de salud digital en 47 empresas B2B asociadas (Argentina, México, Chile) Q1 2026. N=2,890 colaboradores.
          </div>
        )}
      </div>

      {/* Primary CTA Container */}
      <div className="w-full max-w-md mb-4">
        <button
          onClick={onTry}
          onMouseEnter={() => setButtonHovered(true)}
          onMouseLeave={() => setButtonHovered(false)}
          className="w-full py-4 px-8 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-lg rounded-2xl shadow-xl shadow-blue-600/25 transition-all duration-300 flex items-center justify-center gap-3 relative overflow-hidden group transform hover:scale-[1.03] active:scale-95 cursor-pointer border border-blue-400/30"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
          <Bolt className={`w-5 h-5 fill-white transition-transform duration-300 ${buttonHovered ? 'scale-110' : ''}`} />
          <span>SOLICITAR DEMO CORPORATIVA</span>
          <ArrowRight className={`w-5 h-5 transition-transform duration-300 ${buttonHovered ? 'translate-x-2' : ''}`} />
        </button>

        {/* Copy de Reducción de Fricción */}
        <div className="flex items-center justify-center gap-4 text-slate-400 text-xs mt-4 font-medium">
          <span className="flex items-center gap-1"><Check className="w-3.5 h-3.5 text-blue-400" /> Puesta en marcha en 48h</span>
          <span className="text-slate-600">•</span>
          <span className="flex items-center gap-1"><Check className="w-3.5 h-3.5 text-blue-400" /> Retorno de Inversión Garantizado</span>
          <span className="text-slate-600">•</span>
          <span className="flex items-center gap-1"><Check className="w-3.5 h-3.5 text-blue-400" /> Asistencia dedicada</span>
        </div>
      </div>

      {/* Trust Badges en Español LATAM con Micro-interacciones Hover */}
      <div className="flex flex-wrap justify-center gap-3 mt-6">
        <div className="flex items-center gap-2 bg-slate-800/80 px-4 py-2 rounded-full border border-slate-700 text-slate-300 text-xs font-semibold shadow-md hover:border-blue-400/60 hover:scale-105 transition-all cursor-default">
          <ShieldCheck className="w-4 h-4 text-blue-400" />
          <span>Protección de Datos Internacional</span>
        </div>
        <div className="flex items-center gap-2 bg-slate-800/80 px-4 py-2 rounded-full border border-slate-700 text-slate-300 text-xs font-semibold shadow-md hover:border-emerald-400/60 hover:scale-105 transition-all cursor-default">
          <TreePine className="w-4 h-4 text-emerald-400" />
          <span>Huella de Carbono Neutra</span>
        </div>
        <div className="flex items-center gap-2 bg-slate-800/80 px-4 py-2 rounded-full border border-slate-700 text-slate-300 text-xs font-semibold shadow-md hover:border-purple-400/60 hover:scale-105 transition-all cursor-default">
          <Award className="w-4 h-4 text-purple-400" />
          <span>Sostenibilidad Social Certificada</span>
        </div>
      </div>
    </div>
  );
}
interface DualPricingSectionProps {
  activeSegment: 'family' | 'corporate';
  onSubscribeFamily: (plan: string) => void;
  onSubscribeCorporate: (plan: string) => void;
}

function DualPricingSection({ activeSegment, onSubscribeFamily, onSubscribeCorporate }: DualPricingSectionProps) {
  const [selectedFamilyPlan, setSelectedFamilyPlan] = useState<'starter' | 'premium'>('premium');
  const [selectedCorporatePlan, setSelectedCorporatePlan] = useState<'growth' | 'enterprise'>('growth');

  if (activeSegment === 'family') {
    return (
      <section id="pricing-section" className="py-20 px-6 bg-gradient-to-b from-slate-950 to-slate-900">
        <div className="max-w-screen-2xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-5xl font-black text-white mb-4 tracking-tight">Elige el plan ideal para tu hogar</h2>
            <p className="text-slate-400 text-lg">Comienza con 14 días de prueba gratis. Sin compromisos.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
            {/* Starter Plan */}
            <div className={`bg-slate-900/80 backdrop-blur-md rounded-3xl p-8 border transition-all duration-300 flex flex-col justify-between ${
              selectedFamilyPlan === 'starter' ? 'border-slate-600 shadow-xl' : 'border-slate-800 hover:border-slate-700'
            }`}>
              <div>
                <h3 className="text-2xl font-black text-white mb-2">Plan Gratuito</h3>
                <p className="text-slate-400 text-sm mb-6">Para dar los primeros pasos en equipo</p>
                <div className="mb-6">
                  <span className="text-5xl font-black text-white">$0</span>
                  <span className="text-slate-400 text-sm ml-2">/para siempre</span>
                </div>
                <ul className="space-y-3.5 mb-8">
                  {['Hasta 2 dispositivos', 'Tablero básico de logros', 'Pacto familiar interactivo', 'Reportes semanales por email'].map((item, idx) => (
                    <li key={idx} className="flex items-center gap-3 text-slate-300 text-sm">
                      <Check className="w-5 h-5 text-teal-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                onClick={() => { setSelectedFamilyPlan('starter'); onSubscribeFamily('starter'); }}
                className="w-full py-4 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl transition-all duration-300 border border-slate-700 cursor-pointer"
              >
                COMENZAR GRATIS
              </button>
            </div>

            {/* Premium Plan (VISUALMENTE MAS IMPONENTE Y DESTACADO) */}
            <div className={`bg-gradient-to-br from-slate-900 via-teal-950/60 to-slate-900 rounded-3xl p-8 border-2 border-teal-400 shadow-2xl shadow-teal-500/25 transition-all duration-300 relative overflow-hidden group scale-[1.03] flex flex-col justify-between z-10`}>
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-teal-500/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
              <div className="relative">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-2xl font-black text-white">Premium Familiar</h3>
                  <span className="bg-gradient-to-r from-teal-500 to-emerald-500 text-white text-xs font-black px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-md">
                    <Crown className="w-3.5 h-3.5" />
                    RECOMENDADO
                  </span>
                </div>
                <p className="text-teal-200 text-sm mb-6">Desbloquea la experiencia completa de bienestar</p>
                <div className="mb-6">
                  <span className="text-5xl font-black text-white">$4.99</span>
                  <span className="text-teal-200 text-sm ml-2">/mes (facturado anualmente)</span>
                </div>
                <ul className="space-y-3.5 mb-8">
                  {[
                    'Dispositivos ilimitados para toda la familia',
                    'Asistente de crianza empático con IA',
                    'Desafíos familiares premium sin límite',
                    'Reportes ejecutivos en PDF y Excel',
                    'Alertas preventivas de uso excesivo',
                    'Acceso a talleres mensuales con psicopedagogos'
                  ].map((item, idx) => (
                    <li key={idx} className="flex items-center gap-3 text-slate-100 text-sm font-medium">
                      <Check className="w-5 h-5 text-teal-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <button
                  onClick={() => { setSelectedFamilyPlan('premium'); onSubscribeFamily('premium'); }}
                  className="w-full py-4 bg-gradient-to-r from-teal-500 via-teal-600 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-black text-base rounded-2xl transition-all duration-300 shadow-xl shadow-teal-500/30 hover:scale-[1.02] cursor-pointer flex items-center justify-center gap-2 border border-teal-300/40"
                >
                  <Gift className="w-5 h-5" />
                  <span>LO QUIERO - PRUEBA 14 DÍAS GRATIS</span>
                </button>
                <p className="text-center text-teal-300/80 text-xs mt-3">Luego $4.99/mes. Cancela en cualquier momento.</p>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section id="pricing-section" className="py-20 px-6 bg-gradient-to-b from-slate-950 to-slate-900">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-3xl md:text-5xl font-black text-white mb-4 tracking-tight">Planes Corporativos Escalables</h2>
          <p className="text-slate-400 text-lg">Soluciones personalizadas para equipos de cualquier escala</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
          {/* Growth Plan */}
          <div className={`bg-slate-900/80 backdrop-blur-md rounded-3xl p-8 border transition-all duration-300 flex flex-col justify-between ${
            selectedCorporatePlan === 'growth' ? 'border-slate-600 shadow-xl' : 'border-slate-800 hover:border-slate-700'
          }`}>
            <div>
              <h3 className="text-2xl font-black text-white mb-2">Plan Profesional</h3>
              <p className="text-slate-400 text-sm mb-6">Ideal para equipos en expansión (10–100 colaboradores)</p>
              <div className="mb-6">
                <span className="text-5xl font-black text-white">$12</span>
                <span className="text-slate-400 text-sm ml-2">/colaborador/mes</span>
              </div>
              <ul className="space-y-3.5 mb-8">
                {[
                  'Panel de bienestar y sostenibilidad completo',
                  'Indicadores de salud digital del equipo',
                  'Compensación automática de impacto digital',
                  'Reportes ejecutivos automatizados',
                  'Atención prioritaria por correo y chat',
                  'Integración con sistemas de identidad corporativa'
                ].map((item, idx) => (
                  <li key={idx} className="flex items-center gap-3 text-slate-300 text-sm">
                    <Check className="w-5 h-5 text-blue-400 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              onClick={() => { setSelectedCorporatePlan('growth'); onSubscribeCorporate('growth'); }}
              className="w-full py-4 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-2xl transition-all duration-300 border border-slate-700 cursor-pointer hover:scale-[1.02] transition-transform"
            >
              SOLICITAR COTIZACIÓN
            </button>
          </div>

          {/* Plan Corporativo Avanzado (DESTACADO PREMIUM) */}
          <div className={`bg-gradient-to-br from-slate-900 via-blue-950/60 to-slate-900 rounded-3xl p-8 border-2 border-blue-500 shadow-2xl shadow-blue-600/25 transition-all duration-300 relative overflow-hidden group scale-[1.03] flex flex-col justify-between z-10`}>
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-blue-500/10 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
            <div className="relative">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-2xl font-black text-white">Plan Corporativo</h3>
                <span className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-black px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-md">
                  <Crown className="w-3.5 h-3.5" />
                  RECOMENDADO
                </span>
              </div>
              <p className="text-blue-200 text-sm mb-6">Para grandes organizaciones (más de 100 colaboradores)</p>
              <div className="mb-6">
                <span className="text-5xl font-black text-white">A tu medida</span>
                <span className="text-blue-200 text-sm ml-2">/según tus necesidades</span>
              </div>
              <ul className="space-y-3.5 mb-8">
                {[
                  'Todo lo del Plan Profesional incluido',
                  'Acceso completo a API e integraciones avanzadas',
                  'Disponibilidad garantizada del 99.9%',
                  'Gerente de cuenta y equipo de éxito dedicado',
                  'Capacitaciones trimestrales en tu organización',
                  'Implementación multi-país con opción de marca propia'
                ].map((item, idx) => (
                  <li key={idx} className="flex items-center gap-3 text-slate-100 text-sm font-medium">
                    <Check className="w-5 h-5 text-blue-400 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <button
                onClick={() => { setSelectedCorporatePlan('enterprise'); onSubscribeCorporate('enterprise'); }}
                className="w-full py-4 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-base rounded-2xl transition-all duration-300 shadow-xl shadow-blue-600/30 hover:scale-[1.02] cursor-pointer flex items-center justify-center gap-2 border border-blue-400/30"
              >
                <Bolt className="w-5 h-5" />
                <span>HABLAR CON NUESTRO EQUIPO</span>
              </button>
              <p className="text-center text-blue-200/80 text-xs mt-3">Puesta en marcha garantizada en 48 horas hábiles.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalConversionSection({ 
  activeSegment, 
  onTryFamily, 
  onTryCorporate 
}: { 
  activeSegment: 'family' | 'corporate'; 
  onTryFamily: () => void; 
  onTryCorporate: () => void;
}) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <section className="py-20 px-6 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent" />
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-teal-600/10 rounded-full blur-3xl" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl" />
      
      <div className="max-w-screen-2xl mx-auto text-center relative">
        <h2 className="text-3xl md:text-4xl font-black mb-6">
          {activeSegment === 'family' 
            ? 'Las conversaciones familiares que importan no esperan'
            : 'El liderazgo en bienestar digital empieza hoy'
          }
        </h2>
        
        <p className="text-slate-300 text-lg mb-8 max-w-2xl mx-auto">
          {activeSegment === 'family'
            ? 'Cada día sin ByeBut son peleas, tensión y oportunidades de conexión real perdidas para siempre. Más de 15,000 familias ya eligieron el camino del diálogo.'
            : 'Las empresas que priorizan el bienestar digital retienen 3x más talento y cumplen sus objetivos ESG. Tu competencia ya está actuando.'
          }
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
          {activeSegment === 'family' ? (
            <button
              onClick={onTryFamily}
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
              className="px-8 py-4 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-700 hover:to-teal-600 text-white font-black text-lg rounded-2xl shadow-xl shadow-teal-600/30 transition-all duration-300 flex items-center justify-center gap-2 relative overflow-hidden group hover:scale-105 hover:shadow-2xl cursor-pointer"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
              <Heart className={`w-5 h-5 transition-transform duration-300 ${isHovered ? 'scale-125' : 'scale-100'}`} />
              EMPEZAR AHORA - ES GRATIS
              <ArrowRight className={`w-5 h-5 transition-transform duration-300 ${isHovered ? 'translate-x-2' : 'translate-x-0'}`} />
            </button>
          ) : (
            <button
              onClick={onTryCorporate}
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
              className="px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-black text-lg rounded-2xl shadow-xl shadow-blue-600/30 transition-all duration-300 flex items-center justify-center gap-2 relative overflow-hidden group hover:scale-105 hover:shadow-2xl cursor-pointer"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-700" />
              <Bolt className={`w-5 h-5 transition-transform duration-300 ${isHovered ? 'scale-125' : 'scale-100'}`} />
              SOLICITAR DEMO EXCLUSIVA
              <ArrowRight className={`w-5 h-5 transition-transform duration-300 ${isHovered ? 'translate-x-2' : 'translate-x-0'}`} />
            </button>
          )}
        </div>

        <div className="flex items-center justify-center gap-6 text-slate-400 text-sm">
          <div className="flex items-center gap-2 hover:text-slate-300 transition-colors cursor-default">
            <ShieldCheck className="w-4 h-4" />
            <span>Garantía 14 días</span>
          </div>
          <div className="flex items-center gap-2 hover:text-slate-300 transition-colors cursor-default">
            <Lock className="w-4 h-4" />
            <span>100% Seguro</span>
          </div>
          <div className="flex items-center gap-2 hover:text-slate-300 transition-colors cursor-default">
            <Eye className="w-4 h-4" />
            <span>Sin compromiso</span>
          </div>
        </div>
      </div>
    </section>
  );
}
// ============================================================================
// BENTO GRID SHOWCASE (ESTÉTICA MODERN SAAS)
// ============================================================================

function BentoGridFeatures({
  activeSegment,
  onTryFamily,
  onTryCorporate
}: {
  activeSegment: 'family' | 'corporate';
  onTryFamily: () => void;
  onTryCorporate: () => void;
}) {
  return (
    <section className="py-20 px-6 relative z-10 bg-slate-950/60">
      <div className="max-w-screen-2xl mx-auto">
        <div className="text-center mb-14">
          <h2 className="text-3xl md:text-5xl font-black text-white mb-4 tracking-tight">
            {activeSegment === 'family' 
              ? 'Todo lo que necesitás para recuperar la armonía'
              : 'Plataforma completa de bienestar digital empresarial'
            }
          </h2>
          <p className="text-slate-400 text-lg max-w-2xl mx-auto">
            {activeSegment === 'family'
              ? 'Tecnología pensada para familias reales, no para espiar sino para acompañar.'
              : 'Ecosistema integrado que combina analítica, gamificación y cumplimiento normativo ESG.'
            }
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Large Span 2 */}
          <div 
            onClick={activeSegment === 'family' ? onTryFamily : onTryCorporate}
            className="md:col-span-2 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 rounded-3xl p-8 border border-slate-700/80 hover:border-teal-500/50 shadow-xl transition-all duration-300 cursor-pointer group relative overflow-hidden"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="p-2.5 bg-teal-500/10 border border-teal-500/30 rounded-xl text-teal-400">
                <Flame className="w-6 h-6" />
              </span>
              <span className="text-xs font-bold text-teal-400 uppercase tracking-widest">Gamificación de Alto Impacto</span>
            </div>
            <h3 className="text-2xl font-bold text-white mb-3">Pactos Colaborativos & Sistema de Rachas</h3>
            <p className="text-slate-300 text-sm max-w-lg mb-6 leading-relaxed">
              Transforma las reglas en misiones compartidas. Gana puntos de experiencia (XP), desbloquea recompensas reales y celebra los logros en conjunto.
            </p>
            {/* Interactive Preview Widget Graphic */}
            <div className="bg-slate-950/80 p-4 rounded-2xl border border-slate-800 flex items-center justify-between max-w-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-bold text-sm">
                  ⚡ 5
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Racha Familiar Activa</p>
                  <p className="text-[11px] text-slate-400">5 días sin pantallas durante la cena</p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/30">
                +250 XP
              </span>
            </div>
          </div>

          {/* Card 2: AI Buddy */}
          <div 
            onClick={activeSegment === 'family' ? onTryFamily : onTryCorporate}
            className="bg-slate-900/90 rounded-3xl p-8 border border-slate-700/80 hover:border-purple-500/50 shadow-xl transition-all duration-300 cursor-pointer group relative overflow-hidden"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="p-2.5 bg-purple-500/10 border border-purple-500/30 rounded-xl text-purple-400">
                <Sparkles className="w-6 h-6" />
              </span>
              <span className="text-xs font-bold text-purple-400 uppercase tracking-widest">Asistente IA</span>
            </div>
            <h3 className="text-xl font-bold text-white mb-3">Guía Empática en Tiempo Real</h3>
            <p className="text-slate-300 text-xs mb-4 leading-relaxed">
              Sugerencias inteligentes basadas en psicopedagogía para resolver momentos de tensión digital sin discusiones.
            </p>
            <div className="bg-purple-950/30 border border-purple-500/20 p-3.5 rounded-xl text-[11px] text-purple-200 flex items-start gap-2">
              <MessageSquare className="w-4 h-4 shrink-0 text-purple-400 mt-0.5" />
              <span>"Propón 15 min de juego de mesa antes de apagar el dispositivo."</span>
            </div>
          </div>

          {/* Card 3: Zero Espionaje Privacy */}
          <div 
            onClick={activeSegment === 'family' ? onTryFamily : onTryCorporate}
            className="bg-slate-900/90 rounded-3xl p-8 border border-slate-700/80 hover:border-emerald-500/50 shadow-xl transition-all duration-300 cursor-pointer group relative overflow-hidden"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400">
                <ShieldCheck className="w-6 h-6" />
              </span>
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Privacidad 100%</span>
            </div>
            <h3 className="text-xl font-bold text-white mb-3">Cero Espionaje Invasivo</h3>
            <p className="text-slate-300 text-xs leading-relaxed">
              Mide hábitos y tiempos, nunca mensajes ni contenidos privados. Construye confianza mutua fundada en transparencia.
            </p>
          </div>

          {/* Card 4: Span 2 Executive Telemetry */}
          <div 
            onClick={activeSegment === 'family' ? onTryFamily : onTryCorporate}
            className="md:col-span-2 bg-gradient-to-br from-slate-900 via-blue-950/40 to-slate-900 rounded-3xl p-8 border border-slate-700/80 hover:border-blue-500/50 shadow-xl transition-all duration-300 cursor-pointer group relative overflow-hidden"
          >
            <div className="flex items-center gap-3 mb-4">
              <span className="p-2.5 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
                <BarChart3 className="w-6 h-6" />
              </span>
              <span className="text-xs font-bold text-blue-400 uppercase tracking-widest">Panel Analítico</span>
            </div>
            <h3 className="text-2xl font-bold text-white mb-3">Telemetría de Progreso & Certificados</h3>
            <p className="text-slate-300 text-sm max-w-lg mb-6 leading-relaxed">
              Visualiza gráficos claros de evolución, balance de desconexión y reportes de huella ambiental neutra.
            </p>
            <div className="flex items-center gap-4">
              <span className="px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" /> Reportes PDF Exportables
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-emerald-400" /> Sostenibilidad Verde
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ============================================================================
