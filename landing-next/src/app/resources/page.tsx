'use client';

import { useState } from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import Link from 'next/link';
import {
  BookOpen,
  FileText,
  Users,
  HelpCircle,
  Mail,
  Shield,
  Scale,
  ArrowRight,
  Lock,
  LineChart,
  GraduationCap,
  HeartPulse,
  Landmark,
  Building2,
  ShoppingBag,
  Briefcase,
  Video,
  Zap,
  Cpu,
  Leaf,
  type LucideIcon,
} from 'lucide-react';
import { SEGMENT_METADATA, ALL_SEGMENTS, type Segment } from '@/lib/segments';

const SEGMENT_ICONS: Record<Segment, LucideIcon> = {
  families: Users,
  enterprise: Building2,
  schools: GraduationCap,
  government: Landmark,
  healthcare: HeartPulse,
  casino: Shield,
  retail: ShoppingBag,
  office: Briefcase,
  'video-studio': Video,
  'tech-startups': Zap,
  web3: Cpu,
  esg: Leaf,
};

interface ResourceCard {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
  external?: boolean;
}

// Solo rutas verificadas — nada de enlaces a páginas que no existen.
const SEGMENT_RESOURCES: Record<
  Segment,
  { title: string; description: string; cards: ResourceCard[] }
> = {
  families: {
    title: 'Recursos para Familias',
    description: 'Guías prácticas y herramientas para el bienestar digital en casa',
    cards: [
      {
        href: '/resources/parenting-guide',
        icon: BookOpen,
        title: 'Guía de Crianza Digital',
        description: 'Estrategias concretas para acuerdos de pantalla saludables.',
      },
      {
        href: '/resources/reports',
        icon: LineChart,
        title: 'Reportes de Progreso',
        description: 'Cómo leer y usar los datos de bienestar de tu familia.',
      },
      {
        href: '/faq/families',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Respuestas sobre control parental y privacidad.',
      },
      {
        href: '/security',
        icon: Shield,
        title: 'Seguridad y Privacidad',
        description: 'Cómo protegemos los datos de tu familia.',
      },
    ],
  },
  enterprise: {
    title: 'Recursos para Empresas',
    description: 'Materiales para productividad y bienestar digital corporativo',
    cards: [
      {
        href: '/enterprise',
        icon: Building2,
        title: 'Solución Enterprise',
        description: 'Todo lo que incluye el plan para tu organización.',
      },
      {
        href: '/security',
        icon: Lock,
        title: 'Seguridad Empresarial',
        description: 'Cumplimiento, soberanía de datos y controles de acceso.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Hablar con Ventas',
        description: 'Demo personalizada y propuesta para tu empresa.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Dudas comunes sobre implementación corporativa.',
      },
    ],
  },
  schools: {
    title: 'Recursos para Escuelas',
    description: 'Herramientas para gestionar dispositivos y promover el aprendizaje',
    cards: [
      {
        href: '/schools',
        icon: GraduationCap,
        title: 'Solución para Escuelas',
        description: 'Gestión responsable de dispositivos en el aula.',
      },
      {
        href: '/coppa',
        icon: Shield,
        title: 'Privacidad de Menores',
        description: 'Protecciones COPPA y leyes de protección infantil.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Contactar a Educación',
        description: 'Puesta en marcha y acompañamiento para instituciones.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Respuestas sobre uso en entornos educativos.',
      },
    ],
  },
  government: {
    title: 'Recursos para Gobierno',
    description: 'Materiales para instituciones públicas con cumplimiento y soberanía',
    cards: [
      {
        href: '/government',
        icon: Landmark,
        title: 'Solución Gubernamental',
        description: 'Soberanía digital con protección institucional.',
      },
      {
        href: '/security',
        icon: Shield,
        title: 'Soberanía de Datos',
        description: 'Ubicación de infraestructura y control de acceso.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Propuestas Institucionales',
        description: 'Contacto directo para el sector público.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Cumplimiento y despliegue institucional.',
      },
    ],
  },
  healthcare: {
    title: 'Recursos para Salud',
    description: 'Guías para entornos clínicos con privacidad y bienestar digital',
    cards: [
      {
        href: '/healthcare',
        icon: HeartPulse,
        title: 'Solución Healthcare',
        description: 'Protección de datos médicos y bienestar del personal.',
      },
      {
        href: '/security',
        icon: Lock,
        title: 'Privacidad de Pacientes',
        description: 'Controles específicos para organizaciones de salud.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Hablar con un Especialista',
        description: 'Implementación en entornos clínicos.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Respuestas para equipos de salud.',
      },
    ],
  },
  casino: {
    title: 'Recursos para Juego Responsable',
    description: 'Materiales para prácticas de juego responsable y cumplimiento',
    cards: [
      {
        href: '/casino',
        icon: Shield,
        title: 'Solución para Casino',
        description: 'Juego responsable con métricas y herramientas claras.',
      },
      {
        href: '/security',
        icon: Lock,
        title: 'Cumplimiento Sectorial',
        description: 'Protocolos regulatorios y seguridad de datos.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Contactar al Sector',
        description: 'Implementación para operadores de gaming.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Dudas del sector y marco regulatorio.',
      },
    ],
  },
  retail: {
    title: 'Recursos para Comercio',
    description: 'Formación y materiales para productividad en equipos de retail',
    cards: [
      {
        href: '/retail',
        icon: ShoppingBag,
        title: 'Solución Retail',
        description: 'Productividad y bienestar para equipos comerciales.',
      },
      {
        href: '/blog',
        icon: BookOpen,
        title: 'Blog de Productividad',
        description: 'Artículos sobre eficiencia y experiencia de cliente.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Hablar con Ventas',
        description: 'Propuesta para cadenas y tiendas.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Respuestas para equipos de comercio.',
      },
    ],
  },
  office: {
    title: 'Recursos para Oficinas',
    description: 'Herramientas para equipos híbridos y productividad enfocada',
    cards: [
      {
        href: '/office',
        icon: Briefcase,
        title: 'Solución Office',
        description: 'Foco, energía y trabajo colaborativo.',
      },
      {
        href: '/blog',
        icon: BookOpen,
        title: 'Blog de Foco',
        description: 'Estrategias para reducir distracciones y burnout.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Hablar con Ventas',
        description: 'Implementación para espacios de trabajo.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Dudas comunes sobre equipos híbridos.',
      },
    ],
  },
  'video-studio': {
    title: 'Recursos para Creadores',
    description: 'Materiales para creatividad y flujo de trabajo digital',
    cards: [
      {
        href: '/blog',
        icon: BookOpen,
        title: 'Blog de Creatividad',
        description: 'Foco y productividad para equipos creativos.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Hablar con Nosotros',
        description: 'Opciones para estudios y productoras.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Respuestas generales de la plataforma.',
      },
    ],
  },
  'tech-startups': {
    title: 'Recursos para Startups',
    description: 'Materiales para equipos que escalan con foco y salud digital',
    cards: [
      {
        href: '/enterprise',
        icon: Zap,
        title: 'Solución para Equipos',
        description: 'Bienestar digital para equipos en crecimiento.',
      },
      {
        href: '/blog',
        icon: BookOpen,
        title: 'Blog de Crecimiento',
        description: 'Productividad y foco para startups.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Hablar con Ventas',
        description: 'Propuesta para equipos ágiles.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Dudas comunes sobre implementación.',
      },
    ],
  },
  web3: {
    title: 'Recursos para Web3',
    description: 'Materiales para comunidades y equipos en entornos descentralizados',
    cards: [
      {
        href: '/community',
        icon: Users,
        title: 'Comunidad',
        description: 'Foro y discusiones con otros usuarios.',
      },
      {
        href: '/security',
        icon: Lock,
        title: 'Seguridad Digital',
        description: 'Protección de identidad y datos en entornos web3.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Hablar con Nosotros',
        description: 'Casos de uso para comunidades y protocolos.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Respuestas generales de la plataforma.',
      },
    ],
  },
  esg: {
    title: 'Recursos para ESG',
    description: 'Materiales para impacto ambiental, medición y sostenibilidad',
    cards: [
      {
        href: '/energy-discovery',
        icon: Leaf,
        title: 'Descubrimiento de Energía',
        description: 'Datos y métricas de impacto energético.',
      },
      {
        href: '/enterprise',
        icon: LineChart,
        title: 'Solución Enterprise',
        description: 'Reportes ESG y sostenibilidad para empresas.',
      },
      {
        href: '/contact',
        icon: Mail,
        title: 'Hablar con Ventas',
        description: 'Medición de impacto para tu organización.',
      },
      {
        href: '/faq',
        icon: HelpCircle,
        title: 'Preguntas Frecuentes',
        description: 'Dudas sobre métricas y certificación.',
      },
    ],
  },
};

const GENERAL_RESOURCES: ResourceCard[] = [
  {
    href: '/faq',
    icon: HelpCircle,
    title: 'Centro de Ayuda',
    description: 'Respuestas a las preguntas más frecuentes.',
  },
  {
    href: '/blog',
    icon: BookOpen,
    title: 'Blog',
    description: 'Guías y artículos de bienestar digital.',
  },
  {
    href: '/community',
    icon: Users,
    title: 'Comunidad',
    description: 'Foro de usuarios y familias.',
  },
  {
    href: '/partners',
    icon: Scale,
    title: 'Partners',
    description: 'Alianzas y programa de partners.',
  },
  {
    href: '/security',
    icon: Shield,
    title: 'Seguridad',
    description: 'Cómo protegemos tus datos.',
  },
  {
    href: '/legal/terms-of-service',
    icon: FileText,
    title: 'Términos de Servicio',
    description: 'Condiciones de uso de la plataforma.',
  },
];

export default function ResourcesPage() {
  const [segment, setSegment] = useState<Segment>('families');
  const resources = SEGMENT_RESOURCES[segment];
  const SegmentIcon = SEGMENT_ICONS[segment];

  return (
    <div className="dark">
      <main className="min-h-screen bg-[#070A12] text-slate-100 font-sans relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[500px]">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[400px] bg-emerald-500/[0.07] rounded-full blur-[160px]" />
        </div>

        <Header />

        <div className="relative max-w-6xl mx-auto px-5 pt-32 sm:pt-36 pb-20">
          {/* Hero */}
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Centro de Recursos
            </span>
            <h1 className="text-4xl md:text-5xl font-black text-white tracking-tight mb-4">
              Todo lo que necesitás, en un solo lugar
            </h1>
            <p className="text-lg text-slate-400">
              Guías, respuestas y herramientas para sacarle el máximo provecho a ByeBut.
            </p>
          </div>

          {/* Segment selector */}
          <div className="flex justify-center gap-2 mb-14 flex-wrap">
            {ALL_SEGMENTS.map((seg) => {
              const Icon = SEGMENT_ICONS[seg];
              const active = segment === seg;
              return (
                <button
                  key={seg}
                  onClick={() => setSegment(seg)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all border ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/50'
                      : 'bg-white/[0.03] text-slate-400 border-white/10 hover:bg-white/[0.08] hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {SEGMENT_METADATA[seg].label}
                </button>
              );
            })}
          </div>

          {/* Segment resources */}
          <div className="mb-6 flex items-center gap-3">
            <SegmentIcon className="w-5 h-5 text-emerald-400" />
            <h2 className="text-xl font-bold text-white">{resources.title}</h2>
          </div>
          <p className="text-slate-400 mb-8 max-w-2xl">{resources.description}</p>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 mb-20">
            {resources.cards.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="group relative p-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-emerald-500/40 hover:bg-white/[0.05] transition-all hover:-translate-y-1"
              >
                <div className="w-11 h-11 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-4 group-hover:bg-emerald-500/20 transition-colors">
                  <card.icon className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="text-base font-bold text-white mb-1.5 group-hover:text-emerald-300 transition-colors">
                  {card.title}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed">{card.description}</p>
                <div className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-emerald-400 opacity-0 group-hover:opacity-100 group-hover:gap-2.5 transition-all">
                  <span>Ir</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            ))}
          </div>

          {/* General resources */}
          <div className="border-t border-white/10 pt-14">
            <h2 className="text-xl font-bold text-white mb-2">Recursos generales</h2>
            <p className="text-slate-400 mb-8">
              Información útil para cualquier experiencia con ByeBut.
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {GENERAL_RESOURCES.map((card) => (
                <Link
                  key={card.title}
                  href={card.href}
                  className="group flex items-center gap-4 p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-white/25 hover:bg-white/[0.05] transition-all"
                >
                  <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0 group-hover:border-emerald-500/40 transition-colors">
                    <card.icon className="w-4.5 h-4.5 text-slate-300 group-hover:text-emerald-400 transition-colors" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors">
                      {card.title}
                    </h3>
                    <p className="text-xs text-slate-500 truncate">{card.description}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        <FooterPremium />
      </main>
    </div>
  );
}
