'use client';

import { useState, useMemo, useEffect } from 'react';
import { UnfoldingHeader } from '@/components/interactive/UnfoldingHeader';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { BlogListContainer } from '@/components/sections/BlogListContainer';
import { BlogSearch } from '@/components/blog/BlogSearch';
import { BLOG_POSTS } from '@/data/blogPosts';
import { type Segment as BaseSegment, ALL_SEGMENTS } from '@/lib/segments';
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
    label: 'Juego responsable',
    description: 'Prácticas de juego responsable, métricas y cumplimiento',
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
    description: 'Toda la colección de bienestar digital',
  },
};

export default function BlogPage() {
  const [segment, setSegment] = useState<Segment>('all');
  const [mounted, setMounted] = useState(false);

  const filteredPosts = useMemo(() => {
    if (segment === 'all') return BLOG_POSTS;
    return BLOG_POSTS.filter((post) => (post as { segment?: string }).segment === segment);
  }, [segment]);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    // `.dark` fuerza el tema oscuro en toda la página sin importar la
    // preferencia global — el blog forma parte de la experiencia premium.
    <div className="dark">
      <main className="public-page min-h-screen bg-[#070A12] text-slate-100 font-sans relative overflow-hidden">
        {/* Ambient glow — misma familia cromática que la home */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[500px]">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[400px] bg-emerald-500/[0.07] rounded-full blur-[160px]" />
          <div className="absolute top-40 left-[15%] w-[400px] h-[300px] bg-cyan-500/[0.04] rounded-full blur-[140px]" />
        </div>

        <UnfoldingHeader />

        {/* Hero editorial */}
        <section className="relative pt-32 sm:pt-40 pb-14 sm:pb-20">
          <div className="max-w-7xl mx-auto px-5 relative z-10">
            <div className="text-center max-w-3xl mx-auto space-y-6">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Bienestar Digital</span>
              </div>
              <h1 className="text-4xl md:text-6xl font-black text-white leading-[1.05] tracking-tight">
                Ideas para volver a lo esencial
              </h1>
              <p className="text-lg md:text-xl text-slate-400 leading-relaxed">
                {SEGMENT_INFO[segment].description}
              </p>
            </div>

            {/* Segment filter */}
            <div className="flex justify-center gap-2 mt-10 flex-wrap">
              {(['all', ...ALL_SEGMENTS] as Segment[]).map((seg) => (
                <button
                  key={seg}
                  onClick={() => setSegment(seg)}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-all border ${
                    segment === seg
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/50 shadow-[0_0_20px_rgba(16,185,129,0.15)]'
                      : 'bg-white/[0.03] text-slate-400 border-white/10 hover:bg-white/[0.08] hover:text-slate-200'
                  }`}
                >
                  {SEGMENT_INFO[seg].label}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="mt-8 max-w-2xl mx-auto">
              <BlogSearch posts={filteredPosts} />
            </div>
          </div>
        </section>

        {/* Posts */}
        <section className="relative pb-20 sm:pb-28">
          <div className="max-w-7xl mx-auto px-5">
            {filteredPosts.length === 0 ? (
              <div className="text-center py-16 rounded-3xl border border-white/10 bg-white/[0.02]">
                <BookOpen className="w-10 h-10 text-slate-600 mx-auto mb-4" />
                <p className="text-slate-400 text-lg">
                  Todavía no hay artículos para esta categoría.
                </p>
                <button
                  onClick={() => setSegment('all')}
                  className="mt-4 text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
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
                {mounted && <BlogListContainer posts={filteredPosts} />}
              </>
            )}
          </div>
        </section>

        {/* Quick links */}
        <section className="relative pb-24">
          <div className="max-w-7xl mx-auto px-5">
            <div className="grid md:grid-cols-3 gap-5">
              <Link
                href="/api/blog/rss"
                target="_blank"
                rel="noopener noreferrer"
                className="group p-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-emerald-500/40 hover:bg-white/[0.05] transition-all"
              >
                <Rss className="w-7 h-7 text-emerald-400 mb-4" />
                <h3 className="font-bold text-white text-lg mb-1.5">RSS Feed</h3>
                <p className="text-slate-400 text-sm">
                  Recibí los nuevos artículos en tu lector favorito.
                </p>
                <div className="mt-4 flex items-center gap-2 text-emerald-400 text-sm font-medium group-hover:gap-3 transition-all">
                  <span>Abrir feed</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>

              <Link
                href="/#pricing"
                className="group p-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-cyan-500/40 hover:bg-white/[0.05] transition-all"
              >
                <Sparkles className="w-7 h-7 text-cyan-400 mb-4" />
                <h3 className="font-bold text-white text-lg mb-1.5">Planes Premium</h3>
                <p className="text-slate-400 text-sm">
                  Desbloqueá funciones avanzadas con nuestros planes.
                </p>
                <div className="mt-4 flex items-center gap-2 text-cyan-400 text-sm font-medium group-hover:gap-3 transition-all">
                  <span>Ver planes</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>

              <Link
                href="/signup"
                className="group p-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-teal-500/40 hover:bg-white/[0.05] transition-all"
              >
                <BookOpen className="w-7 h-7 text-teal-400 mb-4" />
                <h3 className="font-bold text-white text-lg mb-1.5">Empezar gratis</h3>
                <p className="text-slate-400 text-sm">
                  Creá tu cuenta y empezá a ordenar tu tiempo digital hoy.
                </p>
                <div className="mt-4 flex items-center gap-2 text-teal-400 text-sm font-medium group-hover:gap-3 transition-all">
                  <span>Crear cuenta</span>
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
