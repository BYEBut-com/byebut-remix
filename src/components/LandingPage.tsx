import { useState, useEffect, useRef } from 'react';
import { Sparkles, Play, ArrowRight, Star, RefreshCw, EyeOff, Lock, Check, ShieldCheck, Menu, X, Globe, DollarSign, ChevronDown } from 'lucide-react';
import Logo, { Isotipo } from './brand/Logo';
import { Language, Currency, currencyRates } from '../data/i18n';

interface LandingPageProps {
  onTryApp: (customChallenge?: any) => void;
}

export default function LandingPage({ onTryApp }: LandingPageProps) {
  const [selectedPlan, setSelectedPlan] = useState<'free' | 'premium'>('premium');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentLang, setCurrentLang] = useState<Language>('es');
  const [currentCurrency, setCurrentCurrency] = useState<Currency>('ARS');
  const [langDropdownOpen, setLangDropdownOpen] = useState(false);
  const [currencyDropdownOpen, setCurrencyDropdownOpen] = useState(false);

  // Smooth scroll to section
  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
      setMobileMenuOpen(false);
    }
  };

  // Intersection Observer for scroll animations
  useEffect(() => {
    const observerOptions = {
      root: null,
      rootMargin: '0px',
      threshold: 0.1
    };

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('animate-fadeInUp');
          observer.unobserve(entry.target);
        }
      });
    }, observerOptions);

    // Observe all sections except header
    const sections = document.querySelectorAll('section[id]:not([id="landing-header"])');
    sections.forEach(section => {
      section.classList.add('opacity-0');
      observer.observe(section);
    });

    return () => observer.disconnect();
  }, []);

  return (
    <div className="bg-[#0a0a0a] min-h-screen font-sans text-white" id="landing-page-container">
      {/* HEADER / NAVIGATION */}
      <Header 
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        currentLang={currentLang}
        setCurrentLang={setCurrentLang}
        currentCurrency={currentCurrency}
        setCurrentCurrency={setCurrentCurrency}
        langDropdownOpen={langDropdownOpen}
        setLangDropdownOpen={setLangDropdownOpen}
        currencyDropdownOpen={currencyDropdownOpen}
        setCurrencyDropdownOpen={setCurrencyDropdownOpen}
        scrollToSection={scrollToSection}
        onTryApp={onTryApp}
      />

      {/* 1. HERO SECTION */}
      <HeroSection onTryApp={onTryApp} />

      {/* 2. PROBLEM SECTION */}
      <ProblemSection />

      {/* 3. SOLUTION SECTION */}
      <SolutionSection />

      {/* 4. SIMULATOR TEASER */}
      <SimulatorTeaser onTryApp={onTryApp} />

      {/* 5. TESTIMONIALS */}
      <TestimonialsSection />

      {/* 6. PRICING */}
      <PricingSection 
        selectedPlan={selectedPlan} 
        setSelectedPlan={setSelectedPlan}
        onTryApp={onTryApp}
        currentCurrency={currentCurrency}
      />

      {/* 7. FINAL CTA */}
      <FinalCtaSection onTryApp={onTryApp} />

      {/* 8. STATS SECTION */}
      <StatsSection />

      {/* 9. FAQ SECTION */}
      <FAQSection />

      {/* 10. SECURITY SECTION */}
      <SecuritySection />

      {/* 11. FOOTER */}
      <Footer />
    </div>
  );
}

/* ==========================================================================
   HEADER / NAVIGATION COMPONENT
   ========================================================================== */

interface HeaderProps {
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  currentLang: Language;
  setCurrentLang: (lang: Language) => void;
  currentCurrency: Currency;
  setCurrentCurrency: (currency: Currency) => void;
  langDropdownOpen: boolean;
  setLangDropdownOpen: (open: boolean) => void;
  currencyDropdownOpen: boolean;
  setCurrencyDropdownOpen: (open: boolean) => void;
  scrollToSection: (sectionId: string) => void;
  onTryApp: (customChallenge?: any) => void;
}

function Header({ 
  mobileMenuOpen, 
  setMobileMenuOpen, 
  currentLang, 
  setCurrentLang,
  currentCurrency,
  setCurrentCurrency,
  langDropdownOpen,
  setLangDropdownOpen,
  currencyDropdownOpen,
  setCurrencyDropdownOpen,
  scrollToSection,
  onTryApp
}: HeaderProps) {
  const navLinks = [
    { id: 'landing-hero', label: 'Inicio' },
    { id: 'landing-problem', label: 'Cómo funciona' },
    { id: 'landing-pricing', label: 'Precios' },
    { id: 'landing-testimonials', label: 'Testimonios' },
  ];

  const languages: { code: Language; label: string }[] = [
    { code: 'es', label: 'Español' },
    { code: 'en', label: 'English' },
    { code: 'pt', label: 'Português' },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[#0a0a0a]/95 backdrop-blur-md border-b border-neutral-800/50">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div className="flex items-center gap-2 cursor-pointer hover:scale-105 transition-transform" onClick={() => scrollToSection('landing-hero')}>
            <Isotipo size="sm" />
            <span className="font-bold text-xl text-white">ByeBut</span>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-8">
            {navLinks.map((link) => (
              <button
                key={link.id}
                onClick={() => scrollToSection(link.id)}
                className="text-neutral-300 hover:text-brand-teal-400 transition-colors text-sm font-medium relative group"
              >
                {link.label}
                <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-brand-teal-400 group-hover:w-full transition-all duration-300"></span>
              </button>
            ))}
          </nav>

          {/* Right side: Language, Currency, CTA */}
          <div className="flex items-center gap-4">
            {/* Language Selector */}
            <div className="relative">
              <button
                onClick={() => setLangDropdownOpen(!langDropdownOpen)}
                className="flex items-center gap-2 text-neutral-300 hover:text-white transition-colors text-sm"
              >
                <Globe className="w-4 h-4" />
                <span>{currentLang.toUpperCase()}</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {langDropdownOpen && (
                <div className="absolute right-0 mt-2 w-32 bg-neutral-800 border border-neutral-700 rounded-lg shadow-xl py-1">
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      onClick={() => { setCurrentLang(lang.code); setLangDropdownOpen(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-neutral-700 transition-colors ${
                        currentLang === lang.code ? 'text-brand-teal-400 font-medium' : 'text-neutral-300'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Currency Selector */}
            <div className="relative">
              <button
                onClick={() => setCurrencyDropdownOpen(!currencyDropdownOpen)}
                className="flex items-center gap-2 text-neutral-300 hover:text-white transition-colors text-sm"
              >
                <DollarSign className="w-4 h-4" />
                <span>{currentCurrency}</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {currencyDropdownOpen && (
                <div className="absolute right-0 mt-2 w-40 bg-neutral-800 border border-neutral-700 rounded-lg shadow-xl py-1">
                  {Object.entries(currencyRates).map(([code, info]) => (
                    <button
                      key={code}
                      onClick={() => { setCurrentCurrency(code as Currency); setCurrencyDropdownOpen(false); }}
                      className={`w-full text-left px-4 py-2 text-sm hover:bg-neutral-700 transition-colors ${
                        currentCurrency === code ? 'text-brand-teal-400 font-medium' : 'text-neutral-300'
                      }`}
                    >
                      {code} - {info.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* CTA Button */}
            <button
              onClick={() => onTryApp()}
              className="hidden md:block px-5 py-2 bg-gradient-to-r from-brand-teal-600 to-brand-teal-500 hover:from-brand-teal-700 hover:to-brand-teal-600 text-white font-semibold rounded-lg transition-all shadow-lg shadow-brand-teal-600/20 hover:shadow-brand-teal-600/30 hover:scale-105 cursor-pointer"
            >
              Comenzar gratis
            </button>

            {/* Mobile menu button */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-neutral-300 hover:text-white transition-colors"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#0a0a0a] border-t border-neutral-800/50 py-4">
          <nav className="flex flex-col gap-4 px-6">
            {navLinks.map((link) => (
              <button
                key={link.id}
                onClick={() => scrollToSection(link.id)}
                className="text-left text-neutral-300 hover:text-brand-teal-400 transition-colors text-sm font-medium py-2"
              >
                {link.label}
              </button>
            ))}
            <button
              onClick={() => onTryApp()}
              className="w-full mt-4 px-5 py-3 bg-gradient-to-r from-brand-teal-600 to-brand-teal-500 text-white font-semibold rounded-lg transition-all cursor-pointer"
            >
              Comenzar gratis
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}

/* ==========================================================================
   FOOTER COMPONENT
   ========================================================================== */

function Footer() {
  const footerLinks = {
    producto: [
      { label: 'Características', href: '#landing-solution' },
      { label: 'Precios', href: '#landing-pricing' },
      { label: 'Simulador', href: '#landing-simulator' },
      { label: 'Para empresas', href: '#enterprise' },
    ],
    soporte: [
      { label: 'Centro de ayuda', href: '#support' },
      { label: 'Contacto', href: '#contact' },
      { label: 'FAQ', href: '#faq' },
      { label: 'Estado del sistema', href: '#status' },
    ],
    legal: [
      { label: 'Términos de servicio', href: '/terms' },
      { label: 'Política de privacidad', href: '/privacy' },
      { label: 'Cookies', href: '/cookies' },
      { label: 'GDPR', href: '/gdpr' },
    ],
    empresa: [
      { label: 'Sobre nosotros', href: '#about' },
      { label: 'Blog', href: '#blog' },
      { label: 'Carreras', href: '#careers' },
      { label: 'Prensa', href: '#press' },
    ],
  };

  return (
    <footer className="bg-[#0a0a0a] border-t border-neutral-800/50 py-16">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-12">
          {/* Brand Column */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2 mb-4">
              <Isotipo size="sm" />
              <span className="font-bold text-xl text-white">ByeBut</span>
            </div>
            <p className="text-neutral-400 text-sm mb-6 max-w-sm">
              Transformamos el tiempo de pantalla en juego de equipo familiar. Bienestar digital para familias latinoamericanas.
            </p>
            <div className="flex gap-4">
              <a href="#" className="text-neutral-400 hover:text-brand-teal-400 transition-colors">
                <ShieldCheck className="w-5 h-5" />
              </a>
              <a href="#" className="text-neutral-400 hover:text-brand-teal-400 transition-colors">
                <ShieldCheck className="w-5 h-5" />
              </a>
              <a href="#" className="text-neutral-400 hover:text-brand-teal-400 transition-colors">
                <ShieldCheck className="w-5 h-5" />
              </a>
            </div>
          </div>

          {/* Link Columns */}
          {Object.entries(footerLinks).map(([category, links]) => (
            <div key={category}>
              <h3 className="font-semibold text-white mb-4 capitalize">{category}</h3>
              <ul className="space-y-3">
                {links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="text-neutral-400 hover:text-brand-teal-400 transition-colors text-sm"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom Bar */}
        <div className="mt-12 pt-8 border-t border-neutral-800/50 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-neutral-500 text-sm">
            © 2026 ByeBut. Todos los derechos reservados.
          </p>
          <div className="flex items-center gap-4 text-neutral-500 text-sm">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-brand-teal-400" />
              SSL Secured
            </span>
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-4 h-4 text-brand-teal-400" />
              GDPR Compliant
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ==========================================================================
   SUBCOMPONENTS - PREMIUM DARK LANDING
   ========================================================================== */

function HeroSection({ onTryApp }: { onTryApp: (customChallenge?: any) => void }) {
  return (
    <section className="relative overflow-hidden pt-32 pb-32 bg-[#0a0a0a]" id="landing-hero">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="text-center space-y-8">
          {/* Logo */}
          <div className="flex justify-center mb-4">
            <Logo variant="full" size="xl" className="hover:scale-105 transition-transform duration-300" />
          </div>

          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-brand-teal-600/10 text-brand-teal-400 text-xs font-bold rounded-full border border-brand-teal-600/20 uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-brand-teal-400" />
            <span>Para familias</span>
          </div>

          {/* Title */}
          <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white tracking-tight leading-tight max-w-4xl mx-auto">
            Transforma el tiempo de pantalla en <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-teal-600 to-brand-teal-400">juego de equipo familiar</span>
          </h1>

          {/* Subtitle */}
          <p className="text-neutral-400 text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
            ByeBut reemplaza las peleas por desafíos colaborativos. Reduce el estrés familiar en un 94% en la primera semana.
          </p>

          {/* CTA */}
          <div className="pt-4">
            <button
              onClick={() => onTryApp()}
              className="group px-8 py-4 bg-gradient-to-r from-brand-teal-600 to-brand-teal-500 hover:from-brand-teal-700 hover:to-brand-teal-600 text-white font-bold rounded-2xl shadow-xl shadow-brand-teal-600/20 hover:shadow-brand-teal-600/40 transition-all duration-300 flex items-center justify-center gap-2 mx-auto cursor-pointer hover:scale-105 active:scale-95 border border-brand-teal-500/20 hover:border-brand-teal-400/40"
            >
              <Play className="w-5 h-5 fill-white group-hover:animate-pulse" />
              Probar el simulador gratis
              <ArrowRight className="w-4 h-4 text-brand-orange-400 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProblemSection() {
  const problems = [
    { icon: RefreshCw, title: "Círculo de culpa", desc: "Ponés límites, se frustran, cedés. Nadie gana." },
    { icon: EyeOff, title: "Desatención reactiva", desc: "Exigís desconexión pero vos estás pegado al celular." },
    { icon: Lock, title: "Apps tipo cárcel", desc: "Herramientas frías que destruyen la confianza." },
  ];

  return (
    <section className="py-24 bg-[#111] border-y border-neutral-800" id="landing-problem">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            ¿El tiempo de pantalla se convirtió en el principal conflicto?
          </h2>
          <p className="text-neutral-400 text-lg">
            La crianza digital no tiene por qué ser una batalla constante.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {problems.map((problem, idx) => {
            const Icon = problem.icon;
            return (
              <div key={idx} className="bg-neutral-800/50 p-8 rounded-2xl border border-neutral-700 hover:border-brand-teal-600/50 transition-all space-y-4 group">
                <div className="w-12 h-12 rounded-xl bg-brand-teal-600/10 border border-brand-teal-600/20 flex items-center justify-center text-brand-teal-400 group-hover:scale-110 transition-transform">
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-white text-lg">{problem.title}</h3>
                <p className="text-neutral-400 text-sm">{problem.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SolutionSection() {
  const features = [
    { 
      icon: RefreshCw, 
      title: "Gamificación colaborativa", 
      desc: "Sistema de puntos y recompensas que motiva a toda la familia a participar activamente.",
      details: ["XP por hábitos saludables", "Misiones familiares", "Logros y desbloqueables"]
    },
    { 
      icon: EyeOff, 
      title: "Control transparente", 
      desc: "Todos ven lo mismo. Sin secretos, sin sorpresas. Confianza built-in.",
      details: ["Dashboard compartido", "Reglas visibles", "Notificaciones en tiempo real"]
    },
    { 
      icon: Lock, 
      title: "Límites inteligentes", 
      desc: "Bloqueos contextualmente relevantes que se adaptan a la edad y madurez.",
      details: ["Curfew automático", "Pausas programadas", "Excecciones manuales"]
    },
    { 
      icon: ShieldCheck, 
      title: "Privacidad primero", 
      desc: "Tus datos están encriptados y protegidos. Cumplimos con GDPR y COPPA.",
      details: ["Encriptación E2E", "Sin venta de datos", "Auditorías regulares"]
    },
    { 
      icon: Star, 
      title: "Reportes accionables", 
      desc: "No solo datos, sino insights que te ayudan a tomar mejores decisiones.",
      details: ["Tendencias semanales", "Recomendaciones IA", "Exportación PDF"]
    },
    { 
      icon: Sparkles, 
      title: "Asistente empático", 
      desc: "IA que entiende el contexto familiar y sugiere soluciones personalizadas.",
      details: ["Consejos situación", "Meditación guiada", "Soporte 24/7"]
    },
  ];

  return (
    <section className="py-24 bg-[#0a0a0a]" id="landing-solution">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            Características que transforman
          </h2>
          <p className="text-neutral-400 text-lg">
            Todo lo que necesitás para crear una relación digital saludable con tu familia.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <div key={idx} className="bg-neutral-800/50 p-6 rounded-2xl border border-neutral-700 hover:border-brand-teal-600/50 transition-all space-y-4 group">
                <div className="w-12 h-12 rounded-xl bg-brand-teal-600/10 border border-brand-teal-600/20 flex items-center justify-center text-brand-teal-400 group-hover:scale-110 transition-transform">
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-white text-lg">{feature.title}</h3>
                <p className="text-neutral-400 text-sm">{feature.desc}</p>
                <ul className="space-y-2">
                  {feature.details.map((detail, i) => (
                    <li key={i} className="flex items-center gap-2 text-neutral-300 text-xs">
                      <Check className="w-3 h-3 text-brand-teal-400" />
                      {detail}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SimulatorTeaser({ onTryApp }: { onTryApp: (customChallenge?: any) => void }) {
  return (
    <section className="py-24 bg-[#111] border-y border-neutral-800" id="landing-simulator">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
              Probá el simulador sin registrarte
            </h2>
            <p className="text-neutral-400 text-lg">
              Genera un desafío personalizado para tu familia en segundos. Sin compromiso, sin tarjeta de crédito.
            </p>
            <button
              onClick={() => onTryApp()}
              className="group px-6 py-3 bg-gradient-to-r from-brand-teal-600 to-brand-teal-500 hover:from-brand-teal-700 hover:to-brand-teal-600 text-white font-bold rounded-xl transition-all duration-300 flex items-center gap-2 cursor-pointer hover:scale-105 active:scale-95 shadow-lg shadow-brand-teal-600/20 hover:shadow-brand-teal-600/40 border border-brand-teal-500/20 hover:border-brand-teal-400/40"
            >
              Probar ahora sin registrarte
              <ArrowRight className="w-4 h-4 text-brand-orange-400 group-hover:translate-x-1 transition-transform" />
            </button>
          </div>

          <div className="bg-neutral-800/50 p-6 rounded-2xl border border-neutral-700">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-neutral-300">Edad del hijo/a</span>
                <span className="text-brand-teal-400 font-bold">10-13 años</span>
              </div>
              <div className="w-full bg-neutral-700 rounded-full h-2">
                <div className="bg-brand-teal-600 h-full w-1/2 rounded-full"></div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-neutral-300">Conflicto principal</span>
                <span className="text-brand-teal-400 font-bold">Hora de dormir</span>
              </div>
              <div className="bg-neutral-900/50 p-4 rounded-xl border border-brand-orange-500/20">
                <p className="text-sm text-white font-bold mb-2">Desafío sugerido:</p>
                <p className="text-neutral-400 text-sm">"Hangar de Dispositivos" - Todos los celulares a la estación de carga a las 9:30 PM.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TestimonialsSection() {
  const testimonials = [
    { 
      name: "María González", 
      location: "Buenos Aires", 
      role: "Madre de 2",
      avatar: "MG",
      text: "Antes era una batalla constante. Ahora jugamos a ver quién gana más puntos. La comunicación mejoró un 100%." 
    },
    { 
      name: "Carlos Méndez", 
      location: "Ciudad de México", 
      role: "Padre de 3",
      avatar: "CM",
      text: "Lo mejor es que no espía. Mi hija sabe exactamente qué mide y por qué. Ella misma me recuerda cuando yo rompo el acuerdo." 
    },
    { 
      name: "Ana Rodríguez", 
      location: "Santiago de Chile", 
      role: "Madre de 1",
      avatar: "AR",
      text: "Reducimos el tiempo de pantalla en 3 horas por día sin peleas. Los niños están más felices y nosotros más tranquilos." 
    },
  ];

  return (
    <section className="py-24 bg-[#0a0a0a]" id="landing-testimonials">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            Lo que dicen las familias
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {testimonials.map((testimonial, idx) => (
            <div key={idx} className="bg-neutral-800/50 p-6 rounded-2xl border border-neutral-700 space-y-4 hover:border-brand-teal-600/30 transition-all">
              <div className="flex gap-1">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-4 h-4 text-brand-orange-400 fill-brand-orange-400" />
                ))}
              </div>
              <p className="text-neutral-300 text-sm">"{testimonial.text}"</p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-brand-teal-600/20 border border-brand-teal-600/30 flex items-center justify-center text-brand-teal-400 font-bold text-sm">
                  {testimonial.avatar}
                </div>
                <div>
                  <p className="text-white font-bold text-sm">{testimonial.name}</p>
                  <p className="text-neutral-500 text-xs">{testimonial.role} • {testimonial.location}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

interface PricingSectionProps {
  selectedPlan: 'free' | 'premium';
  setSelectedPlan: (plan: 'free' | 'premium') => void;
  onTryApp: (customChallenge?: any) => void;
  currentCurrency: Currency;
}

function PricingSection({ selectedPlan, setSelectedPlan, onTryApp, currentCurrency }: PricingSectionProps) {
  // Price conversion based on currency
  const getPrice = (usdPrice: number) => {
    const rate = currencyRates[currentCurrency].rateToUSD;
    const convertedPrice = usdPrice * rate;
    return Math.round(convertedPrice);
  };

  const priceFree = 0;
  const pricePremium = getPrice(4.99); // $4.99 USD base price

  return (
    <section className="py-24 bg-[#111] border-y border-neutral-800" id="landing-pricing">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            Planes para tu familia
          </h2>
          <p className="text-neutral-400 text-lg">
            Comenzá gratis, actualizá cuando estén listos. Precios en {currentCurrency}.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {/* Free Plan */}
          <div className={`p-8 rounded-2xl border ${selectedPlan === 'free' ? 'border-brand-teal-600 bg-neutral-800/50' : 'border-neutral-700 bg-neutral-800/30'} transition-all`}>
            <h3 className="text-xl font-bold text-white mb-2">Plan Gratuito</h3>
            <p className="text-neutral-400 text-sm mb-6">Para dar los primeros pasos en equipo.</p>
            <div className="text-3xl font-black text-white mb-6">
              {currencyRates[currentCurrency].symbol}{priceFree.toLocaleString()}<span className="text-sm font-normal text-neutral-400">/siempre</span>
            </div>
            <ul className="space-y-3 mb-8">
              {['Hasta 2 dispositivos', 'Tablero básico de logros', 'Pacto familiar interactivo', 'Reportes semanales', 'Soporte por email'].map((feature, idx) => (
                <li key={idx} className="flex items-center gap-2 text-neutral-300 text-sm">
                  <Check className="w-4 h-4 text-brand-teal-400" />
                  {feature}
                </li>
              ))}
            </ul>
            <button
              onClick={() => setSelectedPlan('free')}
              className="group w-full py-3 bg-neutral-700 hover:bg-neutral-600 text-white font-bold rounded-xl transition-all duration-300 cursor-pointer hover:scale-105 active:scale-95 border border-neutral-600 hover:border-neutral-500"
            >
              Comenzar gratis
            </button>
          </div>

          {/* Premium Plan */}
          <div className={`p-8 rounded-2xl border ${selectedPlan === 'premium' ? 'border-brand-teal-600 bg-neutral-800/50' : 'border-neutral-700 bg-neutral-800/30'} transition-all relative`}>
            {selectedPlan === 'premium' && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 bg-brand-teal-600 text-white text-xs font-bold rounded-full">
                Recomendado
              </div>
            )}
            <h3 className="text-xl font-bold text-white mb-2">Premium Familiar</h3>
            <p className="text-neutral-400 text-sm mb-6">Desbloquea el poder completo de la gamificación.</p>
            <div className="text-3xl font-black text-white mb-6">
              {currencyRates[currentCurrency].symbol}{pricePremium.toLocaleString()}<span className="text-sm font-normal text-neutral-400">/mes</span>
            </div>
            <ul className="space-y-3 mb-8">
              {['Dispositivos ilimitados', 'Asistente de crianza empático (IA)', 'Desafíos premium ilimitados', 'Reportes PDF/Excel', 'Alertas preventivas inteligentes', 'Talleres con psicopedagogos', 'Soporte prioritario 24/7', 'Modo offline'].map((feature, idx) => (
                <li key={idx} className="flex items-center gap-2 text-neutral-300 text-sm">
                  <Check className="w-4 h-4 text-brand-teal-400" />
                  {feature}
                </li>
              ))}
            </ul>
            <button
              onClick={() => { setSelectedPlan('premium'); onTryApp(); }}
              className="group w-full py-3 bg-gradient-to-r from-brand-teal-600 to-brand-teal-500 hover:from-brand-teal-700 hover:to-brand-teal-600 text-white font-bold rounded-xl transition-all duration-300 cursor-pointer hover:scale-105 active:scale-95 shadow-lg shadow-brand-teal-600/20 hover:shadow-brand-teal-600/40 border border-brand-teal-500/20 hover:border-brand-teal-400/40"
            >
              Prueba 14 días gratis
            </button>
            <p className="text-center text-neutral-500 text-xs mt-3">
              Cancelá cuando quieras. Sin contratos forzosos.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalCtaSection({ onTryApp }: { onTryApp: (customChallenge?: any) => void }) {
  return (
    <section className="py-24 bg-[#0a0a0a]" id="landing-final-cta">
      <div className="max-w-4xl mx-auto px-6 lg:px-8 text-center space-y-8">
        <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
          Recuperá la conexión con tu familia hoy
        </h2>
        <p className="text-neutral-400 text-lg max-w-2xl mx-auto">
          Miles de familias latinoamericanas ya transformaron su relación con las pantallas. Es tu turno.
        </p>
        <button
          onClick={() => onTryApp()}
          className="px-8 py-4 bg-gradient-to-r from-brand-teal-600 to-brand-teal-500 hover:from-brand-teal-700 hover:to-brand-teal-600 text-white font-bold rounded-2xl shadow-xl shadow-brand-teal-600/20 hover:shadow-brand-teal-600/30 transition-all flex items-center justify-center gap-2 mx-auto cursor-pointer hover:scale-105"
        >
          <Play className="w-5 h-5 fill-white" />
          Probar el simulador gratis
          <ArrowRight className="w-4 h-4 text-brand-orange-400" />
        </button>
        <div className="flex items-center justify-center gap-2 text-neutral-500 text-sm">
          <ShieldCheck className="w-4 h-4 text-brand-teal-400" />
          <span>Garantía de satisfacción de 14 días. Sin preguntas.</span>
        </div>
      </div>
    </section>
  );
}

function StatsSection() {
  const stats = [
    { value: '5,000+', label: 'Familias activas' },
    { value: '94%', label: 'Reducción de conflictos' },
    { value: '2.5M+', label: 'Horas de pantalla gestionadas' },
    { value: '4.9/5', label: 'Satisfacción promedio' },
  ];

  return (
    <section className="py-24 bg-[#111] border-y border-neutral-800" id="landing-stats">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {stats.map((stat, idx) => (
            <div key={idx} className="text-center">
              <div className="text-3xl md:text-4xl font-black text-brand-teal-400 mb-2">{stat.value}</div>
              <div className="text-neutral-400 text-sm">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FAQSection() {
  const faqs = [
    {
      q: '¿ByeBut funciona en todos los dispositivos?',
      a: 'Sí, funciona en iOS, Android, Windows y Mac. También tenemos extensión para navegadores web.'
    },
    {
      q: '¿Necesito tarjeta de crédito para probar?',
      a: 'No, el plan gratuito es completamente gratis y no requiere tarjeta de crédito. Solo registrás y empezás.'
    },
    {
      q: '¿Es seguro para la privacidad de mis hijos?',
      a: 'Absolutamente. Cumplimos con GDPR y leyes de protección de datos infantiles. No vendemos datos y todo está encriptado.'
    },
    {
      q: '¿Puedo cancelar cuando quiera?',
      a: 'Sí, podés cancelar en cualquier momento sin penalidades. No hay contratos forzosos.'
    },
    {
      q: '¿Tienen soporte en español?',
      a: 'Sí, nuestro equipo de soporte es 100% latinoamericano y te atiende en español, portugués o inglés.'
    },
  ];

  return (
    <section className="py-24 bg-[#0a0a0a]" id="landing-faq">
      <div className="max-w-4xl mx-auto px-6 lg:px-8">
        <div className="text-center space-y-6 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            Preguntas frecuentes
          </h2>
          <p className="text-neutral-400 text-lg">
            Todo lo que necesitás saber antes de empezar.
          </p>
        </div>

        <div className="space-y-4">
          {faqs.map((faq, idx) => (
            <div key={idx} className="bg-neutral-800/50 p-6 rounded-2xl border border-neutral-700 hover:border-brand-teal-600/30 transition-all">
              <h3 className="font-bold text-white mb-2">{faq.q}</h3>
              <p className="text-neutral-400 text-sm">{faq.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SecuritySection() {
  const securityFeatures = [
    { icon: ShieldCheck, title: 'Encriptación E2E', desc: 'Tus datos están protegidos con encriptación de extremo a extremo' },
    { icon: ShieldCheck, title: 'GDPR Compliant', desc: 'Cumplimos con todas las regulaciones de protección de datos europeas' },
    { icon: ShieldCheck, title: 'COPPA Ready', desc: 'Diseñado específicamente para proteger la privacidad infantil' },
    { icon: ShieldCheck, title: 'SOC 2 Type II', desc: 'Auditorías de seguridad regulares por terceros independientes' },
  ];

  return (
    <section className="py-24 bg-[#111] border-y border-neutral-800" id="landing-security">
      <div className="max-w-7xl mx-auto px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto space-y-6 mb-16">
          <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight">
            Seguridad y privacidad primero
          </h2>
          <p className="text-neutral-400 text-lg">
            Tu familia merece el más alto nivel de protección. Nos tomamos la seguridad muy en serio.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {securityFeatures.map((feature, idx) => {
            const Icon = feature.icon;
            return (
              <div key={idx} className="text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-xl bg-brand-teal-600/10 border border-brand-teal-600/20 flex items-center justify-center text-brand-teal-400">
                  <Icon className="w-8 h-8" />
                </div>
                <h3 className="font-bold text-white">{feature.title}</h3>
                <p className="text-neutral-400 text-sm">{feature.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
