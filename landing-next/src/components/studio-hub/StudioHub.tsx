'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Boxes,
  Image as ImageIcon,
  Clapperboard,
  Box,
  Sparkles,
  ArrowRight,
  Layers,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppFlow } from './AppFlow';
import { MediaFlow } from './MediaFlow';
import { Model3DFlow } from './Model3DFlow';

type Modality = 'app' | 'image' | 'video' | 'model3d';

const MODALITIES: {
  id: Modality;
  title: string;
  tagline: string;
  description: string;
  engine: string;
  icon: typeof Boxes;
  iconActive: string;
  cardActive: string;
}[] = [
  {
    id: 'app',
    title: 'Aplicación full-stack',
    tagline: 'Prompt → app completa',
    description:
      'Describí la app en lenguaje natural. El motor genera Next.js + Express + Rust, la verifica con typecheck/lint/tests y te deja el ZIP o la publicás en la galería.',
    engine: 'GeneratorEngine + verification pipeline',
    icon: Boxes,
    iconActive: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
    cardActive: 'border-violet-500/40 bg-violet-500/[0.08] shadow-xl shadow-violet-950/30',
  },
  {
    id: 'image',
    title: 'Imagen',
    tagline: 'Prompt → PNG',
    description:
      'Generá imágenes con el motor soberano BSRE (procedural, sin APIs externas) o providers externos cuando estén configurados.',
    engine: 'rust-media-sidecar · SovereignRenderEngine',
    icon: ImageIcon,
    iconActive: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    cardActive: 'border-sky-500/40 bg-sky-500/[0.08] shadow-xl shadow-sky-950/30',
  },
  {
    id: 'video',
    title: 'Video',
    tagline: 'Prompt → MP4',
    description:
      'Generá videos cortos desde un prompt: el sidecar renderiza los frames y los ensambla en MP4 con ffmpeg. Se guarda en tu biblioteca.',
    engine: 'rust-sidecar · ffmpeg',
    icon: Clapperboard,
    iconActive: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    cardActive: 'border-emerald-500/40 bg-emerald-500/[0.08] shadow-xl shadow-emerald-950/30',
  },
  {
    id: 'model3d',
    title: 'Modelo 3D',
    tagline: 'Prompt → GLB / STL / STEP',
    description:
      'Modelado CAD declarativo con byebut-sculpt: engranajes, habitaciones, logos y piezas paramétricas. Export en GLB, STL, OBJ, STEP y DXF.',
    engine: 'byebut-sculpt · Pipe language',
    icon: Box,
    iconActive: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    cardActive: 'border-amber-500/40 bg-amber-500/[0.08] shadow-xl shadow-amber-950/30',
  },
];

export function StudioHub() {
  const [modality, setModality] = useState<Modality>('app');

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#0B0F19] text-slate-100">
      {/* Ambient background */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 h-96 w-[48rem] -translate-x-1/2 rounded-full bg-violet-600/15 blur-3xl" />
        <div className="absolute top-1/3 -left-40 h-80 w-80 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="absolute top-1/2 -right-40 h-80 w-80 rounded-full bg-sky-500/10 blur-3xl" />
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(148,163,184,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.6) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 pb-24 pt-16 sm:px-6 lg:px-8">
        {/* Hero */}
        <header className="mb-14 text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            ByeBut Studio · Creación unificada
          </div>
          <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-6xl">
            Describí.{' '}
            <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-emerald-400 bg-clip-text text-transparent">
              Se crea.
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-400 sm:text-lg">
            Cuatro motores bajo un mismo prompt: aplicaciones full-stack verificadas, imágenes,
            videos y modelos 3D. Todo corre en infraestructura propia — sin APIs externas
            obligatorias.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-violet-400" /> 4 motores
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Verificación integrada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-3.5 w-3.5 text-amber-400" /> CPU-only · sin GPU
            </span>
          </div>
        </header>

        {/* Selector de modalidad */}
        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODALITIES.map((m, i) => {
            const Icon = m.icon;
            const active = modality === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setModality(m.id)}
                style={{ animationDelay: `${i * 80}ms` }}
                className={cn(
                  'group relative overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 animate-in fade-in slide-in-from-bottom-4',
                  active
                    ? m.cardActive
                    : 'border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]'
                )}
              >
                <div
                  className={cn(
                    'mb-4 inline-flex rounded-xl border p-2.5 transition-colors',
                    active
                      ? m.iconActive
                      : 'border-white/10 bg-white/5 text-slate-400 group-hover:text-slate-200'
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {m.tagline}
                </p>
                <h2 className="mt-1 text-lg font-bold text-white">{m.title}</h2>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{m.description}</p>
                <p className="mt-3 font-mono text-[10px] text-slate-600">{m.engine}</p>
              </button>
            );
          })}
        </div>

        {/* Flujo activo */}
        <section className="animate-in fade-in duration-500">
          {modality === 'app' && <AppFlow />}
          {modality === 'image' && <MediaFlow kind="image" />}
          {modality === 'video' && <MediaFlow kind="video" />}
          {modality === 'model3d' && <Model3DFlow />}
        </section>

        {/* Vitrina */}
        <footer className="mt-16 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 border-t border-white/10 pt-8 text-sm text-slate-400">
          <Link
            href="/studio/3d"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
          >
            Editor 3D <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/studio/generator"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
          >
            Generador 3D por prompt <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/studio/gallery"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
          >
            Galería de apps <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/apps/gallery"
            className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
          >
            Galería pública <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </footer>
      </div>
    </main>
  );
}
