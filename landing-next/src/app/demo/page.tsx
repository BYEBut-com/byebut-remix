import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  ShieldCheck,
  LineChart,
  Leaf,
  Globe,
  Gamepad2,
  Wand2,
  Radio,
  Sparkles,
} from 'lucide-react';
import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { SocialShareBar } from '@/components/growth/SocialShareBar';
import { buildPageMetadata } from '@/lib/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Demo — Probá ByeBut en vivo',
  description:
    'Explorá las demos interactivas de ByeBut: verificación factual gratis sin cuenta, tasación de dominios, ROI energético, clima en 3D, juegos provably-fair y Studio.',
  path: '/demo',
});

// Solo superficies públicas verificadas en disco (2026-12-11). Modelo
// híbrido: FactCheck queda 100% libre; las experiencias interactivas
// (ROI, Órbita, Games casino, Studio) piden cuenta gratis vía DemoGate;
// Tasación y Energy son landings de producto públicas (superficie de
// adquisición, no demos).
const DEMOS = [
  {
    id: 'factcheck',
    name: 'FactCheck',
    tagline: 'Verificación factual soberana',
    description:
      'Analizador de afirmaciones con semáforo de veracidad, fuentes oficiales y panel de resultados. La demo recorre el flujo completo de verificación.',
    href: '/factcheck',
    cta: 'Probar FactCheck',
    icon: ShieldCheck,
    badge: 'Gratis, sin cuenta',
    requiresAccount: false,
  },
  {
    id: 'tasacion',
    name: 'Tasación',
    tagline: 'Valuación de dominios y proyecciones',
    description:
      'Motor de tasación con proyecciones interactivas: cargá un dominio y explorá la valuación estimada paso a paso.',
    href: '/tasacion',
    cta: 'Tasá un dominio',
    icon: LineChart,
    badge: 'Producto',
    requiresAccount: false,
  },
  {
    id: 'roi',
    name: 'ROI Energético',
    tagline: 'Ahorro en pantallas idle',
    description:
      'Calculadora de retorno: kWh, USD, CO₂ y ROI por industria para el apagado inteligente de pantallas (BEDS-2026).',
    href: '/roi',
    cta: 'Calcular mi ROI',
    icon: Leaf,
    badge: 'Requiere cuenta gratis',
    requiresAccount: true,
  },
  {
    id: 'orbita',
    name: 'Órbita',
    tagline: 'Clima global en 3D',
    description:
      'Globo terráqueo 3D en vivo con datos climáticos globales. Una experiencia visual del stack de datos de ByeBut.',
    href: '/orbita',
    cta: 'Explorar el globo',
    icon: Globe,
    badge: 'Requiere cuenta gratis',
    requiresAccount: true,
  },
  {
    id: 'games',
    name: 'Games',
    tagline: 'Juegos provably-fair',
    description:
      'Slots, ruleta y crash con RNG comprometido (commit-reveal). La demo play-money está dentro.',
    href: '/games/casino',
    cta: 'Jugar demo',
    icon: Gamepad2,
    badge: 'Requiere cuenta gratis',
    requiresAccount: true,
  },
  {
    id: 'studio',
    name: 'Studio',
    tagline: 'Generador de apps full-stack',
    description: 'La fábrica de aplicaciones: describí lo que necesitás y Studio genera la app.',
    href: '/studio',
    cta: 'Abrir Studio',
    icon: Wand2,
    badge: 'Requiere cuenta gratis',
    requiresAccount: true,
  },
  {
    id: 'energy',
    name: 'Energy BEDS',
    tagline: 'Eficiencia por dispositivo',
    description:
      'Eficiencia energética verificable por dispositivo (estándar BEDS-2026): medición, certificación y reportes.',
    href: '/energy',
    cta: 'Ver Energy',
    icon: Radio,
    badge: 'Producto',
    requiresAccount: false,
  },
] as const;

export default function DemoPage() {
  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      <Header />

      <section className="relative overflow-hidden">
        {/* Ambient glow, mismo lenguaje que la home */}
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-950/20 via-transparent to-transparent pointer-events-none" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[42rem] h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-28 sm:pt-32 pb-12 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 mb-6">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Demos en vivo
            </span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            Probá ByeBut antes de registrarte
          </h1>
          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Estas son las superficies públicas del ecosistema: verificadores, calculadoras,
            experiencias 3D y generadores. Todo funciona en el navegador, sin instalar nada.
          </p>
        </div>
      </section>

      <section className="relative max-w-6xl mx-auto px-4 sm:px-6 pb-20">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {DEMOS.map((demo) => {
            const Icon = demo.icon;
            return (
              <Link
                key={demo.id}
                href={demo.href}
                className="group relative rounded-xl border border-zinc-800/60 bg-zinc-900/40 backdrop-blur-sm p-6 hover:border-emerald-500/60 hover:bg-zinc-900/60 hover:-translate-y-1 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="w-11 h-11 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300">
                    <Icon className="w-5 h-5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      demo.requiresAccount
                        ? 'text-amber-300 bg-amber-500/10 border-amber-500/25'
                        : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
                    }`}
                  >
                    {demo.badge}
                  </span>
                </div>
                <p className="text-[11px] font-medium text-emerald-400/80 mb-1">{demo.tagline}</p>
                <h2 className="font-display text-lg font-bold text-zinc-50 mb-2 group-hover:text-emerald-300 transition-colors">
                  {demo.name}
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed mb-4">{demo.description}</p>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                  {demo.cta}
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            );
          })}
        </div>

        <div className="mt-14 text-center">
          <p className="text-sm text-zinc-400 mb-4">
            ¿Listo para el ecosistema completo? Creá tu cuenta gratis en menos de un minuto.
          </p>
          <Link
            href="/auth?mode=register"
            className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-emerald-400 text-zinc-950 hover:from-emerald-400 hover:to-emerald-300 font-semibold px-8 py-3.5 rounded-lg transition-all text-sm shadow-lg shadow-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <span>Crear cuenta gratis</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <SocialShareBar
          className="mt-12"
          path="/demo"
          title="Demos en vivo de ByeBut (FactCheck gratis sin cuenta)"
          text="Probá las herramientas y demos en vivo de ByeBut, incluyendo verificación factual gratis sin cuenta."
          campaign="demo_hub_share"
          content="demo_footer"
          showChannels
          channelTiers={['primary']}
        />
      </section>

      <FooterPremium />
    </main>
  );
}
