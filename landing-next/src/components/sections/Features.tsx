import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { DigitalWellbeingIcon } from "@/components/ui/DigitalWellbeingIcon";

const features = [
  {
    icon: <DigitalWellbeingIcon size={52} />,
    title: "Bienestar Digital",
    bullets: [
      { label: "Curfew dinámico", desc: "Ajusta horarios según el contexto real (días lectivos, fines de semana, vacaciones)." },
      { label: "Límites por app", desc: "Gestión granular de tiempos de uso sin bloquear todo el dispositivo." },
    ],
    badge: "Exclusivo",
    badgeColor: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-12 h-12 text-blue-500" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 002 2h2a2 2 0 002-2z" />
      </svg>
    ),
    title: "Foco & Productividad",
    bullets: [
      { label: "Medición de calidad", desc: "Monitorea cómo y en qué se usa el tiempo, no solo los minutos totales." },
      { label: "Hábitos positivos", desc: "Gamificación de metas (lectura, estudio, deporte, descanso)." },
    ],
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-12 h-12 text-amber-500" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-12.728l.707.707m12.728 12.728l.707.707M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    title: "Huella Ecológica",
    bullets: [
      { label: "CO₂ digital tracking", desc: "Calcula en tiempo real el impacto ambiental de las horas de pantalla." },
      { label: "Desafíos ecológicos", desc: "Cumple retos familiares para reducir la huella de carbono digital." },
    ],
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-12 h-12 text-violet-500" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
      </svg>
    ),
    title: "Sincronización Segura",
    bullets: [
      { label: "Cifrado E2E", desc: "Encriptación de nivel militar entre dispositivos (disponible Q4 2026)." },
      { label: "Backup 100% Local", desc: "Exportá todos tus datos en cualquier momento sin ataduras." },
    ],
  },
];

export function Features() {
  return (
    <section id="features" className="py-24 bg-slate-50 relative overflow-hidden">
      {/* Background shape */}
      <div className="absolute bottom-0 right-0 w-[450px] h-[450px] bg-indigo-500/5 rounded-full blur-[120px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-20">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Herramientas de Siguiente Generación
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4 leading-tight">
              Todo lo que necesitás,
              <br />
              sin comprometer la privacidad
            </h2>
            <p className="text-lg text-slate-500">
              Monitorea con respeto. Acompaña el crecimiento de tus hijos promoviendo hábitos saludables y el cuidado del planeta.
            </p>
          </ScrollReveal>
        </div>

        {/* Feature Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {features.map(({ icon, title, bullets, badge, badgeColor }, idx) => (
            <ScrollReveal
              key={title}
              direction="up"
              delay={idx * 100}
              className="h-full"
            >
              <article className="bg-white p-8 rounded-2xl border border-slate-100 shadow-sm hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 h-full flex flex-col relative shimmer-effect">
                {badge && (
                  <span className={`absolute top-4 right-4 px-2 py-0.5 rounded-full text-2xs font-extrabold border ${badgeColor}`}>
                    {badge}
                  </span>
                )}
                
                {/* Icon wrapper */}
                <div className="mb-6 inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-slate-50">
                  {icon}
                </div>

                <h3 className="text-xl font-bold text-slate-800 mb-5">{title}</h3>
                
                <div className="space-y-4 mt-auto">
                  {bullets.map(({ label, desc }) => (
                    <div key={label} className="text-sm">
                      <strong className="text-slate-700 block mb-1">{label}</strong>
                      <p className="text-slate-500 leading-relaxed text-xs">{desc}</p>
                    </div>
                  ))}
                </div>
              </article>
            </ScrollReveal>
          ))}
        </div>

      </div>
    </section>
  );
}
