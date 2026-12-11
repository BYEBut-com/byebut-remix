'use client';

/**
 * PlatformFeatures - Características principales de la plataforma ByeBut
 *
 * Listado de features clave que diferencian a ByeBut: local-first, soberanía
 * de datos, 5 superpoderes Rust, orquestación multi-agente, etc.
 */

import {
  Shield,
  Database,
  Zap,
  Lock,
  Globe,
  Bot,
  Clock,
  Bell,
  BarChart3,
  GitBranch,
  Users,
  Smartphone,
} from 'lucide-react';

const FEATURES = [
  {
    category: 'Soberanía y Privacidad',
    items: [
      {
        name: 'Local-first por diseño',
        description:
          'Tus datos viven en tu infraestructura. Nada sale sin tu consentimiento explícito.',
        icon: Database,
      },
      {
        name: 'Encriptación end-to-end',
        description:
          'Todos los datos en tránsito y en reposo están encriptados con estándares industriales.',
        icon: Lock,
      },
      {
        name: 'Soberanía de datos',
        description:
          'Control total sobre dónde almacenan y procesan tus datos, cumpliendo regulaciones locales.',
        icon: Globe,
      },
      {
        name: 'Cumplimiento regulatorio',
        description:
          'Listo para GDPR, COPPA, BCU, DGI, Agesic y otras regulaciones de Uruguay/LatAm.',
        icon: Shield,
      },
    ],
  },
  {
    category: 'Rust Sidecar - 5 Superpoderes',
    items: [
      {
        name: 'Local AI NLP',
        description:
          'Procesamiento de lenguaje natural local, sin enviar datos a servicios externos.',
        icon: Bot,
      },
      {
        name: 'Crypto Envelope',
        description: 'Cifrado criptográfico avanzado para protección de datos sensibles.',
        icon: Lock,
      },
      {
        name: 'Rule Engine',
        description: 'Motor de reglas configurable para automatizar políticas y workflows.',
        icon: Zap,
      },
      {
        name: 'CO2 Tracker',
        description: 'Rastreo de huella de carbono digital con reportes de impacto ambiental.',
        icon: BarChart3,
      },
      {
        name: 'Security Sentry',
        description: 'Monitoreo de seguridad en tiempo real con detección de anomalías.',
        icon: Shield,
      },
    ],
  },
  {
    category: 'Orquestación Multi-Agente',
    items: [
      {
        name: 'Swarm Intelligence',
        description: 'Agentes especializados que colaboran para resolver tareas complejas.',
        icon: Bot,
      },
      {
        name: 'CurfewAgent',
        description: 'Agente especializado en gestión de horarios y limites de tiempo.',
        icon: Clock,
      },
      {
        name: 'Co2Agent',
        description: 'Agente de optimización energética y cálculo de impacto ambiental.',
        icon: BarChart3,
      },
      {
        name: 'SecurityAgent',
        description: 'Agente de seguridad que monitorea y responde a amenazas.',
        icon: Shield,
      },
      {
        name: 'RelayAgent',
        description: 'Agente de coordinación para comunicación entre componentes.',
        icon: GitBranch,
      },
    ],
  },
  {
    category: 'Experiencia de Usuario',
    items: [
      {
        name: 'Notificaciones inteligentes',
        description: 'Alertas contextuales basadas en patrones de uso y comportamiento.',
        icon: Bell,
      },
      {
        name: 'Multi-plataforma',
        description: 'Web, agente Windows y CLI - todo sincronizado. Mobile y chat en roadmap.',
        icon: Smartphone,
      },
      {
        name: 'Gestión multi-usuario',
        description: 'Gestión multi-usuario con roles granulares para equipos y organizaciones.',
        icon: Users,
      },
      {
        name: 'UI/UX premium',
        description:
          'Interfaz cuidada con tema oscuro, microinteracciones y accesibilidad WCAG AA.',
        icon: Zap,
      },
    ],
  },
] as const;

export function PlatformFeatures() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      {/* Subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Zap className="w-3 h-3 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Características
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            Lo que hace único a ByeBut
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            Local-first, soberanía de datos, 5 superpoderes Rust y orquestación multi-agente. Todo
            construido con excelencia técnica y pensando en tu privacidad.
          </p>
        </div>

        {/* Features by category */}
        <div className="space-y-12">
          {FEATURES.map((category) => (
            <div key={category.category}>
              <h3 className="font-display text-xl font-bold text-zinc-200 mb-6 flex items-center gap-2">
                <span className="w-1 h-6 bg-emerald-500 rounded-full shadow-lg shadow-emerald-500/50" />
                {category.category}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {category.items.map((feature) => {
                  const IconComponent = feature.icon;
                  return (
                    <div
                      key={feature.name}
                      className="group relative rounded-lg border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm p-5 hover:border-emerald-500/60 hover:bg-zinc-900/50 transition-all duration-300 hover:-translate-y-1"
                    >
                      <div className="w-10 h-10 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center mb-3 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300 shadow-lg">
                        <IconComponent className="w-5 h-5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                      </div>
                      <h4 className="font-display text-sm font-bold text-zinc-50 mb-1.5 group-hover:text-emerald-300 transition-colors">
                        {feature.name}
                      </h4>
                      <p className="text-xs text-zinc-500 leading-relaxed">{feature.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
