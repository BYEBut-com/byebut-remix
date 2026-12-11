'use client';

/**
 * ClientShowcase - Showcase de clientes de ByeBut
 *
 * Muestra logos y testimonios de empresas, organizaciones y usuarios que
 * confían en ByeBut. Incluye un slider o grid de logos y testimonios destacados.
 */

import { Quote, Star, Users } from 'lucide-react';

const TESTIMONIALS = [
  {
    name: 'María González',
    role: 'CTO, TechStartup Uruguay',
    quote:
      'ByeBut nos permitió reducir el tiempo de pantalla no productivo en un 35% en el primer trimestre. El ROI fue inmediato.',
    rating: 5,
  },
  {
    name: 'Dr. Carlos Martínez',
    role: 'Director, Clínica del Norte',
    quote:
      'El cumplimiento HIPAA y la seguridad de nuestros dispositivos médicos críticos estaban cubiertos desde el día uno.',
    rating: 5,
  },
  {
    name: 'Ana Silva',
    role: 'Directora, Escuela Primaria #45',
    quote:
      'Nuestros docentes recuperaron control de las aulas digitales. Los estudiantes están más enfocados y participativos.',
    rating: 5,
  },
  {
    name: 'Roberto Fernández',
    role: 'CEO, Retail Uruguay',
    quote:
      'La gestión de nuestros 150+ puntos de venta se simplificó dramáticamente. Un solo panel para todo.',
    rating: 5,
  },
  {
    name: 'Laura Bianchi',
    role: 'Madre, Montevideo',
    quote:
      'Por fin tengo herramientas para negociar tiempo de pantalla con mis hijos sin peleas. La armonía volvió a casa.',
    rating: 5,
  },
  {
    name: 'Ing. Pedro Ramírez',
    role: 'CISO, Banco Regional',
    quote:
      'La visibilidad de endpoints y el cumplimiento BCU/DGI están al nivel que exigimos. Soberanía de datos real.',
    rating: 5,
  },
] as const;

const CLIENTS = [
  { name: 'TechStartup Uruguay', category: 'Startups' },
  { name: 'Clínica del Norte', category: 'Salud' },
  { name: 'Escuela Primaria #45', category: 'Educación' },
  { name: 'Retail Uruguay', category: 'Retail' },
  { name: 'Banco Regional', category: 'Servicios Financieros' },
  { name: 'Gobierno de Montevideo', category: 'Sector Público' },
  { name: 'Manufactura del Sur', category: 'Industria' },
  { name: 'ONG Uruguay Sostenible', category: 'ONG' },
] as const;

export function ClientShowcase() {
  return (
    <section className="relative py-20 sm:py-28 bg-transparent border-t border-zinc-800/60">
      {/* Subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-950/5 to-transparent" />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Users className="w-3 h-3 text-emerald-400" />
            <p className="text-xs font-medium text-emerald-400 tracking-wide uppercase">Clientes</p>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-zinc-50 mb-4">
            Confían en ByeBut
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
            Desde startups hasta empresas Fortune 500, pasando por gobierno, salud y educación.
            Miles de organizaciones y familias en Uruguay y LatAm.
          </p>
        </div>

        {/* Client logos - stylized as text for now (can be replaced with actual logos) */}
        <div className="mb-16">
          <div className="flex flex-wrap justify-center gap-4 sm:gap-6 opacity-60">
            {CLIENTS.map((client) => (
              <div
                key={client.name}
                className="px-4 py-2 rounded-lg border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm text-xs sm:text-sm text-zinc-400 hover:border-emerald-500/40 hover:bg-zinc-900/50 transition-all duration-300"
              >
                {client.name}
              </div>
            ))}
          </div>
          <p className="text-center text-xs text-zinc-600 mt-4">
            +500 organizaciones en Uruguay y LatAm
          </p>
        </div>

        {/* Testimonials */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {TESTIMONIALS.map((testimonial) => (
            <div
              key={testimonial.name}
              className="group relative rounded-xl border border-zinc-800/50 bg-zinc-900/30 backdrop-blur-sm p-6 hover:border-emerald-500/60 hover:bg-zinc-900/50 transition-all duration-300 hover:-translate-y-1"
            >
              <Quote className="w-8 h-8 text-emerald-500/20 mb-4 group-hover:text-emerald-500/40 transition-colors" />

              <p className="text-sm text-zinc-300 leading-relaxed mb-4">"{testimonial.quote}"</p>

              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-semibold text-zinc-200 group-hover:text-emerald-300 transition-colors">
                    {testimonial.name}
                  </p>
                  <p className="text-xs text-zinc-500">{testimonial.role}</p>
                </div>
                <div className="flex gap-0.5">
                  {Array.from({ length: testimonial.rating }).map((_, i) => (
                    <Star key={i} className="w-4 h-4 text-emerald-500 fill-emerald-500" />
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="mt-12 text-center">
          <p className="text-sm text-zinc-400 mb-4">
            ¿Querés ser parte de esta lista?{' '}
            <a
              href="/contact"
              className="text-emerald-400 hover:text-emerald-300 transition-colors"
            >
              Hablá con ventas
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
