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
import {
  ArrowRight,
  ShieldCheck,
  LineChart,
  Leaf,
  Globe,
  Gamepad2,
  Wand2,
  Radio,
  Users,
  GraduationCap,
  Building2,
  HeartPulse,
  Landmark,
  Store,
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

// Algunas rutas sectoriales redirigen a la home. Los sectores sin página
// pública propia llevan a /community, donde se indica que esa comunidad está
// en desarrollo y se ofrecen recursos o vías de contacto.
const SOLUTIONS = [
  {
    id: 'families',
    name: 'Familias',
    description: 'Comunidad en desarrollo; consultá los recursos y vías de contacto disponibles.',
    href: '/community',
    icon: Users,
  },
  {
    id: 'schools',
    name: 'Escuelas',
    description: 'Comunidad en desarrollo; consultá los recursos y vías de contacto disponibles.',
    href: '/community',
    icon: GraduationCap,
  },
  {
    id: 'enterprise',
    name: 'Empresas',
    description: 'Página para organizaciones; el alcance de cada módulo se confirma por función.',
    href: '/enterprise',
    icon: Building2,
  },
  {
    id: 'healthcare',
    name: 'Salud',
    description: 'Comunidad en desarrollo; consultá los recursos y vías de contacto disponibles.',
    href: '/community',
    icon: HeartPulse,
  },
  {
    id: 'government',
    name: 'Sector Público',
    description: 'Comunidad en desarrollo; consultá los recursos y vías de contacto disponibles.',
    href: '/community',
    icon: Landmark,
  },
  {
    id: 'retail',
    name: 'Retail',
    description: 'Comunidad en desarrollo; consultá los recursos y vías de contacto disponibles.',
    href: '/community',
    icon: Store,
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
        {TOOLS.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.id}
              href={tool.href}
              className="group relative rounded-xl border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm p-5 hover:border-emerald-500/60 hover:bg-zinc-900/50 hover:-translate-y-1 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <div className="w-10 h-10 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center mb-3 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300">
                <Icon className="w-5 h-5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
              </div>
              <h3 className="font-display text-sm font-bold text-zinc-50 mb-1.5 group-hover:text-emerald-300 transition-colors">
                {tool.name}
              </h3>
              <p className="text-xs text-zinc-500 leading-relaxed mb-3">{tool.description}</p>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                Probar
                <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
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

export function SolutionsCatalog() {
  return (
    <SectionShell
      eyebrow="Soluciones por sector"
      title="Del hogar a la empresa, del aula al gobierno"
      subtitle="Algunas páginas reúnen recursos o vías de contacto en lugar de una landing sectorial. La disponibilidad de cada módulo se confirma por separado."
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {SOLUTIONS.map((solution) => {
          const Icon = solution.icon;
          return (
            <Link
              key={solution.id}
              href={solution.href}
              className="group relative rounded-xl border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm p-5 hover:border-emerald-500/60 hover:bg-zinc-900/50 hover:-translate-y-1 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center shrink-0 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300">
                  <Icon className="w-5 h-5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                </div>
                <h3 className="font-display text-sm font-bold text-zinc-50 group-hover:text-emerald-300 transition-colors">
                  {solution.name}
                </h3>
              </div>
              <p className="text-xs text-zinc-500 leading-relaxed mb-3">{solution.description}</p>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                Conocer la solución
                <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
          );
        })}
      </div>
    </SectionShell>
  );
}
