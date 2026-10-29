'use client';

import { useState, useMemo, useEffect } from 'react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { BlogListContainer } from '@/components/sections/BlogListContainer';
import { BlogSearch } from '@/components/blog/BlogSearch';
import { BLOG_POSTS } from '@/data/blogPosts';
import { type Segment as BaseSegment, ALL_SEGMENTS } from '@/lib/segments';
import { Sparkles, BookOpen, ArrowRight } from 'lucide-react';
import Link from 'next/link';

type Segment = BaseSegment | 'all';

export const dynamic = 'force-static';

export default function BlogPage() {
  const [segment, setSegment] = useState<Segment>('all');
  const [mounted, setMounted] = useState(false);

  // Filter posts by segment
  const filteredPosts = useMemo(() => {
    if (segment === 'all') {
      return BLOG_POSTS;
    }
    return BLOG_POSTS.filter((post) => {
      // Check if post has a segment field
      const postSegment = (post as any).segment;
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

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <main className="public-page min-h-screen text-slate-900 dark:text-slate-100 font-sans">
      <Header />

      {/* Main hero section */}
      <div className="public-section pt-32 pb-20">
        <div className="max-w-7xl mx-auto px-5">
          <div className="text-center max-w-3xl mx-auto mb-12 space-y-6">
            <div className="inline-flex items-center gap-2 bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-4 py-2 rounded-full text-sm font-bold mb-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <Sparkles className="w-4 h-4" />
              <span>Reading Experience Perfecta</span>
            </div>
            <h1 className="text-4xl md:text-6xl font-bold text-slate-950 dark:text-white leading-none tracking-tight animate-in fade-in slide-in-from-bottom-4 duration-500 delay-100">
              Blog de Bienestar Digital
            </h1>
            <p className="text-lg md:text-xl text-slate-600 dark:text-slate-400 leading-relaxed animate-in fade-in slide-in-from-bottom-4 duration-500 delay-200">
              {segmentInfo[segment].description}
            </p>
          </div>

          {/* Segment Filter */}
          <div className="flex justify-center gap-2 mb-8 flex-wrap animate-in fade-in slide-in-from-bottom-4 duration-500 delay-300">
            {(['all', ...ALL_SEGMENTS] as Segment[]).map((seg) => (
              <button
                key={seg}
                onClick={() => setSegment(seg)}
                className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                  segment === seg
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950 shadow-lg scale-105'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {segmentInfo[seg].label}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <div className="mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-400">
            <BlogSearch posts={filteredPosts} />
          </div>

          {/* Posts count info */}
          {filteredPosts.length === 0 ? (
            <div className="text-center py-12 animate-in fade-in slide-in-from-bottom-4 duration-300">
              <p className="text-slate-600 dark:text-slate-400 text-lg">
                No hay artículos disponibles para este segmento aún.
              </p>
              <button
                onClick={() => setSegment('all')}
                className="mt-4 text-blue-600 dark:text-blue-400 hover:underline"
              >
                Ver todos los artículos →
              </button>
            </div>
          ) : (
            <>
              <p className="text-center text-slate-500 dark:text-slate-400 text-sm mb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 delay-400">
                {filteredPosts.length} {filteredPosts.length === 1 ? 'artículo' : 'artículos'}{' '}
                disponibles
              </p>

              {/* Render client component list container */}
              {mounted && <BlogListContainer posts={filteredPosts} />}
            </>
          )}
        </div>
      </div>

      {/* Quick Links Section */}
      <div className="bg-slate-50 dark:bg-slate-900/50 py-16">
        <div className="max-w-7xl mx-auto px-5">
          <div className="grid md:grid-cols-3 gap-8">
            <Link
              href="/api/blog/rss"
              target="_blank"
              rel="noopener noreferrer"
              className="group p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/30 dark:hover:border-blue-500/30 shadow-md hover:shadow-xl transition-all"
            >
              <BookOpen className="w-8 h-8 text-blue-600 dark:text-blue-400 mb-4" />
              <h3 className="font-bold text-slate-950 dark:text-white text-lg mb-2">
                RSS Feed
              </h3>
              <p className="text-slate-600 dark:text-slate-400 text-sm">
                Suscribite para recibir nuevos artículos en tu lector favorito.
              </p>
              <div className="mt-4 flex items-center gap-2 text-blue-600 dark:text-blue-400 text-sm font-medium group-hover:gap-3 transition-all">
                <span>Abrir Feed</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>

            <Link
              href="/#downloads"
              className="group p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/30 dark:hover:border-blue-500/30 shadow-md hover:shadow-xl transition-all"
            >
              <Sparkles className="w-8 h-8 text-violet-600 dark:text-violet-400 mb-4" />
              <h3 className="font-bold text-slate-950 dark:text-white text-lg mb-2">
                Descargar ByeBut
              </h3>
              <p className="text-slate-600 dark:text-slate-400 text-sm">
                Protegé a tu familia hoy mismo con nuestra app de control parental seguro.
              </p>
              <div className="mt-4 flex items-center gap-2 text-violet-600 dark:text-violet-400 text-sm font-medium group-hover:gap-3 transition-all">
                <span>Descargar Gratis</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>

            <Link
              href="/#pricing"
              className="group p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/30 dark:hover:border-blue-500/30 shadow-md hover:shadow-xl transition-all"
            >
              <ArrowRight className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mb-4" />
              <h3 className="font-bold text-slate-950 dark:text-white text-lg mb-2">
                Planes Premium
              </h3>
              <p className="text-slate-600 dark:text-slate-400 text-sm">
                Desbloqueá funciones avanzadas con nuestro plan familiar.
              </p>
              <div className="mt-4 flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-medium group-hover:gap-3 transition-all">
                <span>Ver Planes</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          </div>
        </div>
      </div>

      <FooterPremium />
    </main>
  );
}
