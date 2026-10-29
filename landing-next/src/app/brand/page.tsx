'use client';

import { useState } from 'react';
import { Logo } from '@/components/brand';
import { Copy, Check, Download } from 'lucide-react';

// ─── Types ───────────────────────────────────────────────────────────────────

type Concept = 1;
type LogoVariant = 'icon' | 'full' | 'stacked';
type LogoTheme = 'default' | 'dark' | 'white' | 'mono';

const CONCEPTS: { id: Concept; name: string; tagline: string; palette: string[] }[] = [
  {
    id: 1,
    name: 'Bio-Kinetic B',
    tagline: 'Identidad oficial: letra B + brote ecológico emergente',
    palette: ['#052e16', '#10b981', '#a3e635'],
  },
];

const SIZES = [16, 24, 32, 48, 64, 96, 128, 192];
const THEMES: { id: LogoTheme; label: string; bg: string }[] = [
  { id: 'default', label: 'Default', bg: 'bg-white' },
  { id: 'dark', label: 'Dark', bg: 'bg-[#0D1117]' },
  { id: 'white', label: 'White', bg: 'bg-[#0D1117]' },
  { id: 'mono', label: 'Mono', bg: 'bg-slate-200' },
];

// ─── Helper: copy SVG source ──────────────────────────────────────────────────

function PaletteDot({ color }: { color: string }) {
  return (
    <span
      className="inline-block w-4 h-4 rounded-full border border-white/10"
      style={{ background: color }}
    />
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function BrandShowcasePage() {
  const [activeConcept, setActiveConcept] = useState<Concept>(1);
  const [activeTheme, setActiveTheme] = useState<LogoTheme>('dark');
  const [activeVariant, setActiveVariant] = useState<LogoVariant>('icon');
  const [activeSize, setActiveSize] = useState<number>(64);
  const [copied, setCopied] = useState(false);

  const currentThemeMeta = THEMES.find((t) => t.id === activeTheme)!;
  const currentConcept = CONCEPTS.find((c) => c.id === activeConcept)!;

  const handleCopySvg = async () => {
    try {
      const res = await fetch('/byebut-icon.svg');
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D1117] text-slate-100 py-12 px-4">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="mb-10 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-3">
            Brand Identity
          </p>
          <h1 className="text-4xl sm:text-5xl font-black text-white mb-4">
            ByeBut{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">
              Logo Showcase
            </span>
          </h1>
          <p className="text-slate-400 max-w-xl mx-auto text-sm">
            Tres conceptos geométricos de alta fidelidad estética. Compara, selecciona tamaño y
            tema, y exporta assets listos para producción.
          </p>
        </div>

        {/* Concept Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          {CONCEPTS.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveConcept(c.id)}
              className={`relative group text-left rounded-2xl border p-5 transition-all ${
                activeConcept === c.id
                  ? 'border-orange-500/60 bg-orange-950/30 shadow-lg shadow-orange-950/30'
                  : 'border-slate-700/60 bg-slate-900/50 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center gap-3 mb-3">
                <Logo concept={c.id} variant="icon" size={40} theme="dark" />
                <div>
                  <p className="text-sm font-bold text-white">{c.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Concepto #{c.id}</p>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{c.tagline}</p>
              <div className="flex items-center gap-1.5 mt-3">
                {c.palette.map((color) => (
                  <PaletteDot key={color} color={color} />
                ))}
              </div>
              {activeConcept === c.id && (
                <div className="absolute top-3 right-3 w-2 h-2 rounded-full bg-emerald-400" />
              )}
            </button>
          ))}
        </div>

        {/* Main Preview Area */}
        <div className="rounded-3xl border border-slate-700/60 overflow-hidden mb-6">
          {/* Controls Bar */}
          <div className="bg-slate-900/80 border-b border-slate-700/60 px-6 py-4 flex flex-wrap gap-4 items-center">
            {/* Variant */}
            <div className="flex gap-1.5">
              {(['icon', 'full', 'stacked'] as LogoVariant[]).map((v) => (
                <button
                  key={v}
                  onClick={() => setActiveVariant(v)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${
                    activeVariant === v
                      ? 'bg-orange-500 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>

            <div className="w-px h-5 bg-slate-700" />

            {/* Theme */}
            <div className="flex gap-1.5">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTheme(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    activeTheme === t.id
                      ? 'bg-orange-500 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                onClick={handleCopySvg}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition-all"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" /> Copiado
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copiar SVG
                  </>
                )}
              </button>
              <a
                href="/byebut-icon.svg"
                download="byebut-icon.svg"
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-orange-500 text-white hover:bg-orange-600 transition-all"
              >
                <Download className="w-3.5 h-3.5" /> Descargar SVG
              </a>
            </div>
          </div>

          {/* Preview Canvas */}
          <div
            className={`flex items-center justify-center p-16 min-h-64 transition-all ${currentThemeMeta.bg}`}
          >
            <Logo
              concept={activeConcept}
              variant={activeVariant}
              size={activeSize}
              theme={activeTheme}
            />
          </div>
        </div>

        {/* Size Grid */}
        <div className="rounded-2xl border border-slate-700/60 bg-slate-900/50 p-6 mb-6">
          <h2 className="text-sm font-bold text-white mb-4">Resoluciones</h2>
          <div className="flex flex-wrap items-end gap-6">
            {SIZES.map((s) => (
              <button
                key={s}
                onClick={() => setActiveSize(s)}
                className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${
                  activeSize === s
                    ? 'border-orange-500/60 bg-orange-950/30'
                    : 'border-slate-700/40 bg-slate-900/60 hover:border-slate-600'
                }`}
              >
                <Logo concept={activeConcept} variant="icon" size={s} theme="dark" />
                <span className="text-[10px] font-mono text-slate-400">{s}px</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500 mt-4">
            Tamaño activo en la vista previa:{' '}
            <span className="font-mono text-emerald-400">{activeSize}px</span>. Haz clic en
            cualquier tamaño para seleccionarlo.
          </p>
        </div>

        {/* All Concepts Side-by-Side Comparison */}
        <div className="rounded-2xl border border-slate-700/60 bg-slate-900/50 p-6 mb-6">
          <h2 className="text-sm font-bold text-white mb-5">Comparativa de los 3 Conceptos</h2>
          <div className="grid grid-cols-3 gap-6">
            {CONCEPTS.map((c) => (
              <div key={c.id} className="flex flex-col items-center gap-4">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  {c.name}
                </p>
                {/* Dark bg */}
                <div className="w-full flex flex-col gap-3 items-center bg-[#0D1117] rounded-xl p-4">
                  <Logo concept={c.id} variant="icon" size={64} theme="dark" />
                  <Logo concept={c.id} variant="full" size={28} theme="dark" />
                </div>
                {/* Light bg */}
                <div className="w-full flex flex-col gap-3 items-center bg-white rounded-xl p-4">
                  <Logo concept={c.id} variant="icon" size={48} theme="default" />
                  <Logo concept={c.id} variant="full" size={22} theme="default" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Asset Export Guide */}
        <div className="rounded-2xl border border-slate-700/60 bg-slate-900/50 p-6">
          <h2 className="text-sm font-bold text-white mb-3">Generación Automática de Assets</h2>
          <p className="text-xs text-slate-400 mb-4">
            Ejecuta el siguiente script para generar todos los formatos estáticos (.png, favicon,
            PWA) automáticamente:
          </p>
          <pre className="bg-[#0D1117] text-emerald-400 text-xs font-mono p-4 rounded-xl border border-slate-800 overflow-x-auto">
            {`# Desde landing-next/
node scripts/generate-brand-assets.js

# Genera:
#   public/favicon.svg
#   public/apple-touch-icon.png  (180×180)
#   public/icon-192x192.png
#   public/icon-512x512.png
#   public/favicon-32x32.png
#   public/favicon-16x16.png
#   public/og-image-icon.png     (1200×630)`}
          </pre>
        </div>
      </div>
    </div>
  );
}
