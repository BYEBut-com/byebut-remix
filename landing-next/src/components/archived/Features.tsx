import { ScrollReveal } from '@/components/ui/ScrollReveal';
import { Cloud, ShieldCheck } from 'lucide-react';

const features = [
  {
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="w-10 h-10 text-blue-500"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
        />
      </svg>
    ),
    title: 'Modos de Foco Guiado',
    bullets: [
      {
        label: 'Ventanas de atención plena',
        desc: 'Define bloques de deep work donde las distracciones se silencian para reuniones, clases y trabajo analítico.',
      },
      {
        label: 'Adaptado a cada entorno',
        desc: 'Una empresa, una escuela y un hogar tienen dinámicas distintas. ByeBut se amolda a tus horarios.',
      },
    ],
    badge: '⭐ Social proof corporativo',
    badgeColor: 'bg-blue-50 text-blue-600 border-blue-200',
    accent: 'blue',
  },
  {
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="w-10 h-10 text-emerald-500"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    ),
    title: 'Desconexión y Horarios',
    bullets: [
      {
        label: 'Límites claros post-jornada',
        desc: 'Protege el descanso real al finalizar el día de trabajo en laptops corporativas o dispositivos familiares.',
      },
      {
        label: 'Sin imposición, por acuerdo',
        desc: 'Los hábitos sostenibles nacen de acuerdos compartidos y respeto a los tiempos de descanso.',
      },
    ],
    accent: 'emerald',
  },
  {
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="w-10 h-10 text-purple-500"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
        />
      </svg>
    ),
    title: 'Sincronía & Métricas Colectivas',
    bullets: [
      {
        label: 'Visibilidad sin vigilancia',
        desc: 'Indicadores de bienestar agregado del grupo sin invadir la privacidad individual. Conversación, no espionaje.',
      },
      {
        label: 'Reportes accionables',
        desc: 'Para directivos de empresa, docentes o familias que desean entender y mejorar el ritmo digital conjunto.',
      },
    ],
    accent: 'purple',
  },
  {
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="w-10 h-10 text-violet-500"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
        />
      </svg>
    ),
    title: 'Gamificación & Reconocimiento',
    bullets: [
      {
        label: 'Motivación positiva',
        desc: 'Rachas de constancia, medallas colectivas y puntos de bienestar que convierten los hábitos en logros alcanzables.',
      },
      {
        label: 'Inspiración universal',
        desc: 'Funciona igual de bien para colaboradores, estudiantes o integrantes de una familia.',
      },
    ],
    accent: 'violet',
  },
];

export function Features() {
  return (
    <section id="features" className="py-24 bg-slate-50 relative overflow-hidden">
      {/* Background shape */}
      <div className="absolute bottom-0 right-0 w-[450px] h-[450px] bg-blue-500/5 rounded-full blur-[120px]" />
      <div className="absolute top-0 left-0 w-[350px] h-[350px] bg-emerald-500/5 rounded-full blur-[100px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              BIENESTAR DIGITAL UNIVERSAL
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4 leading-tight">
              Tecnología probada en empresas,
              <br />
              diseñada para cualquier entorno
            </h2>
            <p className="text-lg text-slate-500">
              ByeBut se configura a la medida de tu realidad: corporativa, educativa, familiar o
              personal, sin tecnicismos ni fricción.
            </p>
          </ScrollReveal>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {features.map(({ icon, title, bullets, badge, badgeColor }, idx) => (
            <ScrollReveal key={title} direction="up" delay={idx * 80} className="h-full">
              <article className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 h-full flex flex-col justify-between relative">
                <div>
                  {badge && (
                    <span
                      className={`inline-block mb-4 px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeColor}`}
                    >
                      {badge}
                    </span>
                  )}
                  <div className="mb-4">{icon}</div>
                  <h3 className="text-lg font-bold text-slate-900 mb-3">{title}</h3>
                  <div className="space-y-3">
                    {bullets.map((b) => (
                      <div key={b.label} className="text-xs leading-relaxed text-slate-600">
                        <strong className="text-slate-800 font-semibold block mb-0.5">
                          {b.label}:
                        </strong>
                        <span>{b.desc}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>

        {/* Dual Deployment Callout: Cloud + Local-First */}
        <ScrollReveal direction="up" delay={200}>
          <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-3xl p-6 md:p-8 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl border border-slate-700/60">
            <div className="flex items-center gap-4">
              <div className="p-3.5 rounded-2xl bg-blue-500/20 border border-blue-500/30 text-blue-400 shrink-0">
                <Cloud className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white mb-1">
                  Flexibilidad Total: Cloud o Soberanía de Datos
                </h4>
                <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                  Usa la nube estándar para sincronización rápida y registro en 30 segundos, o
                  despliega en modo <strong>Local-First / On-Premise</strong> para cumplir con
                  regulaciones estrictas de privacidad, colegios y organismos gubernamentales.
                </p>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
              <ShieldCheck className="w-4 h-4" />
              <span>Data Sovereignty Ready</span>
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
