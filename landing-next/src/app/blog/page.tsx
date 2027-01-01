'use client';

import { useState, useMemo } from 'react';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { ScrollProgressBar } from '@/components/interactive/MotionPrimitives';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { BlogListContainer } from '@/components/sections/BlogListContainer';
import { BLOG_POSTS } from '@/data/blogPosts';
import { type Segment as BaseSegment } from '@/lib/segments';
import { Sparkles, BookOpen, ArrowRight, Rss } from 'lucide-react';
import Link from 'next/link';

type Segment = BaseSegment | 'all';

export const dynamic = 'force-static';

const SEGMENT_INFO: Record<Segment, { label: string; description: string }> = {
  families: {
    label: 'Familias',
    description:
      'Control parental, bienestar digital infantil y crianza en la era de las pantallas',
  },
  enterprise: {
    label: 'Empresas',
    description: 'Productividad corporativa, BYOD y bienestar de equipos',
  },
  schools: {
    label: 'Escuelas',
    description: 'Gestión de tecnología en el aula y educación digital responsable',
  },
  government: {
    label: 'Gobierno',
    description: 'Cumplimiento, seguridad y bienestar digital público',
  },
  healthcare: {
    label: 'Salud',
    description: 'Entornos de salud y bienestar digital responsable',
  },
  casino: {
    label: 'Eco Timing',
    description: 'Gestión energética de displays y sostenibilidad para salas de entretenimiento',
  },
  retail: {
    label: 'Comercio',
    description: 'Productividad retail y experiencia de cliente',
  },
  office: {
    label: 'Oficinas',
    description: 'Foco, productividad y salud digital en equipos',
  },
  'video-studio': {
    label: 'Video Studio',
    description: 'Creatividad, productividad y gestión del flujo digital',
  },
  'tech-startups': {
    label: 'Startups',
    description: 'Equipos ágiles y crecimiento con bienestar digital',
  },
  web3: {
    label: 'Web3',
    description: 'Tokenomics, productividad y seguridad digital',
  },
  esg: {
    label: 'ESG',
    description: 'Impacto ambiental, métricas y sostenibilidad operativa',
  },
  all: {
    label: 'Todos',
    description: 'Artículos sobre arquitectura, seguridad y soberanía de datos',
  },
};

// Solo se ofrecen segmentos que tienen al menos un artículo — los pills
// vacíos mostraban un empty state y parecían "rotos".
const AVAILABLE_SEGMENTS = Array.from(
  new Set(
    BLOG_POSTS.map((p) => (p as { segment?: BaseSegment }).segment).filter((s): s is BaseSegment =>
      Boolean(s)
    )
  )
);

export default function BlogPage() {
  const [segment, setSegment] = useState<Segment>('all');

  const filteredPosts = useMemo(() => {
    if (segment === 'all') return BLOG_POSTS;
    return BLOG_POSTS.filter((post) => (post as { segment?: string }).segment === segment);
  }, [segment]);

  return (
    // `.dark` fuerza el tema oscuro en toda la página sin importar la
    // preferencia global — el blog forma parte de la experiencia premium.
    <div className="dark">
      <main className="public-page min-h-screen bg-[#09090b] text-zinc-100 font-sans relative">
        <UnfoldingHeader />

        {/* Hero editorial */}
        <section className="relative pt-32 sm:pt-40 pb-12 sm:pb-16">
          <div className="max-w-5xl mx-auto px-5">
            <div className="max-w-2xl space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-widest text-[#E8451E]-400 bg-[#E8451E]-500/10 border border-[#E8451E]-500/30">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Blog</span>
              </div>
              <h1 className="text-4xl md:text-6xl font-display font-bold text-zinc-50 leading-[1.05] tracking-tight">
                Ideas para volver a lo esencial
              </h1>
              <p className="text-lg md:text-xl text-zinc-400 leading-relaxed">
                {SEGMENT_INFO[segment].description}
              </p>
            </div>

            {/* Segment filter */}
            <div className="flex gap-2 mt-10 flex-wrap">
              {(['all', ...AVAILABLE_SEGMENTS] as Segment[]).map((seg) => (
                <button
                  key={seg}
                  onClick={() => setSegment(seg)}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-colors border ${
                    segment === seg
                      ? 'bg-[#E8451E]-500 text-zinc-950 border-[#E8451E]-500 font-semibold'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-600'
                  }`}
                >
                  {SEGMENT_INFO[seg].label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Posts */}
        <section className="relative pb-20 sm:pb-28">
          <div className="max-w-6xl mx-auto px-5">
            {filteredPosts.length === 0 ? (
              <div className="text-center py-16 rounded-xl border border-zinc-800 bg-zinc-900/50">
                <BookOpen className="w-10 h-10 text-zinc-600 mx-auto mb-4" />
                <p className="text-zinc-400 text-lg">
                  Todavía no hay artículos para esta categoría.
                </p>
                <button
                  onClick={() => setSegment('all')}
                  className="mt-4 text-[#E8451E]-400 hover:text-[#E8451E]-300 font-medium transition-colors"
                >
                  Ver todos los artículos →
                </button>
              </div>
            ) : (
              <>
                <p className="text-zinc-600 text-sm mb-8">
                  {filteredPosts.length} {filteredPosts.length === 1 ? 'artículo' : 'artículos'}
                </p>
                <BlogListContainer posts={filteredPosts} />
              </>
            )}
          </div>
        </section>

        {/* Quick links */}
        <section className="relative pb-24">
          <div className="max-w-6xl mx-auto px-5">
            <div className="grid md:grid-cols-3 gap-4">
              <Link
                href="/api/blog/rss"
                target="_blank"
                rel="noopener noreferrer"
                className="group p-6 rounded-xl border border-zinc-800 bg-zinc-900/50 hover:border-zinc-600 transition-colors"
              >
                <Rss className="w-6 h-6 text-[#E8451E]-400 mb-4" />
                <h3 className="font-display font-semibold text-zinc-100 mb-1.5">RSS Feed</h3>
                <p className="text-zinc-500 text-sm">
                  Recibí los nuevos artículos en tu lector favorito.
                </p>
                <div className="mt-4 flex items-center gap-2 text-[#E8451E]-400 text-sm font-medium group-hover:gap-3 transition-all">
                  <span>Abrir feed</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>

              <Link
                href="/pricing"
                className="group p-6 rounded-xl border border-zinc-800 bg-zinc-900/50 hover:border-zinc-600 transition-colors"
              >
                <Sparkles className="w-6 h-6 text-[#E8451E]-400 mb-4" />
                <h3 className="font-display font-semibold text-zinc-100 mb-1.5">Planes Premium</h3>
                <p className="text-zinc-500 text-sm">
                  Desbloqueá funciones avanzadas con nuestros planes.
                </p>
                <div className="mt-4 flex items-center gap-2 text-[#E8451E]-400 text-sm font-medium group-hover:gap-3 transition-all">
                  <span>Ver planes</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>

              <Link
                href="/signup"
                className="group p-6 rounded-xl border border-zinc-800 bg-zinc-900/50 hover:border-zinc-600 transition-colors"
              >
                <BookOpen className="w-6 h-6 text-[#E8451E]-400 mb-4" />
                <h3 className="font-display font-semibold text-zinc-100 mb-1.5">Empezar gratis</h3>
                <p className="text-zinc-500 text-sm">
                  Creá tu cuenta y empezá a ordenar tu tiempo digital hoy.
                </p>
                <div className="mt-4 flex items-center gap-2 text-[#E8451E]-400 text-sm font-medium group-hover:gap-3 transition-all">
                  <span>Empezar gratis</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>
            </div>
          </div>
        </section>

        <FooterPremium />
      </main>
    </div>
  );
}
