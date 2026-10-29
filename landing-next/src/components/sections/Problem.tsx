import { ScrollReveal } from '@/components/ui/ScrollReveal';

export function Problem() {
  const items = [
    {
      icon: '📱',
      title: 'Actividad de Apps',
      text: 'Qué aplicaciones abren, con qué frecuencia y cuánto tiempo le dedican.',
    },
    {
      icon: '🌐',
      title: 'Navegación e Historial',
      text: 'Qué páginas web visitan, qué buscan en Google y videos que reproducen.',
    },
    {
      icon: '📍',
      title: 'Ubicación en Tiempo Real',
      text: 'Historial completo de GPS que rastrea cada uno de sus movimientos diarios.',
    },
    {
      icon: '💬',
      title: 'Monitoreo Invasivo',
      text: 'Capturas de pantalla silenciosas, lectura de chats y mensajes privados.',
    },
  ];

  return (
    <section id="problema" className="py-24 bg-slate-50 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-1/2 left-[-10%] w-[350px] h-[350px] bg-red-500/5 rounded-full blur-[80px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 items-center">
          {/* Text & List Column */}
          <div className="lg:col-span-7">
            <ScrollReveal direction="left">
              <span className="text-red-500 font-extrabold uppercase tracking-wider text-xs bg-red-50 px-3 py-1.5 rounded-md">
                El modelo tradicional está roto
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-6 leading-tight">
                El peligro oculto del control parental invasivo
              </h2>
              <p className="text-lg text-slate-600 mb-8 leading-relaxed">
                Las aplicaciones de control tradicionales recolectan e intentan descifrar{' '}
                <strong className="text-slate-900 font-bold">absolutamente todo</strong> lo que
                hacen tus hijos, subiendo esa huella digital sensible a servidores en la nube:
              </p>
            </ScrollReveal>

            {/* List with staggered scroll reveals */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {items.map(({ icon, title, text }, i) => (
                <ScrollReveal key={title} direction="up" delay={i * 100} className="h-full">
                  <div className="bg-white p-5 rounded-xl border border-slate-100 hover:border-red-100 shadow-sm hover:shadow-md transition-all duration-300 h-full flex flex-col">
                    <div className="flex items-center gap-3 mb-3">
                      <span className="text-2xl" aria-hidden="true">
                        {icon}
                      </span>
                      <h3 className="font-bold text-slate-800 text-base">{title}</h3>
                    </div>
                    <p className="text-slate-500 text-sm leading-relaxed">{text}</p>
                  </div>
                </ScrollReveal>
              ))}
            </div>

            <ScrollReveal direction="up" delay={400} className="mt-8">
              <div className="p-4 rounded-xl bg-red-50/50 border border-red-100/50 text-slate-700 text-sm flex items-start gap-3">
                <span className="text-red-500 text-base font-bold">⚠️</span>
                <span>
                  <strong>Consecuencia:</strong> Crean una base de datos histórica de la infancia de
                  tu hijo propensa a filtraciones de datos e invasión comercial de privacidad.
                </span>
              </div>
            </ScrollReveal>
          </div>

          {/* Visual Column — Cloud Danger SVG Animation */}
          <div className="lg:col-span-5 flex justify-center">
            <ScrollReveal direction="right" className="relative w-full max-w-sm">
              <div className="bg-white p-10 rounded-2xl border border-slate-100 shadow-xl shadow-slate-200/50 flex flex-col items-center text-center relative overflow-hidden animate-float">
                {/* Red pulse background */}
                <div className="absolute inset-0 bg-gradient-to-b from-red-500/5 to-transparent pointer-events-none" />

                {/* Animated Warning SVG */}
                <svg
                  viewBox="0 0 200 200"
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-44 h-44 drop-shadow-md mb-6"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="cloudGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#EF4444" />
                      <stop offset="100%" stopColor="#B91C1C" />
                    </linearGradient>
                    <filter id="cloudGlow">
                      <feGaussianBlur stdDeviation="3" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* Danger Rays */}
                  <g
                    stroke="#EF4444"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                    opacity="0.4"
                    className="animate-spin-slow origin-center"
                    style={{ transformOrigin: '100px 100px' }}
                  >
                    <line x1="100" y1="100" x2="100" y2="10" />
                    <line x1="100" y1="100" x2="190" y2="100" />
                    <line x1="100" y1="100" x2="100" y2="190" />
                    <line x1="100" y1="100" x2="10" y2="100" />
                    <line x1="100" y1="100" x2="163" y2="37" />
                    <line x1="100" y1="100" x2="37" y2="163" />
                  </g>

                  {/* Red Central Cloud representing Vulnerable Centralized Storage */}
                  <path
                    d="M45 110 A 25 25 0 0 1 70 85 A 35 35 0 0 1 130 80 A 28 28 0 0 1 158 105 A 20 20 0 0 1 155 135 L 45 135 A 20 20 0 0 1 45 110 Z"
                    fill="url(#cloudGrad)"
                    filter="url(#cloudGlow)"
                    className="animate-pulse"
                  />

                  {/* Vulnerable Data Stream lines entering the cloud */}
                  <path
                    d="M70 160 L90 135"
                    stroke="#EF4444"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    opacity="0.8"
                  />
                  <path
                    d="M100 165 L100 135"
                    stroke="#EF4444"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    opacity="0.8"
                  />
                  <path
                    d="M130 160 L110 135"
                    stroke="#EF4444"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    opacity="0.8"
                  />

                  {/* Floating Warning dots */}
                  <circle cx="55" cy="70" r="3" fill="#EF4444" opacity="0.7" />
                  <circle cx="145" cy="65" r="4.5" fill="#EF4444" opacity="0.5" />
                  <circle cx="100" cy="50" r="3.5" fill="#EF4444" opacity="0.8" />

                  {/* Danger triangle in cloud */}
                  <g transform="translate(88, 93)">
                    <polygon points="12,2 22,20 2,20" fill="white" />
                    <rect x="11" y="7" width="2" height="6" fill="#B91C1C" rx="0.5" />
                    <circle cx="12" cy="16" r="1.2" fill="#B91C1C" />
                  </g>
                </svg>

                <h4 className="font-extrabold text-slate-800 text-lg mb-2">
                  Servidores Centralizados
                </h4>
                <p className="text-slate-500 text-xs leading-relaxed">
                  Tus datos privados vulnerables a hackeos, filtraciones y venta de perfiles
                  publicitarios.
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </div>
    </section>
  );
}
