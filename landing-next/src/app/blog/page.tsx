'use client';

import { useState, useMemo } from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { BlogListContainer } from '@/components/sections/BlogListContainer';
import { BLOG_POSTS } from '@/data/blogPosts';
import { generateMetadata as seoGenerateMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import { type Segment as BaseSegment, ALL_SEGMENTS } from '@/lib/segments';

type Segment = BaseSegment | 'all';

// Note: generateMetadata is moved outside of component since this is now a client component
export async function generateMetadata(): Promise<Metadata> {
  return seoGenerateMetadata({
    title: 'Blog & Recursos sobre Bienestar Digital | ByeBut',
    description:
      'Artículos, guías y recursos prácticos sobre control de uso, bienestar digital en familias, empresas y escuelas.',
    keywords: [
      'blog bienestar digital',
      'control de uso',
      'crianza digital',
      'productividad empresarial',
      'educación digital',
      'byebut',
    ],
    canonical: '/blog',
  });
}

export const dynamic = 'force-static';

export default function BlogPage() {
  const [segment, setSegment] = useState<Segment>('all');

  // Filter posts by segment
  const filteredPosts = useMemo(() => {
    if (segment === 'all') {
      return BLOG_POSTS;
    }
    return BLOG_POSTS.filter((post) => {
      // Check if post has a segment meta field
      const postSegment = (post as any).segment || (post as any).meta?.segment;
      return postSegment === segment;
    });
  }, [segment]);

  const segmentInfo: Record<Segment, { label: string; description: string }> & {
    all: { label: string; description: string };
  } = {
    families: {
      label: '👨‍👩‍👧‍👦 Familias',
      description:
        'Artículos sobre control parental, bienestar digital infantil y crianza en la era digital',
    },
    enterprise: {
      label: '🏢 Empresas',
      description: 'Contenido sobre productividad corporativa, BYOD y bienestar de equipos',
    },
    schools: {
      label: '🎓 Escuelas',
      description: 'Recursos para educadores sobre gestión de tecnología en el aula',
    },
    government: {
      label: '🏛️ Gobierno',
      description: 'Recursos para cumplimiento, seguridad y bienestar digital público',
    },
    healthcare: {
      label: '🏥 Salud',
      description: 'Contenido para entornos de salud y bienestar digital responsable',
    },
    casino: {
      label: '🎰 Casino',
      description: 'Artículos sobre juego responsable, métricas y cumplimiento',
    },
    retail: {
      label: '🛍️ Retail',
      description: 'Contenido sobre productividad retail y experiencia de clientes',
    },
    office: {
      label: '💼 Oficina',
      description: 'Recursos para foco, productividad y salud digital en equipos',
    },
    'video-studio': {
      label: '🎬 Video Studio',
      description: 'Artículos para creatividad, productividad y gestión del flujo digital',
    },
    'tech-startups': {
      label: '🚀 Startups',
      description: 'Recursos para equipos ágiles y crecimiento con bienestar digital',
    },
    web3: {
      label: '⛓️ Web3',
      description: 'Contenidos sobre tokenomics, productividad y seguridad digital',
    },
    esg: {
      label: '🌱 ESG',
      description: 'Artículos sobre impacto ambiental, métricas y sostenibilidad operativa',
    },
    all: {
      label: '📚 Todos',
      description: 'Toda nuestra colección de artículos de bienestar digital',
    },
  };

  return (
    <main className="public-page min-h-screen text-slate-900 font-sans">
      <Header />

      {/* Main hero section */}
      <div className="public-section pt-32 pb-20">
        <div className="max-w-7xl mx-auto px-5">
          <div className="text-center max-w-3xl mx-auto mb-12 space-y-6">
            <h1 className="text-4xl md:text-6xl font-bold text-slate-900 leading-none tracking-tight">
              Blog de Bienestar Digital
            </h1>
            <p className="text-lg md:text-xl text-slate-600 leading-relaxed">
              {segmentInfo[segment].description}
            </p>
          </div>

          {/* Segment Filter */}
          <div className="flex justify-center gap-2 mb-12 flex-wrap">
            {(['all', ...ALL_SEGMENTS] as Segment[]).map((seg) => (
              <button
                key={seg}
                onClick={() => setSegment(seg)}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  segment === seg
                    ? 'bg-black text-white shadow-lg'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {segmentInfo[seg].label}
              </button>
            ))}
          </div>

          {/* Posts count info */}
          {filteredPosts.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-slate-600 text-lg">
                No hay artículos disponibles para este segmento aún.
              </p>
              <button
                onClick={() => setSegment('all')}
                className="mt-4 text-blue-600 hover:underline"
              >
                Ver todos los artículos →
              </button>
            </div>
          ) : (
            <>
              <p className="text-center text-slate-500 text-sm mb-8">
                {filteredPosts.length} {filteredPosts.length === 1 ? 'artículo' : 'artículos'}{' '}
                disponibles
              </p>

              {/* Render client component list container */}
              <BlogListContainer posts={filteredPosts} />
            </>
          )}
        </div>
      </div>

      <FooterPremium />
    </main>
  );
}
