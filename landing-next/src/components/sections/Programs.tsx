'use client';

/**
 * Programs - Programas especiales de ByeBut
 *
 * Equivalente a "Programs" de Devin (AI Productivity Guarantee, Devin for
 * Startups, Partnerships), adaptado al contexto Uruguay/LatAm.
 */

import Link from 'next/link';
import { ArrowRight, ShieldCheck, Rocket, Handshake, Zap, Award, Users } from 'lucide-react';

const PROGRAMS = [
  {
    id: 'productivity-guarantee',
    name: 'Garantía de Productividad',
    icon: ShieldCheck,
    tagline: 'ROI garantizado o devolvemos tu dinero',
    description:
      'Si no medís una mejora del 20% en productividad o bienestar digital en los primeros 90 días, te devolvemos el 100% de tu inversión. Sin preguntas.',
    features: [
      'Métricas baseline y post-implementación',
      'Reportes de impacto verificables',
      'Soporte dedicado de onboarding',
      'Ajustes de configuración optimizados',
    ],
    cta: 'Solicitar garantía',
    ctaHref: '/guarantee',
    highlight: true,
  },
  {
    id: 'startups',
    name: 'ByeBut para Startups',
    icon: Rocket,
    tagline: 'Descuento especial para startups en etapa temprana',
    description:
      'Programa exclusivo para startups con menos de 50 empleados. Accedé a ByeBut Enterprise con hasta 70% de descuento durante el primer año.',
    features: [
      'Hasta 70% OFF en el primer año',
      'Onboarding prioritario',
      'Créditos de consultoría incluidos',
      'Integración con herramientas startup-friendly',
    ],
    cta: 'Aplicar al programa',
    ctaHref: '/startups',
    highlight: false,
  },
  {
    id: 'partnerships',
    name: 'Programa de Partners',
    icon: Handshake,
    tagline: 'Creá together con nosotros',
    description:
      'Convertite en partner de ByeBut y generá revenue recurrente. Referrals, integraciones y soluciones white-label para tu clientela.',
    features: [
      'Comisión recurrente del 20-30%',
      'Materiales de marketing co-branded',
      'Capacitación técnica certificada',
      'Soporte dedicado de partner success',
    ],
    cta: 'Unirse como partner',
    ctaHref: '/partners',
    highlight: false,
  },
  {
    id: 'nonprofit',
    name: 'ByeBut para ONGs',
    icon: Users,
    tagline: 'Acceso gratuito para organizaciones sin fines de lucro',
    description:
      'Apoyamos a organizaciones que trabajan por el bien social. Licencias gratuitas para ONGs con recursos limitados.',
    features: [
      'Licencia gratuita hasta 100 usuarios',
      'Mismo nivel de funcionalidad Enterprise',
      'Soporte por email dedicado',
      'Materiales de capacitación incluidos',
    ],
    cta: 'Solicitar acceso ONG',
    ctaHref: '/nonprofit',
    highlight: false,
  },
  {
    id: 'innovation-lab',
    name: 'ByeBut Innovation Lab',
    icon: Zap,
    tagline: 'Beta access a features experimentales',
    description:
      'Accedé antes que nadie a nuevas funcionalidades, participá en diseño de producto y influí en el roadmap de ByeBut.',
    features: [
      'Early access a features en beta',
      'Sesiones de co-creación con producto',
      'Descuento exclusivo en lanzamientos',
      'Badge de Innovation Partner',
    ],
    cta: 'Unirse al Innovation Lab',
    ctaHref: '/innovation-lab',
    highlight: false,
  },
  {
    id: 'certification',
    name: 'Certificación ByeBut',
    icon: Award,
    tagline: 'Certificá tu expertise en bienestar digital',
    description:
      'Programa de certificación para consultores, implementadores y equipos internos. Demostrá tu conocimiento con credenciales verificables.',
    features: [
      'Curso oficial de 40 horas',
      'Examen de certificación',
      'Credencial verificable por 2 años',
      'Acceso a comunidad de certificados',
    ],
    cta: 'Ver programa de certificación',
    ctaHref: '/certification',
    highlight: false,
  },
] as const;

export function Programs() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      {/* Subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Rocket className="w-3 h-3 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">
              Programas Especiales
            </p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            ByeBut para cada etapa de tu viaje
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            Desde garantías de ROI hasta programas para startups, ONGs y partners. Encontrá el
            programa que mejor se adapte a tus necesidades.
          </p>
        </div>

        {/* Programs grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {PROGRAMS.map((program) => {
            const IconComponent = program.icon;
            return (
              <div
                key={program.id}
                className={`group relative rounded-xl border p-6 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 ${
                  program.highlight
                    ? 'border-emerald-500/60 bg-emerald-500/5 hover:bg-emerald-500/10 shadow-lg shadow-emerald-500/10'
                    : 'border-zinc-800/50 bg-zinc-900/30 hover:border-emerald-500/60 hover:bg-zinc-900/50'
                }`}
              >
                {/* Badge for highlighted */}
                {program.highlight && (
                  <div className="absolute -top-3 right-4">
                    <span className="px-3 py-1 rounded-full text-[10px] font-semibold text-zinc-950 bg-emerald-400 shadow-lg">
                      Destacado
                    </span>
                  </div>
                )}

                {/* Icon */}
                <div
                  className={`w-12 h-12 rounded-lg border flex items-center justify-center mb-4 transition-all duration-300 shadow-lg ${
                    program.highlight
                      ? 'bg-emerald-500/20 border-emerald-500/40'
                      : 'bg-zinc-950/60 border-zinc-800/80 group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10'
                  }`}
                >
                  <IconComponent
                    className={`w-6 h-6 transition-colors ${
                      program.highlight
                        ? 'text-emerald-400'
                        : 'text-zinc-400 group-hover:text-emerald-400'
                    }`}
                  />
                </div>

                {/* Content */}
                <h3
                  className={`font-display text-lg font-bold mb-1.5 transition-colors ${
                    program.highlight ? 'text-zinc-50' : 'text-zinc-50 group-hover:text-emerald-300'
                  }`}
                >
                  {program.name}
                </h3>
                <p
                  className={`text-xs font-medium mb-2 ${
                    program.highlight ? 'text-emerald-400' : 'text-zinc-500'
                  }`}
                >
                  {program.tagline}
                </p>
                <p className="text-sm text-zinc-400 leading-relaxed mb-4">{program.description}</p>

                {/* Features */}
                <ul className="space-y-1.5 mb-4">
                  {program.features.slice(0, 3).map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-xs text-zinc-500">
                      <span className="w-1 h-1 rounded-full bg-emerald-500 mt-1.5 flex-shrink-0" />
                      <span>{feature}</span>
                    </li>
                  ))}
                  {program.features.length > 3 && (
                    <li className="text-xs text-zinc-600">+{program.features.length - 3} más</li>
                  )}
                </ul>

                {/* CTA */}
                <Link
                  href={program.ctaHref}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 group-hover:translate-x-1 transition-transform"
                >
                  <span>{program.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
