'use client';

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

// Solo superficies públicas verificadas en disco (2026-12-11). Modelo
// híbrido: FactCheck queda 100% libre; las experiencias interactivas
// (ROI, Órbita, Games casino, Studio) piden cuenta gratis vía DemoGate;
// Tasación y Energy son landings de producto públicas (superficie de
// adquisición, no demos).
const DEMOS = [
  {
    id: 'factcheck',
    name: 'FactCheck',
    tagline: 'Verificación factual',
    description:
      'Explorá la herramienta de verificación factual y consultá las fuentes disponibles para cada resultado.',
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
    tagline: 'Estimación energética',
    description:
      'Calculadora con resultados derivados de los datos y supuestos ingresados; no representa una medición independiente de ahorro.',
    href: '/roi',
    cta: 'Calcular mi ROI',
    icon: Leaf,
    badge: 'Requiere cuenta gratis',
    requiresAccount: true,
  },
  {
    id: 'orbita',
    name: 'Órbita',
    tagline: 'Visualización climática 3D',
    description:
      'Explorá una visualización climática. La fuente y la actualización de los datos dependen del servicio conectado.',
    href: '/orbita',
    cta: 'Explorar el globo',
    icon: Globe,
    badge: 'Requiere cuenta gratis',
    requiresAccount: true,
  },
  {
    id: 'games',
    name: 'Games',
    tagline: 'Juegos de demostración',
    description:
      'Slots, ruleta y crash en modo de demostración. Revisá las condiciones del modo antes de jugar.',
    href: '/games/casino',
    cta: 'Jugar demo',
    icon: Gamepad2,
    badge: 'Requiere cuenta gratis',
    requiresAccount: true,
  },
  {
    id: 'studio',
    name: 'Studio',
    tagline: 'Herramientas de creación',
    description:
      'Explorá el flujo de Studio. La disponibilidad de generación depende de los servicios conectados.',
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
      'Conocé las herramientas y la metodología disponibles. Esta página no implica certificación ni garantiza resultados.',
    href: '/energy',
    cta: 'Ver Energy',
    icon: Radio,
    badge: 'Producto',
    requiresAccount: false,
  },
] as const;

export default function DemoPageClient() {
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
              Explorá las demos
            </span>
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            Demos y herramientas
          </h1>
          <p className="text-base sm:text-lg text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Cada ficha aclara si requiere una cuenta. Algunas funciones dependen de servicios
            conectados; revisá su disponibilidad y las condiciones antes de usarlas.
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
            ¿Querés acceder a las funciones que requieren cuenta? Podés iniciar el registro
            gratuito.
          </p>
          <button
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('byebut:open-auth', { detail: { mode: 'register' } })
              )
            }
            className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-emerald-400 text-zinc-950 hover:from-emerald-400 hover:to-emerald-300 font-semibold px-8 py-3.5 rounded-lg transition-all text-sm shadow-lg shadow-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 cursor-pointer"
          >
            <span>Empezar gratis</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <SocialShareBar
          className="mt-12"
          path="/demo"
          title="Demos y herramientas de ByeBut"
          text="Explorá las demos y herramientas de ByeBut; su disponibilidad depende de los servicios conectados."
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
