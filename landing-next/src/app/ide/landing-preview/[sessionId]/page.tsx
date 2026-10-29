'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

interface LandingSpec {
  app_name: string;
  tagline: string;
  description: string;
  hero: {
    badge?: string;
    headline: string;
    subheadline: string;
    cta_primary: string;
    cta_secondary?: string;
    hero_image_url?: string;
  };
  features: Array<{
    icon: string;
    title: string;
    description: string;
  }>;
  testimonials?: Array<{
    quote: string;
    name?: string;
    author?: string;
    role: string;
    avatar_initials?: string;
  }>;
  cta?: {
    headline: string;
    subtext?: string;
    button_label: string;
    button_url: string;
  };
  cta_section?: {
    headline: string;
    subheadline: string;
    button_text: string;
  };
  palette?: {
    primary: string;
    accent: string;
    background: string;
  };
  color_palette?: {
    primary: string;
    accent: string;
    background: string;
  };
}

export default function LandingPreviewPage() {
  const params = useParams();
  const sessionId = params?.sessionId as string;
  const [spec, setSpec] = useState<LandingSpec | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) return;

    const fetchLandingSpec = async () => {
      try {
        setLoading(true);
        // Request landing spec from rust sidecar endpoint
        const res = await fetch(`http://localhost:8080/api/v1/agent/landing/preview/${sessionId}`);
        if (!res.ok) {
          throw new Error(`Error ${res.status}: No se pudo cargar el preview`);
        }
        const data = await res.json();
        setSpec(data.spec || data);
      } catch (err: any) {
        setError(err.message || 'Error cargando preview');
      } finally {
        setLoading(false);
      }
    };

    fetchLandingSpec();
  }, [sessionId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0F19] text-white flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 border-4 border-violet-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-slate-400 text-sm">Generando Landing Page Preview...</p>
      </div>
    );
  }

  if (error || !spec) {
    return (
      <div className="min-h-screen bg-[#0B0F19] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="text-4xl mb-4">⚠️</div>
        <h2 className="text-lg font-semibold text-slate-200 mb-2">No se encontró preview</h2>
        <p className="text-sm text-slate-400 max-w-md mb-6">
          {error || 'La sesión no contiene especificación de landing.'}
        </p>
        <div className="text-xs font-mono bg-white/5 p-3 rounded text-slate-400">
          Session ID: {sessionId}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0F19] text-slate-100 font-sans selection:bg-violet-500 selection:text-white">
      {/* Top Header Preview Bar */}
      <div className="sticky top-0 z-50 bg-black/60 backdrop-blur-md border-b border-white/10 px-4 py-2 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-semibold text-slate-200">Live Preview: {spec.app_name}</span>
          <span className="text-slate-500 font-mono text-[11px]">({sessionId.slice(0, 8)}...)</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 transition-colors"
          >
            Exportar
          </button>
          <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-400 border border-violet-500/30 font-medium">
            Fase 3: Auto-Landing
          </span>
        </div>
      </div>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-20 pb-24 px-6 max-w-5xl mx-auto text-center">
        {spec.hero.badge && (
          <div className="inline-block mb-4 px-3 py-1 rounded-full text-xs font-medium bg-violet-500/10 text-violet-400 border border-violet-500/20">
            {spec.hero.badge}
          </div>
        )}
        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white mb-6 leading-tight">
          {spec.hero.headline}
        </h1>
        <p className="text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto mb-10 leading-relaxed">
          {spec.hero.subheadline || spec.tagline}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <button className="px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium shadow-lg shadow-violet-600/25 transition-all">
            {spec.hero.cta_primary}
          </button>
          {spec.hero.cta_secondary && (
            <button className="px-6 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 font-medium transition-all">
              {spec.hero.cta_secondary}
            </button>
          )}
        </div>
      </section>

      {/* Features Grid */}
      {spec.features && spec.features.length > 0 && (
        <section className="py-16 px-6 max-w-5xl mx-auto border-t border-white/5">
          <div className="text-center mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
              Características Principales
            </h2>
            <p className="text-slate-400 text-sm sm:text-base">
              Construido para escalar y ofrecer la máxima eficiencia.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {spec.features.map((feat, idx) => (
              <div
                key={idx}
                className="p-6 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-violet-500/30 transition-all hover:-translate-y-1"
              >
                <div className="text-3xl mb-4 p-3 w-fit rounded-xl bg-white/5">{feat.icon}</div>
                <h3 className="text-lg font-semibold text-white mb-2">{feat.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{feat.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Testimonials */}
      {spec.testimonials && spec.testimonials.length > 0 && (
        <section className="py-16 px-6 max-w-5xl mx-auto border-t border-white/5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {spec.testimonials.map((test, idx) => (
              <div key={idx} className="p-6 rounded-2xl bg-white/[0.02] border border-white/5">
                <p className="text-slate-300 italic mb-4">"{test.quote}"</p>
                <div>
                  <div className="font-semibold text-white text-sm">{test.name || test.author}</div>
                  <div className="text-xs text-slate-500">{test.role}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bottom CTA */}
      {(spec.cta || spec.cta_section) && (
        <section className="py-20 px-6 max-w-4xl mx-auto text-center border-t border-white/5 my-12">
          <h2 className="text-3xl font-bold text-white mb-4">
            {spec.cta?.headline || spec.cta_section?.headline}
          </h2>
          <p className="text-slate-400 mb-8 max-w-xl mx-auto">
            {spec.cta?.subtext || spec.cta_section?.subheadline}
          </p>
          <button className="px-8 py-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium shadow-lg shadow-violet-600/25 transition-all">
            {spec.cta?.button_label || spec.cta_section?.button_text}
          </button>
        </section>
      )}

      {/* Footer */}
      <footer className="border-t border-white/5 py-8 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} {spec.app_name}. Generado automáticamente con ByeBut Unicorn
        Suite.
      </footer>
    </div>
  );
}
