'use client';

import { Header } from '@/components/sections/Header';
import { FooterPremium } from '@/components/sections/FooterPremium';
import Link from 'next/link';
import {
  BookOpen,
  FileText,
  Users,
  HelpCircle,
  Shield,
  Scale,
  Lock,
  LineChart,
  Building2,
  Terminal,
  Home,
  Zap,
  Cpu,
  type LucideIcon,
} from 'lucide-react';

interface ResourceCard {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}

// Recursos por camino — misma narrativa que la home (2026-12-11):
// día a día / equipo / builders, no verticales de industria.
const CAMINO_RESOURCES: ResourceCard[] = [
  {
    href: '/signup',
    icon: Home,
    title: 'Día a día',
    description: 'Explorá herramientas de uso personal y revisá la disponibilidad por módulo.',
  },
  {
    href: '/enterprise',
    icon: Building2,
    title: 'Mi equipo',
    description: 'Consultá la propuesta para organizaciones y el alcance de cada módulo.',
  },
  {
    href: '/developers',
    icon: Terminal,
    title: 'Para construir',
    description: 'APIs, CLI y documentación; verificá endpoints, límites y disponibilidad.',
  },
];

const PRODUCT_RESOURCES: ResourceCard[] = [
  {
    href: '/factcheck',
    icon: Shield,
    title: 'FactCheck API',
    description: 'Verificación factual con evidencia disponible por resultado.',
  },
  {
    href: '/carbon',
    icon: LineChart,
    title: 'Carbon API',
    description: 'Herramientas de carbono; los resultados dependen de datos y metodología.',
  },
  {
    href: '/beds/onepager',
    icon: Zap,
    title: 'BEDS',
    description: 'Herramientas y estimaciones energéticas; no implican certificación.',
  },
];

const GENERAL_RESOURCES: ResourceCard[] = [
  {
    href: '/faq',
    icon: HelpCircle,
    title: 'Centro de Ayuda',
    description: 'Respuestas a las preguntas más frecuentes.',
  },
  {
    href: '/blog',
    icon: BookOpen,
    title: 'Blog',
    description: 'Guías y artículos de arquitectura y seguridad.',
  },
  {
    href: '/community',
    icon: Users,
    title: 'Comunidad',
    description: 'Foro de usuarios y builders.',
  },
  {
    href: '/partners',
    icon: Scale,
    title: 'Partners',
    description:
      'Información del programa; gestión de claves y analíticas no habilitadas en el portal.',
  },
  {
    href: '/security',
    icon: Lock,
    title: 'Seguridad',
    description: 'Cómo protegemos tus datos.',
  },
  {
    href: '/legal/terms-of-service',
    icon: FileText,
    title: 'Términos de Servicio',
    description: 'Condiciones de uso de la plataforma.',
  },
];

function ResourceGrid({ cards }: { cards: ResourceCard[] }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {cards.map((card) => (
        <Link
          key={card.title}
          href={card.href}
          className="group flex items-center gap-4 p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-emerald-500/40 hover:bg-white/[0.05] transition-all"
        >
          <div className="w-10 h-10 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-center shrink-0 group-hover:border-emerald-500/40 transition-colors">
            <card.icon className="w-4.5 h-4.5 text-zinc-300 group-hover:text-emerald-400 transition-colors" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors">
              {card.title}
            </h3>
            <p className="text-xs text-zinc-500 truncate">{card.description}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

export default function ResourcesPage() {
  return (
    <div className="dark">
      <main className="min-h-screen bg-[#09090b] text-zinc-100 font-sans relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[500px]">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[400px] bg-emerald-500/[0.07] rounded-full blur-[160px]" />
        </div>

        <Header />

        <div className="relative max-w-6xl mx-auto px-5 pt-32 sm:pt-36 pb-20">
          {/* Hero */}
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 mb-4">
              Centro de Recursos
            </span>
            <h1 className="text-4xl md:text-5xl font-bold text-white tracking-tight mb-4">
              Todo lo que necesitás, en un solo lugar
            </h1>
            <p className="text-lg text-zinc-400">
              Guías, respuestas y herramientas para sacarle el máximo provecho a ByeBut.
            </p>
          </div>

          {/* Por camino */}
          <div className="mb-6 flex items-center gap-3">
            <Home className="w-5 h-5 text-emerald-400" />
            <h2 className="text-xl font-bold text-white">Elegí tu camino</h2>
          </div>
          <p className="text-zinc-400 mb-8 max-w-2xl">
            Los mismos tres caminos de la home: uso personal, equipos y builders.
          </p>
          <div className="mb-20">
            <ResourceGrid cards={CAMINO_RESOURCES} />
          </div>

          {/* Producto */}
          <div className="mb-6 flex items-center gap-3">
            <Cpu className="w-5 h-5 text-emerald-400" />
            <h2 className="text-xl font-bold text-white">Producto</h2>
          </div>
          <p className="text-zinc-400 mb-8 max-w-2xl">
            APIs y herramientas que ya están en producción.
          </p>
          <div className="mb-20">
            <ResourceGrid cards={PRODUCT_RESOURCES} />
          </div>

          {/* General */}
          <div className="border-t border-white/10 pt-14">
            <h2 className="text-xl font-bold text-white mb-2">Recursos generales</h2>
            <p className="text-zinc-400 mb-8">
              Información útil para cualquier experiencia con ByeBut.
            </p>
            <ResourceGrid cards={GENERAL_RESOURCES} />
          </div>
        </div>

        <FooterPremium />
      </main>
    </div>
  );
}
