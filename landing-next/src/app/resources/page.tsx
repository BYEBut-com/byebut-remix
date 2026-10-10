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
};

export default function ResourcesPage() {
  const [segment, setSegment] = useState<Segment>('families');
  const resources = SEGMENT_RESOURCES[segment];
  const segmentColors: Record<Segment, string> = {
    families: '#1A5F1A',
    enterprise: '#0550AE',
    schools: '#BF8700',
  };

  return (
    <main className="min-h-screen bg-[#F7F8F7]">
      <Header />

      <div className="max-w-6xl mx-auto px-5 py-20">
        {/* Segment Selector */}
        <div className="flex justify-center gap-3 mb-16 flex-wrap">
          {(['families', 'enterprise', 'schools', 'government', 'healthcare', 'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg'] as Segment[]).map((seg) => (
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
              {seg === 'casino' && '🎰 Casino'}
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

      <FooterPremium segment={segment} />
    </main>
  );
}
