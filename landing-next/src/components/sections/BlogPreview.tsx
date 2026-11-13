'use client';

/**
 * BlogPreview - Últimos artículos del blog en la home
 *
 * Usa los posts reales de data/blogPosts.ts. Sin métricas inventadas.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { ArrowRight, Clock, BookOpen } from 'lucide-react';
import { BLOG_POSTS } from '@/data/blogPosts';

const CATEGORY_COLORS: Record<string, string> = {
  'Bienestar Digital': 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20',
  Familia: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/20',
  'Inteligencia Artificial': 'text-indigo-300 bg-indigo-500/10 border-indigo-500/20',
  Seguridad: 'text-sky-300 bg-sky-500/10 border-sky-500/20',
  'Control Parental': 'text-teal-300 bg-teal-500/10 border-teal-500/20',
};

export function BlogPreview() {
  const sectionRef = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  const posts = BLOG_POSTS.slice(0, 3);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.1 }
    );
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      id="blog-preview"
      ref={sectionRef}
      className="relative py-24 sm:py-32 bg-[#070A12] text-white overflow-hidden"
    >
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-[10%] w-[500px] h-[350px] bg-emerald-500/[0.04] blur-[140px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-6 mb-14">
          <div className="max-w-2xl">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Del blog
            </span>
            <h2 className="text-3xl sm:text-5xl font-black text-white tracking-tight uppercase leading-[1.1]">
              Ideas para{' '}
              <span className="text-slate-500">convivir con la tecnología.</span>
            </h2>
          </div>
          <Link
            href="/blog"
            className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-400 hover:text-emerald-300 transition-colors shrink-0"
          >
            Ver todos los artículos
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {posts.map((post, idx) => (
            <motion.div
              key={post.slug}
              initial={{ opacity: 0, y: 24 }}
              animate={visible ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.5, delay: idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
            >
              <Link
                href={`/blog/${post.slug}`}
                className="group flex flex-col h-full rounded-3xl p-6 bg-[#0D1220]/70 border border-white/10 backdrop-blur-xl hover:border-emerald-500/30 transition-all duration-300 hover:-translate-y-1"
              >
                <div className="flex items-center gap-3 mb-4">
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border ${
                      CATEGORY_COLORS[post.category] || 'text-slate-300 bg-white/5 border-white/10'
                    }`}
                  >
                    {post.category}
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Clock className="w-3 h-3" />
                    {post.readTime}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mb-2 tracking-tight group-hover:text-emerald-300 transition-colors line-clamp-2">
                  {post.title}
                </h3>
                <p className="text-sm text-slate-400 leading-relaxed line-clamp-3 flex-1">
                  {post.excerpt}
                </p>
                <div className="mt-5 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">{post.date}</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 opacity-0 group-hover:opacity-100 transition-opacity">
                    Leer
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={visible ? { opacity: 1 } : {}}
          transition={{ duration: 0.5, delay: 0.5 }}
          className="mt-10 flex items-center justify-center gap-2 text-xs text-slate-500"
        >
          <BookOpen className="w-3.5 h-3.5" />
          También podés suscribirte al RSS del blog desde la página de artículos.
        </motion.div>
      </div>
    </section>
  );
}
