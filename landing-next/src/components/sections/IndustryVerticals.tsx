'use client';

/**
 * IndustryVerticals - Verticales de industria de ByeBut
 *
 * Equivalente a "Industry verticals" de Devin (Enterprise, Healthcare, Financial
 * services, Gaming, Public sector), adaptado al contexto Uruguay/LatAm y
 * regulaciones locales (BCU, DGI, Agesic).
 */

import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  HeartPulse,
  Landmark,
  Gamepad2,
  Building,
  Store,
  GraduationCap,
  Factory,
  Leaf,
} from 'lucide-react';

const VERTICALS = [
  {
    id: 'enterprise',
    name: 'Empresas',
    icon: Building2,
    description: 'Productividad corporativa, bienestar laboral y cumplimiento de normativas.',
    features: [
      'Políticas de uso de dispositivos',
      'Reportes de productividad',
      'Integración SSO',
      'Auditoría de actividad',
    ],
    link: '/dashboard/enterprise',
    linkText: 'Solución para empresas',
  },
  {
    id: 'healthcare',
    name: 'Salud',
    icon: HeartPulse,
    description:
      'Gestión de dispositivos médicos, cumplimiento HIPAA y bienestar de profesionales.',
    features: [
      'Control de equipos médicos',
      'Gestión de accesos',
      'Reportes de bienestar',
      'Integración HIS',
    ],
    link: '/dashboard/healthcare',
    linkText: 'Solución para salud',
  },
  {
    id: 'financial-services',
    name: 'Servicios Financieros',
    icon: Landmark,
    description: 'Cumplimiento BCU, seguridad de endpoints y monitoreo de transacciones.',
    features: [
      'Compliance BCU/DGI',
      'Seguridad de terminales',
      'Logs de actividad',
      'Alertas de fraude',
    ],
    link: '/dashboard/fintech',
    linkText: 'Solución fintech',
  },
  {
    id: 'gaming',
    name: 'Gaming Responsable',
    icon: Gamepad2,
    description: 'Control de tiempo de juego, límites de gasto y herramientas de autoexclusión.',
    features: [
      'Límites de tiempo de juego',
      'Control de gastos',
      'Autoexclusión voluntaria',
      'Reportes de juego',
    ],
    link: '/dashboard/eco-timing',
    linkText: 'Solución gaming',
  },
  {
    id: 'public-sector',
    name: 'Sector Público',
    icon: Building,
    description: 'Cumplimiento Agesic, seguridad de datos gubernamentales y transparencia.',
    features: [
      'Compliance Agesic',
      'Seguridad de datos',
      'Transparencia de accesos',
      'Integración con sistemas públicos',
    ],
    link: '/dashboard/government',
    linkText: 'Solución gobierno',
  },
  {
    id: 'retail',
    name: 'Retail',
    icon: Store,
    description: 'Gestión de puntos de venta, control de dispositivos y optimización de personal.',
    features: [
      'Control de POS',
      'Gestión de tablets',
      'Optimización de turnos',
      'Reportes de actividad',
    ],
    link: '/dashboard/retail',
    linkText: 'Solución retail',
  },
  {
    id: 'education',
    name: 'Educación',
    icon: GraduationCap,
    description: 'Gestión de dispositivos escolares, control de aula y reportes de participación.',
    features: [
      'Gestión de Chromebooks/tablets',
      'Control de aula',
      'Reportes de uso',
      'Filtros de contenido',
    ],
    link: '/dashboard/school',
    linkText: 'Solución educación',
  },
  {
    id: 'manufacturing',
    name: 'Manufactura',
    icon: Factory,
    description: 'Control de terminales industriales, seguridad IoT y optimización de líneas.',
    features: [
      'Control de terminales',
      'Seguridad IoT',
      'Optimización de líneas',
      'Reportes de eficiencia',
    ],
    link: '/dashboard/manufacturing',
    linkText: 'Solución manufactura',
  },
  {
    id: 'esg',
    name: 'ESG y Sostenibilidad',
    icon: Leaf,
    description: 'Medición de huella de carbono digital, reportes de impacto y certificaciones.',
    features: [
      'Huella de carbono digital',
      'Reportes ESG',
      'Certificaciones verificables',
      'Optimización energética',
    ],
    link: '/dashboard/esg',
    linkText: 'Solución ESG',
  },
] as const;

export function IndustryVerticals() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      {/* Subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Building2 className="w-3 h-3 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Verticales de Industria
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            Soluciones para cada sector
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            Desde empresas hasta gobierno, pasando por salud, educación y retail. ByeBut se adapta a
            las regulaciones locales (BCU, DGI, Agesic) y a las necesidades específicas de cada
            vertical.
          </p>
        </div>

        {/* Verticals grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {VERTICALS.map((vertical) => {
            const IconComponent = vertical.icon;
            return (
              <div
                key={vertical.id}
                className="group relative rounded-xl border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm p-5 hover:border-emerald-500/60 hover:bg-zinc-900/50 transition-all duration-300 hover:-translate-y-1"
              >
                {/* Icon */}
                <div className="w-11 h-11 rounded-lg bg-zinc-950/60 border border-zinc-800/80 flex items-center justify-center mb-3 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 transition-all duration-300 shadow-lg">
                  <IconComponent className="w-5.5 h-5.5 text-zinc-400 group-hover:text-emerald-400 transition-colors" />
                </div>

                {/* Content */}
                <h3 className="font-display text-base font-bold text-zinc-50 mb-1.5 group-hover:text-emerald-300 transition-colors">
                  {vertical.name}
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed mb-3">{vertical.description}</p>

                {/* Features */}
                <ul className="space-y-1 mb-3">
                  {vertical.features.slice(0, 2).map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-1.5 text-[11px] text-zinc-500"
                    >
                      <span className="w-1 h-1 rounded-full bg-emerald-500 mt-1 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                  {vertical.features.length > 2 && (
                    <li className="text-[11px] text-zinc-600">
                      +{vertical.features.length - 2} más
                    </li>
                  )}
                </ul>

                {/* CTA */}
                <Link
                  href={vertical.link}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 group-hover:translate-x-1 transition-transform"
                >
                  <span>{vertical.linkText}</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
