'use client';

import { useState } from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import Link from 'next/link';
import { type Segment } from '@/lib/segments';

const SEGMENT_COMMUNITY: Record<
  Segment,
  {
    title: string;
    description: string;
    features: string[];
    alternativeActions: Array<{
      label: string;
      href: string;
    }>;
  }
> = {
  families: {
    title: 'Comunidad de Padres',
    description:
      'Compartí experiencias, aprendé de otros y encontrá apoyo en tu journey de bienestar digital',
    features: [
      'Compartir estrategias que funcionaron para reducir tiempo de pantalla',
      'Hacer preguntas y recibir consejos de otros padres',
      'Celebrar logros y motivarse mutuamente',
      'Acceder a contenido exclusivo y webinars con expertos',
    ],
    alternativeActions: [
      { label: 'Leer artículos de nuestro blog', href: '/blog' },
      { label: 'Explorar guías y recursos', href: '/resources' },
      { label: 'Contactarnos con preguntas', href: '/contact' },
    ],
  },
  enterprise: {
    title: 'Comunidad Empresarial',
    description: 'Conectá con otras organizaciones para optimizar bienestar digital corporativo',
    features: [
      'Compartir mejores prácticas de implementación BYOD',
      'Discutir estrategias de bienestar corporativo',
      'Acceder a case studies de otras empresas',
      'Participar en webinars y capacitaciones corporativas',
    ],
    alternativeActions: [
      { label: 'Ver recursos empresariales', href: '/resources' },
      { label: 'Explorar blog corporativo', href: '/blog' },
      { label: 'Contactar a nuestro equipo', href: '/contact' },
    ],
  },
  schools: {
    title: 'Comunidad Educativa',
    description:
      'Red de docentes y administradores compartiendo estrategias de gestión digital en aula',
    features: [
      'Compartir experiencias de gestión de aula con ByeBut',
      'Discutir mejores prácticas educativas y tecnológicas',
      'Acceder a recursos para docentes',
      'Participar en capacitaciones para educadores',
    ],
    alternativeActions: [
      { label: 'Ver recursos educativos', href: '/resources' },
      { label: 'Explorar blog educativo', href: '/blog' },
      { label: 'Solicitar capacitación institucional', href: '/contact' },
    ],
  },
};

export default function CommunityPage() {
  const [segment, setSegment] = useState<Segment>('families');
  const community = SEGMENT_COMMUNITY[segment];

  return (
    <main className="min-h-screen bg-[#F7F8F7]">
      <Header />

      <div className="max-w-4xl mx-auto px-5 py-20">
        <div className="mb-8">
          <Link href="/" className="text-[#1A5F1A] hover:underline text-sm">
            ← Volver al inicio
          </Link>
        </div>

        {/* Segment Selector */}
        <div className="flex gap-3 mb-12 flex-wrap">
          {(['families', 'enterprise', 'schools', 'government', 'healthcare', 'casino', 'retail', 'office', 'video-studio', 'tech-startups', 'web3', 'esg'] as Segment[]).map((seg) => (
            <button
              key={seg}
              onClick={() => setSegment(seg)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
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

        <h1 className="text-4xl font-bold text-[#0D1117] mb-6">{community.title}</h1>

        <p className="text-xl text-[#4B5563] mb-8">{community.description}</p>

        <div className="bg-white rounded-2xl p-8 border border-[#E2E8F0] mb-8">
          <h2 className="text-2xl font-bold text-[#0D1117] mb-4">🚧 Comunidad en Desarrollo</h2>
          <p className="text-[#6B7280] mb-6">
            Estamos construyendo una comunidad donde{' '}
            {segment === 'families'
              ? 'las familias'
              : segment === 'enterprise'
                ? 'las organizaciones'
                : 'los educadores'}{' '}
            puedan:
          </p>

          <ul className="space-y-3 text-[#4B5563] mb-6">
            {community.features.map((feature, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="text-[#10B981] mt-1">✓</span>
                <span>{feature}</span>
              </li>
            ))}
          </ul>

          <div className="bg-[#F3F4F6] rounded-lg p-6">
            <h3 className="text-lg font-semibold text-[#0D1117] mb-3">Mientras tanto</h3>
            <p className="text-[#6B7280] text-sm mb-4">Podés:</p>
            <div className="space-y-3">
              {community.alternativeActions.map((action, idx) => (
                <Link
                  key={idx}
                  href={action.href}
                  className="block text-[#1A5F1A] hover:underline text-sm"
                >
                  → {action.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-[#1A5F1A]/10 rounded-xl p-6 border border-[#1A5F1A]/20">
          <h3 className="text-lg font-semibold text-[#0D1117] mb-3">📧 Mantenete Informado</h3>
          <p className="text-[#4B5563] text-sm">
            Suscribite a nuestro newsletter para recibir actualizaciones sobre la comunidad, nuevas
            funcionalidades y contenido exclusivo.
          </p>
        </div>
      </div>

      <FooterPremium segment={segment} />
    </main>
  );
}
