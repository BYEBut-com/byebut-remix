'use client';

/**
 * ProductsSurface - Superficies de producto ByeBut
 *
 * Solo lo que existe hoy (verificado contra disco 2026-12-11):
 * Cloud (plataforma web), Agent (device-agent Windows), CLI (byebut.mjs).
 * Mobile y @ByeBut figuran como "Próximamente" — no hay app nativa ni
 * bot de mensajería del ecosistema (solo existe factcheckBot en
 * Telegram/WhatsApp, que es otro producto).
 */

import Link from 'next/link';
import { RevealOnScroll, SpotlightBentoCard } from '@/components/interactive/MotionPrimitives';
import {
  ArrowRight,
  Cloud,
  Monitor,
  Terminal,
  Smartphone,
  AtSign,
  Server,
  Shield,
  Command,
  Sparkles,
} from 'lucide-react';

const PRODUCTS = [
  {
    id: 'cloud',
    name: 'ByeBut Cloud',
    icon: Cloud,
    iconSecondary: Server,
    tagline: 'La plataforma: dashboard, agentes y APIs',
    description:
      'Herramientas web con dashboards, orquestación de agentes y APIs. La disponibilidad depende del módulo y la configuración.',
    features: [
      'Dashboards web por espacio de trabajo',
      'Orquestador de agentes con verificación',
      'APIs de predicción y FactCheck',
      'Flujos de datos según módulo y configuración',
    ],
    cta: 'Crear cuenta gratis',
    ctaHref: '/signup',
    badges: ['Web', 'API'],
  },
  {
    id: 'agent',
    name: 'ByeBut Agent',
    icon: Monitor,
    iconSecondary: Shield,
    tagline: 'Agente de dispositivo para Windows',
    description:
      'Agente para PC con Windows. Las funciones disponibles dependen del módulo y la configuración del dispositivo.',
    features: [
      'Agente Windows con bandeja del sistema',
      'Registro del dispositivo y reglas disponibles',
      'Comunicación de estado del dispositivo',
    ],
    cta: 'Descargar para Windows',
    ctaHref: '/api/download/agent/windows',
    badges: ['Windows', 'Device agent'],
  },
  {
    id: 'cli',
    name: 'ByeBut CLI',
    icon: Terminal,
    iconSecondary: Command,
    tagline: 'Control del swarm desde tu terminal',
    description:
      'CLI para operar el orquestador y el predictor directo desde la terminal: ejecutar agentes, correr misiones, disparar workflows y consultar salud del sistema.',
    features: [
      'Ejecutar agentes y misiones',
      'Workflows y pipelines en JSON',
      'Salida --json para scripting',
      'Health de sidecars y contratos',
      'Shorthand: byebut -p "tarea"',
    ],
    cta: 'Ver documentación',
    ctaHref: '/developers',
    badges: ['Developers', 'Scripting'],
  },
  {
    id: 'mobile',
    name: 'ByeBut Mobile',
    icon: Smartphone,
    iconSecondary: Sparkles,
    tagline: 'Tu ecosistema en el bolsillo',
    description:
      'App móvil nativa en desarrollo. Mientras tanto, el dashboard web ya es usable desde el navegador del teléfono.',
    features: ['En desarrollo activo', 'Mientras tanto: web app móvil'],
    cta: null,
    ctaHref: null,
    badges: ['Próximamente'],
    soon: true,
  },
  {
    id: 'at-byebut',
    name: '@ByeBut',
    icon: AtSign,
    iconSecondary: Sparkles,
    tagline: 'Orquestación por mensajería',
    description:
      'Interactuar con ByeBut desde WhatsApp, Telegram o Slack. En roadmap — hoy el bot existente es el de FactCheck.',
    features: ['En roadmap', 'Hoy: FactCheck bot en Telegram/WhatsApp'],
    cta: null,
    ctaHref: null,
    badges: ['Próximamente'],
    soon: true,
  },
] as const;

export function ProductsSurface() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      {/* Subtle gradient background */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Sparkles className="w-3 h-3 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Superficies de Producto
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            ByeBut en todas partes donde vos estés
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            Web, agente de dispositivo y CLI. Cada módulo tiene su propio alcance y flujo de datos.
          </p>
        </div>

        {/* Products grid */}
        <div className="space-y-6">
          {PRODUCTS.map((product, idx) => {
            const IconPrimary = product.icon;
            const IconSecondary = product.iconSecondary;
            const isSoon = 'soon' in product && product.soon;
            const pVert =
              product.id === 'cli'
                ? 'developers'
                : product.id === 'agent'
                  ? 'enterprise'
                  : 'default';
            return (
              <RevealOnScroll key={product.id} delayMs={idx * 55}>
                <SpotlightBentoCard
                  vertical={pVert}
                  className={`group rounded-xl p-6 sm:p-8 backdrop-blur-sm ${
                    isSoon
                      ? 'border-zinc-800/40 bg-zinc-900/20 opacity-80'
                      : 'border-zinc-800/60 bg-zinc-900/35'
                  }`}
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
                    {/* Icon and name */}
                    <div className="lg:col-span-4">
                      <div className="flex items-start gap-4">
                        <div
                          className={`flex-shrink-0 w-14 h-14 rounded-xl border flex items-center justify-center transition-all duration-300 shadow-lg ${
                            isSoon
                              ? 'bg-zinc-950/40 border-zinc-800/60'
                              : 'bg-zinc-950/60 border-zinc-800/80 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10'
                          }`}
                        >
                          <IconPrimary
                            className={`w-7 h-7 transition-colors ${
                              isSoon
                                ? 'text-zinc-600'
                                : 'text-zinc-400 group-hover:text-emerald-400'
                            }`}
                          />
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap mb-2">
                            <h3
                              className={`font-display text-xl font-bold transition-colors ${
                                isSoon
                                  ? 'text-zinc-400'
                                  : 'text-zinc-50 group-hover:text-emerald-300'
                              }`}
                            >
                              {product.name}
                            </h3>
                            {product.badges.map((badge) => (
                              <span
                                key={badge}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  badge === 'Próximamente'
                                    ? 'text-amber-300 bg-amber-400/10 border border-amber-400/20'
                                    : 'text-zinc-950 bg-zinc-600'
                                }`}
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                          <p className="text-sm text-zinc-400 leading-relaxed">{product.tagline}</p>
                        </div>
                      </div>
                    </div>

                    {/* Description */}
                    <div className="lg:col-span-5">
                      <p className="text-sm text-zinc-300 leading-relaxed mb-4">
                        {product.description}
                      </p>
                      <ul className="space-y-2">
                        {product.features.map((feature) => (
                          <li
                            key={feature}
                            className="flex items-start gap-2 text-xs text-zinc-400"
                          >
                            <IconSecondary className="w-3.5 h-3.5 text-emerald-500 mt-0.5 flex-shrink-0" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* CTA */}
                    <div className="lg:col-span-3 flex items-start justify-end">
                      {product.ctaHref ? (
                        <Link
                          href={product.ctaHref}
                          className="inline-flex items-center gap-2 text-sm font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 group-hover:translate-x-1 transition-transform"
                        >
                          <span>{product.cta}</span>
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      ) : (
                        <span className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 cursor-default">
                          <span>{product.cta ?? 'Próximamente'}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </SpotlightBentoCard>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>
    </section>
  );
}
