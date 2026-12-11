'use client';

/**
 * BlogPreview - Preview de posts del blog ByeBut
 *
 * Muestra los últimos 3 posts del blog con preview de contenido y link a /blog.
 * Similar al blog de Devin con flujo de contenido actualizado.
 */

import Link from 'next/link';
import { ArrowRight, Calendar, Clock } from 'lucide-react';

// Estos posts deberían venir de una API o de un CMS real
// Por ahora, hardcodeamos para el ejemplo
const RECENT_POSTS = [
  {
    slug: 'bienestar-digital-familias-2026',
    title: 'Bienestar digital en familias: guías prácticas para 2026',
    excerpt:
      'Cómo establecer límites saludables sin conflictos. Estrategias probadas para hogares con niños y adolescentes.',
    date: '2026-12-05',
    readTime: '5 min',
    category: 'Familias',
  },
  {
    slug: 'local-first-argentina-latam',
    title: 'Local-first: el futuro de la soberanía de datos en LatAm',
    excerpt:
      'Por qué empresas de Uruguay, Argentina y la región están migrando a arquitecturas local-first. Casos de éxito.',
    date: '2026-11-28',
    readTime: '8 min',
    category: 'Tecnología',
  },
  {
    slug: 'cumplimiento-esg-empresas',
    title: 'ESG digital: cómo medir y reportar tu huella de carbono tecnológica',
    excerpt:
      'Guía paso a paso para calcular el impacto ambiental de tu infraestructura digital y generar reportes certificables.',
    date: '2026-11-20',
    readTime: '10 min',
    category: 'ESG',
  },
] as const;

export function BlogPreview() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      {/* Subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-12">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-3">
              <Calendar className="w-3 h-3 text-emerald-400" />
              <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">Blog</p>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50">
              Contenido fresco cada semana
            </h2>
          </div>
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-sm font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 group-hover:translate-x-1 transition-transform"
          >
            <span>Ver todos los posts</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* Posts grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {RECENT_POSTS.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="group relative rounded-xl border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm p-6 hover:border-emerald-500/60 hover:bg-zinc-900/50 transition-all duration-300 hover:-translate-y-1"
            >
              {/* Category badge */}
              <div className="mb-3">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold text-zinc-950 bg-zinc-600 group-hover:bg-emerald-500/20 group-hover:text-emerald-400 transition-colors">
                  {post.category}
                </span>
              </div>

              {/* Title */}
              <h3 className="font-display text-base font-bold text-zinc-50 mb-2 group-hover:text-emerald-300 transition-colors line-clamp-2">
                {post.title}
              </h3>

              {/* Excerpt */}
              <p className="text-xs text-zinc-400 leading-relaxed mb-4 line-clamp-3">
                {post.excerpt}
              </p>

              {/* Meta */}
              <div className="flex items-center gap-4 text-xs text-zinc-500">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {new Date(post.date).toLocaleDateString('es-UY', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{post.readTime}</span>
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-12 text-center">
          <p className="text-sm text-zinc-400 mb-4">
            ¿Querés recibir contenido en tu email?{' '}
            <a
              href="#newsletter"
              className="text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              Suscribite a nuestro newsletter
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
