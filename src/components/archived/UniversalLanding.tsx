/**
 * UniversalLanding - Landing Principal Multi-Segmento
 * 
 * Plataforma de transformación de hábitos y sustentabilidad digital
 * Para familias, empresas, colegios, hospitales, corporaciones y gobiernos
 * 
 * Características:
 * - Neuromarketing aplicado para conversión
 * - Flujos específicos por segmento (B2B, B2G, B2C, educación, salud)
 * - Enfoque en sustentabilidad y huella de carbono
 * - Dashboard principal configurable
 * - Multi-idioma (ES/EN/PT)
 * - SEO avanzado
 * - UX optimizada para conversión
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowRight,
  ChevronDown,
  CheckCircle2,
  Shield,
  Leaf,
  Users,
  Building2,
  GraduationCap,
  HeartPulse,
  Building,
  Globe,
  Zap,
  Award,
  TrendingUp,
  Lock,
  Cpu,
  BarChart3,
  Calendar,
  Database,
  Server,
  HardDrive,
  Sparkles,
  Star,
  MessageCircle,
  Phone,
  Mail,
  Play,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Language, translations } from '../data/i18n';
import { useMetaTags } from '../hooks/useMetaTags';
import SchemaOrg from './SEO/SchemaOrg';
import AnimatedBackground from './ui/AnimatedBackground';

interface UniversalLandingProps {
  currentLang?: Language;
}

type SegmentType = 'family' | 'corporate' | 'education' | 'healthcare' | 'government';

export default function UniversalLanding({ currentLang = 'es' }: UniversalLandingProps) {
  const navigate = useNavigate();
  const [activeSegment, setActiveSegment] = useState<SegmentType>('family');
  const [isLoaded, setIsLoaded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // @ts-ignore - translations fallback
  const t = translations[currentLang]?.universal || {};

  useEffect(() => {
    setIsLoaded(true);
  }, []);

  useMetaTags({
    title: 'ByeBut: Transformación de Hábitos Digitales & Sustentabilidad | Plataforma Universal',
    description:
      'La plataforma líder en bienestar digital y reducción de huella de carbono. Para familias, empresas, colegios, hospitales y gobiernos. Transforma hábitos, reduce impacto, mejora vidas.',
    canonical: 'https://byebut.com/',
    image: 'https://byebut.com/og-universal-hero.jpg',
    ogType: 'website',
    keywords:
      'bienestar digital, sustentabilidad, huella de carbono, transformación de hábitos, empresas, colegios, hospitales, gobiernos, neuromarketing, bienestar corporativo',
    lang: currentLang,
  });

  const segments = [
    {
      id: 'family' as SegmentType,
      icon: Users,
      title: 'Familias',
      subtitle: 'Bienestar digital en el hogar',
      color: 'from-blue-500 to-cyan-500',
      bgColor: 'bg-blue-50',
      textColor: 'text-blue-600',
      description: 'Reduce peleas por pantallas, mejora conexión familiar y enseña hábitos digitales saludables.',
      benefits: ['94% menos conflictos', 'Conexión familiar real', 'Hábitos saludables', 'Control parental ético'],
    },
    {
      id: 'corporate' as SegmentType,
      icon: Building2,
      title: 'Empresas',
      subtitle: 'Bienestar corporativo & ESG',
      color: 'from-emerald-500 to-teal-500',
      bgColor: 'bg-emerald-50',
      textColor: 'text-emerald-600',
      description: 'Mejora productividad, reduce burnout digital y cumple objetivos de sustentabilidad corporativa.',
      benefits: ['Productividad +35%', 'Burnout -60%', 'ESG compliance', 'ROI medible'],
    },
    {
      id: 'education' as SegmentType,
      icon: GraduationCap,
      title: 'Colegios',
      subtitle: 'Educación digital responsable',
      color: 'from-purple-500 to-violet-500',
      bgColor: 'bg-purple-50',
      textColor: 'text-purple-600',
      description: 'Enseña uso responsable de tecnología, mejora concentración y reduce distracciones en clase.',
      benefits: ['Concentración +40%', 'Distracciones -70%', 'Currículo digital', 'Padres satisfechos'],
    },
    {
      id: 'healthcare' as SegmentType,
      icon: HeartPulse,
      title: 'Hospitales',
      subtitle: 'Salud digital preventiva',
      color: 'from-rose-500 to-pink-500',
      bgColor: 'bg-rose-50',
      textColor: 'text-rose-600',
      description: 'Prevención de adicción digital, monitoreo de salud mental y apoyo a pacientes.',
      benefits: ['Salud mental', 'Prevención temprana', 'Apporte terapéutico', 'Datos clínicos'],
    },
    {
      id: 'government' as SegmentType,
      icon: Building,
      title: 'Gobiernos',
      subtitle: 'Política pública digital',
      color: 'from-amber-500 to-orange-500',
      bgColor: 'bg-amber-50',
      textColor: 'text-amber-600',
      description: 'Políticas públicas de bienestar digital, reducción de emisiones y ciudadanía digital responsable.',
      benefits: ['Políticas públicas', 'Reducción CO₂', 'Ciudadanía digital', 'Transparencia'],
    },
  ];

  const handleSegmentSelect = (segment: SegmentType) => {
    setActiveSegment(segment);
  };

  const handleAuthRedirect = () => {
    navigate('/auth');
  };

  const handleDemoRequest = () => {
    navigate('/contact');
  };

  const activeSegmentData = segments.find(s => s.id === activeSegment);

  if (!isLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <div className="text-white text-2xl font-bold animate-pulse">Cargando...</div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="min-h-screen bg-slate-950 text-white">
      <AnimatedBackground />
      
      {/* Schema.org */}
      <SchemaOrg
        schema={{
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: 'ByeBut - Plataforma de Bienestar Digital',
          description: 'Transformación de hábitos digitales y sustentabilidad para familias, empresas, colegios, hospitales y gobiernos',
          url: 'https://byebut.com',
          applicationCategory: 'HealthApplication',
          operatingSystem: 'Web, iOS, Android, Windows, macOS',
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
          },
        }}
      />

      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-slate-950/80 backdrop-blur-xl border-b border-slate-800/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-400 flex items-center justify-center">
                <Leaf className="w-5 h-5 text-white" />
              </div>
              <span className="text-xl font-bold bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
                ByeBut
              </span>
            </div>
            
            <nav className="hidden md:flex items-center gap-8">
              <a href="#segments" className="text-sm text-slate-300 hover:text-white transition-colors">
                Segmentos
              </a>
              <a href="#sustainability" className="text-sm text-slate-300 hover:text-white transition-colors">
                Sustentabilidad
              </a>
              <a href="#dashboard" className="text-sm text-slate-300 hover:text-white transition-colors">
                Dashboard
              </a>
              <a href="#pricing" className="text-sm text-slate-300 hover:text-white transition-colors">
                Precios
              </a>
            </nav>

            <div className="flex items-center gap-3">
              <button
                onClick={handleAuthRedirect}
                className="px-4 py-2 text-sm font-semibold text-white hover:text-emerald-400 transition-colors"
              >
                Iniciar Sesión
              </button>
              <button
                onClick={handleAuthRedirect}
                className="px-4 py-2 text-sm font-semibold bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-lg hover:from-emerald-600 hover:to-cyan-600 transition-all shadow-lg shadow-emerald-500/25"
              >
                Empezar Gratis
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 px-4 overflow-hidden">
        {/* Background Effects */}
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-emerald-500/20 rounded-full blur-[128px]" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-cyan-500/20 rounded-full blur-[128px]" />
        
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="text-center max-w-4xl mx-auto mb-16">
            {/* Trust Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm font-semibold mb-8">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>🌱 Transformación de Hábitos + Sustentabilidad Digital</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-7xl font-black leading-tight mb-6">
              Transforma tus hábitos
              <br />
              <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                digitales,
              </span>
              <br />
              reduce tu impacto.
            </h1>

            <p className="text-xl sm:text-2xl text-slate-300 mb-8 max-w-3xl mx-auto">
              La plataforma universal que combina <strong className="text-emerald-400">neuromarketing</strong>,{' '}
              <strong className="text-cyan-400">gamificación</strong> y{' '}
              <strong className="text-teal-400">enforcement técnico</strong> para transformar hábitos
              digitales y medir tu impacto ambiental en tiempo real.
            </p>

            <div className="flex gap-4 justify-center flex-wrap mb-12">
              <button
                onClick={handleAuthRedirect}
                className="px-8 py-4 text-lg font-bold bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all shadow-xl shadow-emerald-500/30 flex items-center gap-2"
              >
                Empezar Gratis
                <ArrowRight className="w-5 h-5" />
              </button>
              <button
                onClick={handleDemoRequest}
                className="px-8 py-4 text-lg font-bold bg-slate-800/50 border border-slate-700 rounded-xl hover:bg-slate-800 transition-all flex items-center gap-2"
              >
                <Play className="w-5 h-5" />
                Ver Demo (90s)
              </button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 max-w-4xl mx-auto">
              {[
                { value: '100%', label: 'Privado', icon: Lock },
                { value: 'E2E', label: 'Cifrado', icon: Shield },
                { value: '🌱', label: 'Eco-Sostenible', icon: Leaf },
                { value: '24/7', label: 'Monitoreo', icon: Cpu },
              ].map((stat, idx) => (
                <div key={idx} className="text-center">
                  <div className="text-3xl sm:text-4xl font-black text-white mb-2">{stat.value}</div>
                  <div className="text-sm text-slate-400 uppercase tracking-wider">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Segment Selector */}
      <section id="segments" className="py-20 px-4 bg-slate-900/50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Soluciones para cada necesidad
            </h2>
            <p className="text-slate-400 text-lg max-w-2xl mx-auto">
              ByeBut se adapta a tu contexto con flujos específicos y dashboards configurables
            </p>
          </div>

          {/* Segment Tabs */}
          <div className="flex flex-wrap justify-center gap-3 mb-12">
            {segments.map((segment) => (
              <button
                key={segment.id}
                onClick={() => handleSegmentSelect(segment.id)}
                className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold transition-all ${
                  activeSegment === segment.id
                    ? `bg-gradient-to-r ${segment.color} text-white shadow-lg scale-105`
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <segment.icon className="w-5 h-5" />
                {segment.title}
              </button>
            ))}
          </div>

          {/* Active Segment Content */}
          {activeSegmentData && (
            <div className={`${activeSegmentData.bgColor} rounded-3xl p-8 md:p-12 text-slate-900`}>
              <div className="grid md:grid-cols-2 gap-8 items-center">
                <div>
                  <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full ${activeSegmentData.bgColor} ${activeSegmentData.textColor} text-sm font-semibold mb-4`}>
                    <activeSegmentData.icon className="w-4 h-4" />
                    {activeSegmentData.subtitle}
                  </div>
                  <h3 className="text-3xl font-bold mb-4">{activeSegmentData.title}</h3>
                  <p className="text-lg text-slate-600 mb-6">{activeSegmentData.description}</p>
                  
                  <div className="space-y-3 mb-8">
                    {activeSegmentData.benefits.map((benefit, idx) => (
                      <div key={idx} className="flex items-center gap-3">
                        <CheckCircle2 className={`w-5 h-5 ${activeSegmentData.textColor}`} />
                        <span className="font-medium">{benefit}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    onClick={handleAuthRedirect}
                    className={`px-6 py-3 font-bold bg-gradient-to-r ${activeSegmentData.color} text-white rounded-xl hover:opacity-90 transition-opacity flex items-center gap-2`}
                  >
                    Explorar para {activeSegmentData.title}
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>

                <div className="relative">
                  {/* Dashboard Preview Placeholder */}
                  <div className="bg-white rounded-2xl shadow-2xl p-6 border border-slate-200">
                    <div className="flex items-center gap-2 mb-4">
                      <div className="w-3 h-3 rounded-full bg-red-400" />
                      <div className="w-3 h-3 rounded-full bg-yellow-400" />
                      <div className="w-3 h-3 rounded-full bg-green-400" />
                    </div>
                    <div className="space-y-3">
                      <div className="h-4 bg-slate-100 rounded animate-pulse" />
                      <div className="h-4 bg-slate-100 rounded w-3/4 animate-pulse" />
                      <div className="h-32 bg-gradient-to-br from-slate-50 to-slate-100 rounded-lg mt-4" />
                      <div className="grid grid-cols-3 gap-2 mt-4">
                        {[1, 2, 3].map((i) => (
                          <div key={i} className="h-16 bg-slate-100 rounded animate-pulse" />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Sustainability Section */}
      <section id="sustainability" className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm font-semibold mb-6">
              <Leaf className="w-4 h-4" />
              Sustentabilidad Digital
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Tu impacto ambiental, en tiempo real
            </h2>
            <p className="text-slate-400 text-lg max-w-2xl mx-auto">
              Cada hora de pantalla consume energía. ByeBut mide tu huella digital y te ayuda a reducirla
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: '⚡',
                value: '2.5 kg',
                label: 'CO₂ ahorrado por mes',
                description: 'Equivalente a plantar 1 árbol',
                color: 'emerald',
              },
              {
                icon: '💡',
                value: '15 kWh',
                label: 'Energía ahorrada',
                description: 'Suficiente para iluminar 1 casa por semana',
                color: 'teal',
              },
              {
                icon: '🌱',
                value: '100+',
                label: 'Árboles virtuales',
                description: 'Comunidad plantando juntos',
                color: 'green',
              },
            ].map((metric, idx) => (
              <div
                key={idx}
                className="bg-slate-800/50 border border-slate-700 rounded-2xl p-8 hover:bg-slate-800 transition-colors"
              >
                <div className="text-5xl mb-4">{metric.icon}</div>
                <div className="text-3xl font-black text-white mb-2">{metric.value}</div>
                <div className="text-sm font-semibold text-slate-300 mb-3">{metric.label}</div>
                <div className="text-xs text-slate-400">{metric.description}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Universal Dashboard Section */}
      <section id="dashboard" className="py-20 px-4 bg-slate-900/50">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-sm font-semibold mb-6">
              <BarChart3 className="w-4 h-4" />
              Dashboard Universal
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              El padre de todos los dashboards
            </h2>
            <p className="text-slate-400 text-lg max-w-2xl mx-auto">
              Tan extraordinario como simple. Configurable para cada segmento, potente para cada necesidad
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-8">
              <h3 className="text-xl font-bold mb-6 flex items-center gap-3">
                <Sparkles className="w-6 h-6 text-cyan-400" />
                Características Principales
              </h3>
              <ul className="space-y-4">
                {[
                  'Configuración por segmento (B2B, B2G, B2C, Educación, Salud)',
                  'Métricas en tiempo real de uso digital',
                  'Huella de carbono calculada automáticamente',
                  'Gamificación adaptada a cada contexto',
                  'Reportes personalizados y exportables',
                  'Integración con sistemas existentes',
                  'API para desarrolladores',
                  'Multi-idioma y multi-timezone',
                ].map((feature, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
                    <span className="text-slate-300">{feature}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-slate-800/50 border border-slate-700 rounded-2xl p-8">
              <h3 className="text-xl font-bold mb-6 flex items-center gap-3">
                <TrendingUp className="w-6 h-6 text-emerald-400" />
                Métricas que Importan
              </h3>
              <div className="space-y-4">
                {[
                  { label: 'Tiempo de pantalla', value: '-45%', color: 'emerald' },
                  { label: 'Productividad', value: '+35%', color: 'cyan' },
                  { label: 'Bienestar', value: '+60%', color: 'teal' },
                  { label: 'Huella CO₂', value: '-40%', color: 'green' },
                ].map((metric, idx) => (
                  <div key={idx}>
                    <div className="flex justify-between mb-2">
                      <span className="text-slate-300">{metric.label}</span>
                      <span className={`font-bold text-${metric.color}-400`}>{metric.value}</span>
                    </div>
                    <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full bg-gradient-to-r from-${metric.color}-500 to-${metric.color}-400 rounded-full`}
                        style={{ width: `${Math.abs(parseInt(metric.value))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold mb-4">
              Precios adaptados a tu contexto
            </h2>
            <p className="text-slate-400 text-lg max-w-2xl mx-auto">
              Planes específicos para cada segmento con ROI medible
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {[
              {
                name: 'Starter',
                price: 'Gratis',
                description: 'Para familias que comienzan',
                features: [
                  'Hasta 3 dispositivos',
                  'Métricas básicas',
                  'Huella de carbono',
                  'Soporte comunidad',
                ],
                cta: 'Empezar Gratis',
                popular: false,
              },
              {
                name: 'Premium',
                price: '$4.16/mes',
                description: 'Para familias y pequeñas empresas',
                features: [
                  'Dispositivos ilimitados',
                  'Todas las métricas',
                  'Dashboard avanzado',
                  'Soporte prioritario',
                  'API access',
                ],
                cta: 'Comenzar Premium',
                popular: true,
              },
              {
                name: 'Enterprise',
                price: 'Custom',
                description: 'Para empresas, colegios y gobiernos',
                features: [
                  'Todo en Premium',
                  'SSO & SAML',
                  'SLA garantizado',
                  'Dedicated support',
                  'Custom integrations',
                  'White-label options',
                ],
                cta: 'Contactar Ventas',
                popular: false,
              },
            ].map((plan, idx) => (
              <div
                key={idx}
                className={`relative bg-slate-800/50 border rounded-2xl p-8 ${
                  plan.popular
                    ? 'border-emerald-500/50 shadow-xl shadow-emerald-500/20 scale-105'
                    : 'border-slate-700'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-full text-sm font-bold">
                    Popular
                  </div>
                )}
                <h3 className="text-2xl font-bold mb-2">{plan.name}</h3>
                <div className="text-3xl font-black mb-2">{plan.price}</div>
                <p className="text-slate-400 mb-6">{plan.description}</p>
                <ul className="space-y-3 mb-8">
                  {plan.features.map((feature, fIdx) => (
                    <li key={fIdx} className="flex items-center gap-2 text-slate-300">
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <button
                  onClick={plan.name === 'Enterprise' ? handleDemoRequest : handleAuthRedirect}
                  className={`w-full py-3 font-bold rounded-xl transition-all ${
                    plan.popular
                      ? 'bg-gradient-to-r from-emerald-500 to-cyan-500 text-white hover:opacity-90'
                      : 'bg-slate-700 text-white hover:bg-slate-600'
                  }`}
                >
                  {plan.cta}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Final */}
      <section className="py-20 px-4 bg-gradient-to-b from-slate-900 to-emerald-900/20">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-3xl sm:text-4xl font-bold mb-6">
            Comienza tu transformación digital hoy
          </h2>
          <p className="text-slate-400 text-lg mb-8 max-w-2xl mx-auto">
            Únete a miles de familias, empresas y organizaciones que ya están transformando sus hábitos
            digitales y reduciendo su impacto ambiental.
          </p>
          <div className="flex gap-4 justify-center flex-wrap">
            <button
              onClick={handleAuthRedirect}
              className="px-8 py-4 text-lg font-bold bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all shadow-xl shadow-emerald-500/30 flex items-center gap-2"
            >
              Empezar Gratis
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              onClick={handleDemoRequest}
              className="px-8 py-4 text-lg font-bold bg-slate-800/50 border border-slate-700 rounded-xl hover:bg-slate-800 transition-all flex items-center gap-2"
            >
              <MessageCircle className="w-5 h-5" />
              Hablar con Ventas
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-4 border-t border-slate-800">
        <div className="max-w-7xl mx-auto">
          <div className="grid md:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-400 flex items-center justify-center">
                  <Leaf className="w-5 h-5 text-white" />
                </div>
                <span className="text-xl font-bold">ByeBut</span>
              </div>
              <p className="text-slate-400 text-sm">
                Transformación de hábitos digitales y sustentabilidad para un futuro mejor.
              </p>
            </div>
            <div>
              <h4 className="font-bold mb-4">Producto</h4>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><a href="#segments" className="hover:text-white transition-colors">Segmentos</a></li>
                <li><a href="#dashboard" className="hover:text-white transition-colors">Dashboard</a></li>
                <li><a href="#pricing" className="hover:text-white transition-colors">Precios</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Integraciones</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-4">Recursos</h4>
              <ul className="space-y-2 text-sm text-slate-400">
                <li><a href="#" className="hover:text-white transition-colors">Documentación</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Blog</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Casos de éxito</a></li>
                <li><a href="#" className="hover:text-white transition-colors">Webinars</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-4">Contacto</h4>
              <ul className="space-y-2 text-sm text-slate-400">
                <li className="flex items-center gap-2">
                  <Mail className="w-4 h-4" />
                  <a href="mailto:hola@byebut.com" className="hover:text-white transition-colors">
                    hola@byebut.com
                  </a>
                </li>
                <li className="flex items-center gap-2">
                  <Phone className="w-4 h-4" />
                  <span>+1 (555) 123-4567</span>
                </li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-800 pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
            <p className="text-slate-400 text-sm">
              © 2026 ByeBut. Todos los derechos reservados.
            </p>
            <div className="flex gap-6 text-sm text-slate-400">
              <a href="#" className="hover:text-white transition-colors">Privacidad</a>
              <a href="#" className="hover:text-white transition-colors">Términos</a>
              <a href="#" className="hover:text-white transition-colors">Cookies</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
