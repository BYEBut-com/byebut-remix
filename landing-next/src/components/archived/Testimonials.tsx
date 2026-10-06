// LEGACY / UNUSED — no importar en pages; candidato a archive

import { ScrollReveal } from '@/components/ui/ScrollReveal';

const testimonials = [
  {
    quote:
      'Instalamos el agente de ByeBut en las 150 laptops de nuestra flota corporativa. Redujimos el multitasking improductivo en horario laboral y, lo más importante, el equipo agradece que la laptop corporativa se bloquee de verdad al terminar la jornada, protegiendo su tiempo libre.',
    author: 'Andrés M.',
    role: 'Gerente de Infraestructura IT',
    org: 'Corporativo de Servicios',
    location: 'Montevideo, Uruguay',
    initials: 'AM',
    color: 'from-blue-600 to-indigo-600',
    contextIcon: '🏢',
    contextLabel: 'Empresa',
  },
  {
    quote:
      "Gestionamos más de 300 Chromebooks en las aulas. ByeBut nos permite activar el 'Modo Clase' de forma masiva, asegurando que los alumnos usen las herramientas educativas asignadas y no se distraigan con pestañas o juegos ajenos al estudio.",
    author: 'Laura S.',
    role: 'Coordinadora TIC',
    org: 'Colegio Internacional',
    location: 'Córdoba, Argentina',
    initials: 'LS',
    color: 'from-emerald-500 to-teal-500',
    contextIcon: '🎓',
    contextLabel: 'Educación',
  },
  {
    quote:
      'Probamos ByeBut en casa porque sabíamos que se usaba en empresas serias. Nos cambió la dinámica: los chicos entienden los límites sin sentir que los espiamos, y las cenas familiares volvieron a ser un momento de conversación real.',
    author: 'Mariana R.',
    role: 'Madre de 2 adolescentes',
    org: 'Hogar y Familia',
    location: 'Santiago, Chile',
    initials: 'MR',
    color: 'from-orange-500 to-pink-500',
    contextIcon: '🏠',
    contextLabel: 'Familia',
  },
  {
    quote:
      'Trabajando en remoto para clientes internacionales, la jornada nunca terminaba. ByeBut me dio una estructura automática de cierre de jornada y sesiones de deep work que duplicaron mi concentración sin terminar agotado.',
    author: 'Carlos P.',
    role: 'Desarrollador Senior Remoto',
    org: 'Profesional Independiente',
    location: 'Bogotá, Colombia',
    initials: 'CP',
    color: 'from-purple-500 to-violet-500',
    contextIcon: '✨',
    contextLabel: 'Profesional',
  },
];

export function Testimonials() {
  return (
    <section className="py-24 bg-slate-50 relative overflow-hidden">
      <div className="max-w-6xl mx-auto px-5 relative z-10">
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              CASOS DE ÉXITO REALES
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Resultados en empresas, aulas y hogares
            </h2>
            <p className="text-lg text-slate-500">
              Líderes de tecnología, docentes, profesionales y familias comparten su experiencia con
              ByeBut.
            </p>
          </ScrollReveal>
        </div>

        {/* Testimonials Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {testimonials.map(
            (
              { quote, author, role, org, location, initials, color, contextIcon, contextLabel },
              idx
            ) => (
              <ScrollReveal key={author} direction="up" delay={idx * 80} className="h-full">
                <figure className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 h-full flex flex-col justify-between">
                  {/* Context badge */}
                  <div className="flex items-center gap-2 mb-4">
                    <span className="text-base" role="img" aria-label={contextLabel}>
                      {contextIcon}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      {contextLabel}
                    </span>
                  </div>

                  {/* Quote details */}
                  <div>
                    {/* Star Rating */}
                    <div className="flex gap-1 mb-4" aria-label="Calificación de 5 estrellas">
                      {[...Array(5)].map((_, i) => (
                        <svg
                          key={i}
                          viewBox="0 0 20 20"
                          fill="currentColor"
                          className="w-3.5 h-3.5 text-amber-400"
                          aria-hidden="true"
                        >
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                      ))}
                    </div>

                    <blockquote className="text-slate-600 text-xs sm:text-sm italic leading-relaxed mb-6">
                      &ldquo;{quote}&rdquo;
                    </blockquote>
                  </div>

                  {/* Author Info */}
                  <figcaption className="flex items-center gap-3 border-t border-slate-100 pt-5">
                    <div
                      className={`w-9 h-9 rounded-2xl bg-gradient-to-br ${color} text-white font-bold text-xs flex items-center justify-center shadow-md select-none shrink-0`}
                    >
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 text-xs truncate">{author}</div>
                      <div className="text-slate-500 text-[11px] font-medium truncate">{role}</div>
                      <div className="text-slate-400 text-[10px]">{location}</div>
                    </div>
                  </figcaption>
                </figure>
              </ScrollReveal>
            )
          )}
        </div>
      </div>
    </section>
  );
}
