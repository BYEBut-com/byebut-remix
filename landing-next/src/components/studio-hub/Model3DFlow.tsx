'use client';

import Link from 'next/link';
import { ArrowRight, Box, Wand2, Images, ExternalLink } from 'lucide-react';

const PRESETS = [
  { id: 'gear', label: 'Engranaje', desc: 'Gear paramétrico (módulo, dientes, bore)' },
  { id: 'box', label: 'Caja', desc: 'Cuerpo base 100×50×10 mm' },
  { id: 'ring', label: 'Anillo', desc: 'Toroide de sección circular' },
  { id: 'logo', label: 'Logo 3D', desc: 'Texto extruido "BYE"' },
  { id: 'room', label: 'Habitación', desc: 'Piso + 4 paredes paramétricas' },
  { id: 'table', label: 'Mesa', desc: 'Tapa + 4 patas' },
];

export function Model3DFlow() {
  return (
    <div className="space-y-8">
      {/* Editor + generador */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/studio/generator"
          className="group rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-6 transition hover:border-amber-400/50 hover:bg-amber-500/[0.1]"
        >
          <div className="mb-3 inline-flex rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-300">
            <Wand2 className="h-5 w-5" />
          </div>
          <h3 className="text-lg font-bold text-white">Generador por prompt</h3>
          <p className="mt-1 text-sm text-slate-400">
            Escribí qué objeto necesitás (o subí una imagen para image-to-3D) y byebut-sculpt genera
            la spec Pipe → modelo GLB en segundos.
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-300">
            Abrir generador{' '}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </span>
        </Link>

        <Link
          href="/studio/3d"
          className="group rounded-2xl border border-white/10 bg-white/[0.03] p-6 transition hover:border-amber-400/40 hover:bg-white/[0.06]"
        >
          <div className="mb-3 inline-flex rounded-xl border border-white/10 bg-white/5 p-2.5 text-slate-300">
            <Box className="h-5 w-5" />
          </div>
          <h3 className="text-lg font-bold text-white">Editor 3D profesional</h3>
          <p className="mt-1 text-sm text-slate-400">
            Vista Three.js con gizmos, jerarquía de escena, materiales PBR, timeline de animación y
            export GLB / STL / OBJ / STEP / DXF.
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-200">
            Abrir editor{' '}
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
          </span>
        </Link>
      </div>

      {/* Presets rápidos → editor */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Presets rápidos — abrí en el editor
          </h3>
          <Link
            href="/studio/gallery"
            className="inline-flex items-center gap-1 text-xs text-slate-500 transition hover:text-slate-300"
          >
            <Images className="h-3.5 w-3.5" /> Galería
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {PRESETS.map((p) => (
            <Link
              key={p.id}
              href={`/studio/3d?preset=${p.id}`}
              className="group rounded-xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-amber-400/40 hover:bg-amber-500/[0.07]"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">{p.label}</span>
                <ExternalLink className="h-3.5 w-3.5 text-slate-600 transition group-hover:text-amber-300" />
              </div>
              <p className="mt-1 text-xs text-slate-500">{p.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
