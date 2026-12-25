'use client';

/**
 * EcosystemCatalog - Productos/herramientas y Soluciones por sector
 *
 * Narrativa tipo suite (estilo Google Workspace): cada tarjeta es una
 * puerta real a una superficie pública del producto. Todos los hrefs
 * fueron verificados contra disco el 2026-12-11 — nada apunta a
 * /dashboard/* (auth-gated) ni a rutas inexistentes.
 */

import Link from 'next/link';
import { RevealOnScroll, SpotlightBentoCard } from '@/components/interactive/MotionPrimitives';
import {
  ArrowRight,
  ShieldCheck,
  LineChart,
  Leaf,
  Globe,
  Gamepad2,
  Wand2,
  Radio,
  Building2,
  Briefcase,
  Clapperboard,
  Sprout,
  LayoutGrid,
} from 'lucide-react';

const TOOLS = [
  {
    id: 'factcheck',
    name: 'FactCheck',
    description: 'Explorá verificaciones factuales y las fuentes disponibles para cada consulta.',
    href: '/factcheck',
    icon: ShieldCheck,
  },
  {
    id: 'tasacion',
    name: 'Tasación',
    description: 'Valuación de dominios y proyecciones interactivas paso a paso.',
    href: '/tasacion',
    icon: LineChart,
  },
  {
    id: 'carbon',
    name: 'Carbon',
    description:
      'Herramientas de consulta sobre huella digital; los resultados dependen de los datos ingresados.',
    href: '/carbon',
    icon: Leaf,
  },
  {
    id: 'roi',
    name: 'ROI Energético',
    description:
      'Estimación energética para pantallas inactivas; los resultados dependen de los supuestos ingresados.',
    href: '/roi',
    icon: Sprout,
  },
  {
    id: 'orbita',
    name: 'Órbita',
    description: 'Clima global en 3D — la capa de datos del ecosistema, visualizada.',
    href: '/orbita',
    icon: Globe,
  },
  {
    id: 'games',
    name: 'Games',
    description:
      'Juegos y reglas disponibles en el módulo Games; consultá las condiciones de cada juego.',
    href: '/games',
    icon: Gamepad2,
  },
  {
    id: 'studio',
    name: 'Studio',
    description:
      'Herramientas para generar proyectos; las capacidades dependen del flujo disponible.',
    href: '/studio',
    icon: Wand2,
  },
  {
    id: 'energy',
    name: 'Energy BEDS',
    description:
      'Explorá métricas de eficiencia energética y su metodología; no equivalen a certificación externa.',
    href: '/energy',
    icon: Radio,
  },
] as const;

// Solo sectores con landing pública real. Las verticales sin página propia
// (familias, escuelas, salud, gobierno, retail) salieron de la home: linkear
// a /community con "en desarrollo" diluía la narrativa y no convertía.
// Esas comunidades siguen accesibles desde /community y el nav.
const SOLUTIONS = [
  {
    id: 'enterprise',
    name: 'Empresas',
    description: 'Página para organizaciones; el alcance de cada módulo se confirma por función.',
    href: '/enterprise',
    icon: Building2,
  },
  {
    id: 'eco-timing',
    name: 'Eco Timing',
    description: 'Consultá la disponibilidad y los datos requeridos para las funciones Eco Timing.',
    href: '/eco-timing',
    icon: LayoutGrid,
  },
  {
    id: 'video-studio',
    name: 'Video Studio',
    description: 'Producción y edición de video con herramientas del ecosistema.',
    href: '/video-studio',
    icon: Clapperboard,
  },
  {
    id: 'for-business',
    name: 'Para negocios',
    description: 'La propuesta comercial completa: casos de uso y contacto directo.',
    href: '/for-business',
    icon: Briefcase,
  },
  {
    id: 'security',
    name: 'Seguridad',
    description: 'Postura de seguridad, privacidad y cumplimiento del ecosistema.',
    href: '/security',
    icon: ShieldCheck,
  },
] as const;

function SectionShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <section className="relative py-20 sm:py-24 bg-transparent border-t border-zinc-800/60 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent pointer-events-none" />
      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <SparklesDot />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              {eyebrow}
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            {title}
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            {subtitle}
          </p>
        </div>
        {children}
      </div>
    </section>
  );
}

function SparklesDot() {
  return <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />;
}

export function ToolsCatalog() {
  return (
    <SectionShell
      eyebrow="Productos y herramientas"
      title="Una app para cada necesidad"
      subtitle="Herramientas públicas del ecosistema: verificá, calculá, explorá y generá — todo desde el navegador."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {TOOLS.map((tool, idx) => {
          const Icon = tool.icon;
          const tVert =
            tool.id === 'factcheck'
              ? 'legal'
              : tool.id === 'tasacion'
                ? 'fintech'
                : tool.id === 'roi'
                  ? 'energy'
                  : tool.id === 'orbita'
                    ? 'agro'
                    : tool.id === 'games'
                      ? 'casino'
                      : tool.id === 'studio'
                        ? 'developers'
                        : tool.id;
          return (
            <RevealOnScroll key={tool.id} delayMs={idx * 45}>
              <SpotlightBentoCard
                vertical={tVert}
                className="h-full rounded-xl border-zinc-800/60 bg-zinc-900/35 p-0"
              >
                <Link
                  href={tool.href}
                  className="group relative block h-full rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <div className="w-10 h-10 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center mb-3 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300">
                    <Icon className="w-5 h-5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                  </div>
                  <h3 className="font-display text-sm font-bold text-zinc-50 mb-1.5 group-hover:text-emerald-300 transition-colors">
                    {tool.name}
                  </h3>
                  <p className="text-xs text-zinc-500 leading-relaxed mb-3">{tool.description}</p>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--chronos-accent)] group-hover:translate-x-0.5 transition-transform">
                    Probar
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </Link>
              </SpotlightBentoCard>
            </RevealOnScroll>
          );
        })}
      </div>
      <div className="text-center mt-10">
        <Link
          href="/demo"
          className="inline-flex items-center gap-2 text-sm font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Ver todas las demos en vivo
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </SectionShell>
  );
}

export function EcosystemCatalog() {
  return (
    <SectionShell
      eyebrow="Ecosistema ByeBut"
      title="Herramientas y soluciones en un solo lugar"
      subtitle="Verificá, calculá, explorá y generá desde el navegador — y encontrá la vertical que resuelve tu caso."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {TOOLS.map((tool, idx) => {
          const Icon = tool.icon;
          const tVert =
            tool.id === 'factcheck'
              ? 'legal'
              : tool.id === 'tasacion'
                ? 'fintech'
                : tool.id === 'roi'
                  ? 'energy'
                  : tool.id === 'orbita'
                    ? 'agro'
                    : tool.id === 'games'
                      ? 'casino'
                      : tool.id === 'studio'
                        ? 'developers'
                        : tool.id;
          return (
            <RevealOnScroll key={tool.id} delayMs={idx * 45}>
              <SpotlightBentoCard
                vertical={tVert}
                className="h-full rounded-xl border-zinc-800/60 bg-zinc-900/35 p-0"
              >
                <Link
                  href={tool.href}
                  className="group relative block h-full rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <div className="w-10 h-10 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center mb-3 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300">
                    <Icon className="w-5 h-5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                  </div>
                  <h3 className="font-display text-sm font-bold text-zinc-50 mb-1.5 group-hover:text-emerald-300 transition-colors">
                    {tool.name}
                  </h3>
                  <p className="text-xs text-zinc-500 leading-relaxed mb-3">{tool.description}</p>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--chronos-accent)] group-hover:translate-x-0.5 transition-transform">
                    Probar
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </Link>
              </SpotlightBentoCard>
            </RevealOnScroll>
          );
        })}
      </div>

      <div className="mt-14">
        <div className="flex items-center gap-3 mb-6">
          <span className="h-px flex-1 bg-gradient-to-r from-transparent via-violet-500/40 to-transparent" />
          <p className="text-xs font-medium text-violet-300 tracking-wide uppercase">
            Soluciones por sector
          </p>
          <span className="h-px flex-1 bg-gradient-to-r from-transparent via-violet-500/40 to-transparent" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SOLUTIONS.map((solution, idx) => {
            const Icon = solution.icon;
            const sVert =
              solution.id === 'for-business'
                ? 'fintech'
                : solution.id === 'security'
                  ? 'government'
                  : solution.id;
            return (
              <RevealOnScroll key={solution.id} delayMs={idx * 55}>
                <SpotlightBentoCard
                  vertical={sVert}
                  className="h-full rounded-xl border-zinc-800/60 bg-zinc-900/35 p-0"
                >
                  <Link
                    href={solution.href}
                    className="group relative block h-full rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center shrink-0 group-hover:border-violet-500/40 group-hover:bg-violet-500/10 transition-all duration-300">
                        <Icon className="w-5 h-5 text-zinc-400 group-hover:text-violet-300 transition-colors" />
                      </div>
                      <h3 className="font-display text-sm font-bold text-zinc-50 group-hover:text-violet-200 transition-colors">
                        {solution.name}
                      </h3>
                    </div>
                    <p className="text-xs text-zinc-500 leading-relaxed mb-3">
                      {solution.description}
                    </p>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--chronos-accent)] group-hover:translate-x-0.5 transition-transform">
                      Conocer la solución
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </Link>
                </SpotlightBentoCard>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>

      <div className="text-center mt-10">
        <Link
          href="/demo"
          className="inline-flex items-center gap-2 text-sm font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Ver todas las demos en vivo
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </SectionShell>
  );
}

export function SolutionsCatalog() {
  return (
    <SectionShell
      eyebrow="Soluciones por sector"
      title="Del hogar a la empresa, del aula al gobierno"
      subtitle="Las verticales con propuesta real hoy; el resto de las comunidades sigue en /community."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {SOLUTIONS.map((solution, idx) => {
          const Icon = solution.icon;
          const sVert =
            solution.id === 'for-business'
              ? 'fintech'
              : solution.id === 'security'
                ? 'government'
                : solution.id;
          return (
            <RevealOnScroll key={solution.id} delayMs={idx * 55}>
              <SpotlightBentoCard
                vertical={sVert}
                className="h-full rounded-xl border-zinc-800/60 bg-zinc-900/35 p-0"
              >
                <Link
                  href={solution.href}
                  className="group relative block h-full rounded-xl p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center shrink-0 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300">
                      <Icon className="w-5 h-5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                    </div>
                    <h3 className="font-display text-sm font-bold text-zinc-50 group-hover:text-emerald-300 transition-colors">
                      {solution.name}
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-500 leading-relaxed mb-3">
                    {solution.description}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--chronos-accent)] group-hover:translate-x-0.5 transition-transform">
                    Conocer la solución
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </Link>
              </SpotlightBentoCard>
            </RevealOnScroll>
          );
        })}
      </div>
    </SectionShell>
  );
}
