import Link from 'next/link';
import { ArrowRight, Leaf } from 'lucide-react';

const SEGMENTS = [
  {
    href: '/signup?plan=trial-14',
    label: 'Empezar gratis',
    description: '14 días para probar el sistema, sin tarjeta.',
    primary: true,
  },
  {
    href: '/schools',
    label: 'Ver cómo funciona',
    description: 'Conocé impacto, hábitos y modos de privacidad.',
    primary: false,
  },
  {
    href: '/contact',
    label: 'Hablar con el equipo',
    description: 'Diseñemos el modo correcto para tu organización.',
    primary: false,
  },
];

export function CTAPremium() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#0D1117] via-[#111820] to-[#18231F] py-14 sm:py-18">
      {/* Glows */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] bg-[#1A5F1A]/12 rounded-full blur-[180px]" />
      </div>

      <div className="relative max-w-4xl mx-auto px-5 sm:px-8 text-center">

        {/* Eyebrow */}
        <div className="inline-flex items-center gap-2 bg-[#1A5F1A]/15 border border-[#238636]/30 rounded-full px-4 py-1.5 mb-8">
          <Leaf className="w-3.5 h-3.5 text-[#10B981]" />
          <span className="text-[#10B981] text-xs font-semibold">Empezá hoy</span>
        </div>

        {/* Headline */}
        <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-5 leading-tight">
          Recuperá atención.<br />
          <span className="text-[#10B981]">Sostené lo que importa.</span>
        </h2>

        <p className="text-white/50 text-base sm:text-lg max-w-xl mx-auto mb-14 leading-relaxed">
          Elegí cómo querés empezar. Todo incluye hábitos medibles, Brotes para menores y soporte en español.
        </p>

        {/* Opciones de inicio */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto mb-12">
          {SEGMENTS.map((seg) => (
            <Link
              key={seg.href}
              href={seg.href}
              className={`group rounded-2xl p-6 text-left transition-all duration-150 ease-out hover:-translate-y-1 ${
                seg.primary
                  ? 'bg-[#1A5F1A] hover:bg-[#238636] shadow-xl shadow-[#1A5F1A]/25'
                  : 'bg-white/6 border border-white/10 hover:bg-white/10 hover:border-white/20'
              }`}
            >
              <h3 className="text-white font-bold text-base mb-2">{seg.label}</h3>
              <p className="text-white/55 text-sm leading-snug mb-4">{seg.description}</p>
              <div className="flex items-center gap-1.5 text-white/70 text-sm font-medium group-hover:text-white transition-colors">
                Comenzar
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          ))}
        </div>

        {/* Garantías finales — línea única, discreta */}
        <div className="flex flex-wrap justify-center gap-x-8 gap-y-2 text-xs text-white/30">
          <span>Sin tarjeta de crédito</span>
          <span>Cancelación inmediata</span>
          <span>COPPA · GDPR · LGPD</span>
          <span>Soporte en español</span>
        </div>

      </div>
    </section>
  );
}
