'use client';

import { useState } from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import Link from 'next/link';
import { type Segment } from '@/lib/segments';

const SEGMENT_RESOURCES: Record<
  Segment,
  {
    title: string;
    description: string;
    cards: Array<{
      href: string;
      icon: string;
      title: string;
      description: string;
      color: string;
    }>;
    additionalResources: Array<{
      title: string;
      description: string;
      href: string;
    }>;
  }
> = {
  families: {
    title: 'Recursos para Familias',
    description:
      'Guías prácticas, herramientas y conocimientos para mejorar el bienestar digital de tu familia',
    cards: [
      {
        href: '/resources/parenting-guide',
        icon: '📱',
        title: 'Guía de Padres',
        description: 'Estrategias probadas para establecer acuerdos digitales saludables',
        color: '#1A5F1A',
      },
      {
        href: '/resources/reports',
        icon: '📊',
        title: 'Reportes de Progreso',
        description: 'Cómo interpretar y usar los datos de bienestar digital',
        color: '#10B981',
      },
      {
        href: '/community',
        icon: '👨‍👩‍👧‍👦',
        title: 'Comunidad de Padres',
        description: 'Conectá con otras familias que usan ByeBut',
        color: '#C9A227',
      },
      {
        href: '/faq/families',
        icon: '❓',
        title: 'FAQ Familias',
        description: 'Preguntas frecuentes sobre control parental y bienestar digital',
        color: '#238636',
      },
    ],
    additionalResources: [
      {
        title: 'Blog de Crianza Digital',
        description: 'Artículos de expertos sobre bienestar digital infantil',
        href: '/blog',
      },
      {
        title: 'Seguridad y Privacidad',
        description: 'Cómo protegemos los datos de tu familia',
        href: '/security',
      },
    ],
  },
  enterprise: {
    title: 'Recursos para Empresas',
    description:
      'Herramientas y guías para optimizar la productividad y bienestar digital corporativo',
    cards: [
      {
        href: '/resources/enterprise-implementation',
        icon: '🏢',
        title: 'Guía de Implementación',
        description: 'Cómo desplegar ByeBut en tu organización',
        color: '#0550AE',
      },
      {
        href: '/resources/byod-guide',
        icon: '📲',
        title: 'BYOD & Productividad',
        description: 'Mejores prácticas para dispositivos personales en empresa',
        color: '#1F6FEB',
      },
      {
        href: '/resources/corporate-reports',
        icon: '📈',
        title: 'Reportes Corporativos',
        description: 'Métricas de bienestar digital y productividad de equipos',
        color: '#388BFD',
      },
      {
        href: '/faq/enterprise',
        icon: '❓',
        title: 'FAQ Empresas',
        description: 'Preguntas frecuentes sobre implementación corporativa',
        color: '#54AEFF',
      },
    ],
    additionalResources: [
      {
        title: 'Centro de Soporte',
        description: 'Soporte técnico y onboarding para empresas',
        href: '/contact',
      },
      {
        title: 'Seguridad Empresarial',
        description: 'Cumplimiento normativo y políticas de seguridad',
        href: '/security',
      },
    ],
  },
  schools: {
    title: 'Recursos para Escuelas',
    description:
      'Materiales y herramientas para gestionar dispositivos y promover bienestar digital en el aula',
    cards: [
      {
        href: '/resources/teacher-guide',
        icon: '👨‍🏫',
        title: 'Manual para Docentes',
        description: 'Cómo usar ByeBut en el aula para gestionar distracciones',
        color: '#BF8700',
      },
      {
        href: '/resources/classroom-management',
        icon: '🎓',
        title: 'Gestión de Aula',
        description: 'Estrategias de límites por estudiante y monitoreo colectivo',
        color: '#D4A574',
      },
      {
        href: '/resources/school-reports',
        icon: '📋',
        title: 'Reportes Educativos',
        description: 'Seguimiento del bienestar digital y atención en clase',
        color: '#E8B44F',
      },
      {
        href: '/faq/schools',
        icon: '❓',
        title: 'FAQ Escuelas',
        description: 'Preguntas frecuentes sobre implementación educativa',
        color: '#F3D191',
      },
    ],
    additionalResources: [
      {
        title: 'Programa Educativo',
        description: 'Iniciativas y contenido para estudiantes sobre bienestar digital',
        href: '/contact',
      },
      {
        title: 'Privacidad de Estudiantes',
        description: 'Protecciones especiales COPPA y leyes de menores',
        href: '/coppa',
      },
    ],
  },
  government: {
    title: 'Recursos para Gobierno',
    description: 'Materiales para instituciones públicas con cumplimiento y soberanía digital.',
    cards: [
      {
        href: '/resources/government-overview',
        icon: '🏛️',
        title: 'Visión Institucional',
        description: 'Cómo implementar soberanía digital con protección institucional.',
        color: '#1E40AF',
      },
      {
        href: '/resources/compliance-guide',
        icon: '📘',
        title: 'Guía de Cumplimiento',
        description: 'Modelos regulatorios y control de acceso para funcionamiento seguro.',
        color: '#2563EB',
      },
      {
        href: '/resources/public-reports',
        icon: '📊',
        title: 'Reportes Públicos',
        description: 'Indicadores para seguimiento de políticas y bienestar institucional.',
        color: '#3B82F6',
      },
      {
        href: '/faq/government',
        icon: '❓',
        title: 'FAQ Gobierno',
        description: 'Preguntas frecuentes sobre cumplimiento y despliegue institucional.',
        color: '#60A5FA',
      },
    ],
    additionalResources: [
      {
        title: 'Documentación de Soberanía',
        description: 'Protección de datos y ubicación de infraestructura.',
        href: '/security',
      },
      {
        title: 'Cámara de Gobierno',
        description: 'Casos de uso y evolución del sector público.',
        href: '/blog',
      },
    ],
  },
  healthcare: {
    title: 'Recursos para Salud',
    description: 'Guías para entornos clínicos con privacidad, seguridad y bienestar digital.',
    cards: [
      {
        href: '/resources/healthcare-overview',
        icon: '🏥',
        title: 'Visión de Salud',
        description: 'Protección de datos médicos y bienestar del personal.',
        color: '#0F766E',
      },
      {
        href: '/resources/healthcare-privacy',
        icon: '🛡️',
        title: 'Privacidad y Seguridad',
        description: 'Controles específicos para organizaciones de salud.',
        color: '#14B8A6',
      },
      {
        href: '/resources/healthcare-reports',
        icon: '📈',
        title: 'Reportes de Bienestar',
        description: 'Indicadores del impacto operativo y del personal clínico.',
        color: '#2DD4BF',
      },
      {
        href: '/faq/healthcare',
        icon: '❓',
        title: 'FAQ Salud',
        description: 'Respuestas para equipos y unidades de salud.',
        color: '#5EEAD4',
      },
    ],
    additionalResources: [
      {
        title: 'Guía operacional de salud',
        description: 'Buenas prácticas para despliegue seguro.',
        href: '/contact',
      },
      {
        title: 'Privacidad de pacientes',
        description: 'Protección de datos sensibles y cumplimiento.',
        href: '/security',
      },
    ],
  },
  casino: {
    title: 'Recursos para Casino',
    description: 'Materiales para gaming responsable y métricas de cumplimiento.',
    cards: [
      {
        href: '/resources/casino-rules',
        icon: '🎰',
        title: 'Reglas y Cumplimiento',
        description: 'Reforzando juego responsable con herramientas claras.',
        color: '#EA580C',
      },
      {
        href: '/resources/casino-metrics',
        icon: '📊',
        title: 'Métricas',
        description: 'Monitoreo operativo y reportes de juego responsable.',
        color: '#F97316',
      },
      {
        href: '/resources/casino-operations',
        icon: '🧭',
        title: 'Operación',
        description: 'Buenas prácticas para entornos de casino.',
        color: '#FB923C',
      },
      {
        href: '/faq/casino',
        icon: '❓',
        title: 'FAQ Casino',
        description: 'Preguntas frecuentes del sector.',
        color: '#FDBA74',
      },
    ],
    additionalResources: [
      {
        title: 'Guía de juego responsable',
        description: 'Métricas y procedimientos de operación.',
        href: '/blog',
      },
      {
        title: 'Cumplimiento sectorial',
        description: 'Protocolos regulatorios y seguridad.',
        href: '/contact',
      },
    ],
  },
  retail: {
    title: 'Recursos para Retail',
    description: 'Formación y materiales para productividad en retail y experiencia de cliente.',
    cards: [
      {
        href: '/resources/retail-overview',
        icon: '🛍️',
        title: 'Visión Retail',
        description: 'Cómo mejorar rendimiento y bienestar de equipe.',
        color: '#DC2626',
      },
      {
        href: '/resources/retail-operations',
        icon: '📦',
        title: 'Operación',
        description: 'Optimización de tiempos y productividad de equipos.',
        color: '#EF4444',
      },
      {
        href: '/resources/retail-analytics',
        icon: '📈',
        title: 'Analítica',
        description: 'Indicadores para mejora continua y toma de decisiones.',
        color: '#F87171',
      },
      {
        href: '/faq/retail',
        icon: '❓',
        title: 'FAQ Retail',
        description: 'Respuestas útiles para equipos de retail.',
        color: '#FDA4AF',
      },
    ],
    additionalResources: [
      {
        title: 'Productividad retail',
        description: 'Alineación de tiempos y foco del equipo.',
        href: '/blog',
      },
      {
        title: 'Atención al cliente',
        description: 'Mejora de sensibilidad y experiencia.',
        href: '/contact',
      },
    ],
  },
  office: {
    title: 'Recursos para Office',
    description: 'Herramientas para equipos híbridos y productividad enfocada.',
    cards: [
      {
        href: '/resources/office-overview',
        icon: '💼',
        title: 'Visión Office',
        description: 'Mejorar foco, energía y trabajo colaborativo.',
        color: '#475569',
      },
      {
        href: '/resources/productivity-guide',
        icon: '⚡',
        title: 'Guía de Productividad',
        description: 'Cómo equilibrar tiempos, tareas y bienestar.',
        color: '#64748B',
      },
      {
        href: '/resources/focus-metrics',
        icon: '📊',
        title: 'Métricas de Foco',
        description: 'Ajustes para carga de trabajo y energía del equipo.',
        color: '#94A3B8',
      },
      {
        href: '/faq/office',
        icon: '❓',
        title: 'FAQ Office',
        description: 'Preguntas frecuentes para equipos de oficina.',
        color: '#CBD5E1',
      },
    ],
    additionalResources: [
      {
        title: 'Relajación y energía',
        description: 'Buenos hábitos para mantener foco.',
        href: '/blog',
      },
      {
        title: 'Colaboración híbrida',
        description: 'Cómo gestionar trabajo remotos y presenciales.',
        href: '/contact',
      },
    ],
  },
  'video-studio': {
    title: 'Recursos para Video Studio',
    description: 'Materiales para creatividad, flujo de trabajo y productividad creativa.',
    cards: [
      {
        href: '/resources/studio-overview',
        icon: '🎬',
        title: 'Visión Studio',
        description: 'Diseño de flujos de trabajo creativos y saludables.',
        color: '#7C3AED',
      },
      {
        href: '/resources/creative-workflow',
        icon: '🎨',
        title: 'Workflow Creativo',
        description: 'Reducir fricción y mantener energía para la creación.',
        color: '#8B5CF6',
      },
      {
        href: '/resources/studio-analytics',
        icon: '📈',
        title: 'Analytics',
        description: 'Indicadores para medir throughput y calidad.',
        color: '#A78BFA',
      },
      {
        href: '/faq/video-studio',
        icon: '❓',
        title: 'FAQ Studio',
        description: 'Preguntas frecuentes de creatividad y productividad.',
        color: '#C4B5FD',
      },
    ],
    additionalResources: [
      {
        title: 'Creatividad y foco',
        description: 'Ajustes para reducir distracciones.',
        href: '/blog',
      },
      {
        title: 'Productividad creativa',
        description: 'Cómo dosificar trabajo y descanso.',
        href: '/contact',
      },
    ],
  },
  'tech-startups': {
    title: 'Recursos para Startups',
    description: 'Materiales para equipos escalando con foco y salud digital.',
    cards: [
      {
        href: '/resources/startup-overview',
        icon: '🚀',
        title: 'Visión Startup',
        description: 'Cómo crecer sin sacrificar energía del equipo.',
        color: '#DB2777',
      },
      {
        href: '/resources/startup-growth',
        icon: '📈',
        title: 'Crecimiento',
        description: 'Acelerar con métricas y bienestar integrados.',
        color: '#EC4899',
      },
      {
        href: '/resources/startup-ops',
        icon: '🧠',
        title: 'Operación',
        description: 'Toma de decisiones con enfoque y claridad.',
        color: '#F472B6',
      },
      {
        href: '/faq/tech-startups',
        icon: '❓',
        title: 'FAQ Startups',
        description: 'Respuestas para equipos en crecimiento.',
        color: '#F9A8D4',
      },
    ],
    additionalResources: [
      { title: 'Startup focus', description: 'Cómo priorizar con menos desgaste.', href: '/blog' },
      {
        title: 'Crecimiento sano',
        description: 'Modelos operativos con foco sostenible.',
        href: '/contact',
      },
    ],
  },
  web3: {
    title: 'Recursos para Web3',
    description: 'Materiales para comunidades y equipos en entornos web3 con seguridad y foco.',
    cards: [
      {
        href: '/resources/web3-overview',
        icon: '⛓️',
        title: 'Visión Web3',
        description: 'Cómo gestionar productividad y seguridad distribuida.',
        color: '#D97706',
      },
      {
        href: '/resources/web3-security',
        icon: '🔒',
        title: 'Seguridad',
        description: 'Políticas de acceso, identidad y bienestar digital.',
        color: '#F59E0B',
      },
      {
        href: '/resources/web3-operations',
        icon: '⚙️',
        title: 'Operación',
        description: 'Modelos para gobernanza y ejecución clara.',
        color: '#FBBF24',
      },
      {
        href: '/faq/web3',
        icon: '❓',
        title: 'FAQ Web3',
        description: 'Respuestas para equipos de comunidades y protocolos.',
        color: '#FCD34D',
      },
    ],
    additionalResources: [
      {
        title: 'Seguridad y focus',
        description: 'Cómo integrar productividad y riesgo digital.',
        href: '/blog',
      },
      {
        title: 'Comunidad Web3',
        description: 'Buenas prácticas para comunidades y equipos.',
        href: '/contact',
      },
    ],
  },
  esg: {
    title: 'Recursos para ESG',
    description: 'Materiales para impacto ambiental, medición y sostenibilidad operativa.',
    cards: [
      {
        href: '/resources/esg-overview',
        icon: '🌱',
        title: 'Visión ESG',
        description: 'Cómo medir impacto ambiental con trazabilidad real.',
        color: '#16A34A',
      },
      {
        href: '/resources/esg-calculator',
        icon: '📉',
        title: 'Calculadora ESG',
        description: 'Monitoreo y medición de huella operativa y digital.',
        color: '#22C55E',
      },
      {
        href: '/resources/esg-reporting',
        icon: '📋',
        title: 'Reporting',
        description: 'Generación de métricas y certificación para stakeholders.',
        color: '#4ADE80',
      },
      {
        href: '/faq/esg',
        icon: '❓',
        title: 'FAQ ESG',
        description: 'Preguntas frecuentes de sostenibilidad y métricas.',
        color: '#86EFAC',
      },
    ],
    additionalResources: [
      {
        title: 'Reporte ESG',
        description: 'Trazabilidad real y medición de impacto.',
        href: '/blog',
      },
      {
        title: 'Sostenibilidad operativa',
        description: 'Indicadores para equipos y organizaciones.',
        href: '/contact',
      },
    ],
  },
};

export default function ResourcesPage() {
  const [segment, setSegment] = useState<Segment>('families');
  const resources = SEGMENT_RESOURCES[segment];
  const segmentColors: Record<Segment, string> = {
    families: '#1A5F1A',
    enterprise: '#0550AE',
    schools: '#BF8700',
    government: '#1E40AF',
    healthcare: '#BE123C',
    retail: '#047857',
    casino: '#7C2D12',
    office: '#4338CA',
    'video-studio': '#7C3AED',
    'tech-startups': '#D97706',
    web3: '#0D9488',
    esg: '#15803D',
  };

  return (
    <main className="min-h-screen bg-[#F7F8F7]">
      <Header />

      <div className="max-w-6xl mx-auto px-5 py-20">
        {/* Segment Selector */}
        <div className="flex justify-center gap-3 mb-16 flex-wrap">
          {(
            [
              'families',
              'enterprise',
              'schools',
              'government',
              'healthcare',
              'retail',
              'office',
              'video-studio',
              'tech-startups',
              'web3',
              'esg',
            ] as Segment[]
          ).map((seg) => (
            <button
              key={seg}
              onClick={() => setSegment(seg)}
              className={`px-4 py-2 rounded-full font-medium transition-all text-sm ${
                segment === seg
                  ? 'bg-black text-white shadow-lg'
                  : 'bg-white text-[#4B5563] border border-[#E2E8F0] hover:border-[#0D1117]'
              }`}
            >
              {seg === 'families' && '👨‍👩‍👧‍👦 Familias'}
              {seg === 'enterprise' && '🏢 Empresas'}
              {seg === 'schools' && '🎓 Escuelas'}
              {seg === 'government' && '🏛️ Gobierno'}
              {seg === 'healthcare' && '🏥 Salud'}
              {seg === 'retail' && '🛍️ Retail'}
              {seg === 'office' && '🏢 Oficina'}
              {seg === 'video-studio' && '🎬 Video Studio'}
              {seg === 'tech-startups' && '🚀 Startups'}
              {seg === 'web3' && '⛓️ Web3'}
              {seg === 'esg' && '🌱 ESG'}
            </button>
          ))}
        </div>

        <div className="text-center mb-16">
          <h1 className="text-4xl md:text-5xl font-bold text-[#0D1117] mb-4">{resources.title}</h1>
          <p className="text-xl text-[#4B5563] max-w-2xl mx-auto">{resources.description}</p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {resources.cards.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group bg-white rounded-2xl p-6 border border-[#E2E8F0] hover:border-[${card.color}]/30 hover:shadow-lg transition-all"
            >
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center mb-4 transition-colors"
                style={{ backgroundColor: `${card.color}10` }}
              >
                <span className="text-2xl">{card.icon}</span>
              </div>
              <h3
                className="text-lg font-semibold text-[#0D1117] mb-2 group-hover:transition-colors"
                style={{ color: segment === 'families' ? '#0D1117' : '#0D1117' }}
              >
                {card.title}
              </h3>
              <p className="text-[#6B7280] text-sm">{card.description}</p>
            </Link>
          ))}
        </div>

        <div className="bg-white rounded-2xl p-8 border border-[#E2E8F0]">
          <h2 className="text-2xl font-bold text-[#0D1117] mb-6">📚 Recursos Adicionales</h2>

          <div className="grid md:grid-cols-2 gap-6">
            {resources.additionalResources.map((resource) => (
              <div key={resource.title}>
                <h3 className="text-lg font-semibold text-[#0D1117] mb-3">{resource.title}</h3>
                <p className="text-[#6B7280] text-sm mb-4">{resource.description}</p>
                <Link
                  href={resource.href}
                  className="hover:underline text-sm font-medium"
                  style={{ color: segmentColors[segment] }}
                >
                  Explorar →
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>

      <FooterPremium
        segment={
          (segment === 'video-studio' ||
          segment === 'tech-startups' ||
          segment === 'web3' ||
          segment === 'esg'
            ? 'enterprise'
            : segment) as any
        }
      />
    </main>
  );
}
