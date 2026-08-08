"use client";

import { ScrollReveal } from "@/components/ui/ScrollReveal";

export function UseCases() {
  const useCases = [
    {
      icon: "👨‍👩‍👧‍👦",
      title: "Familias",
      description: "Control parental inteligente con gamificación. Padres acompañan, no espiar. Hijos ganan recompensas por reducir tiempo de pantalla.",
      features: ["Bloqueo de apps", "Límites diarios", "Gamificación", "Reportes semanales"],
      color: "blue"
    },
    {
      icon: "🏫",
      title: "Escuelas",
      description: "Gestión de aulas y sesiones de clase. Docentes controlan dispositivos durante clases para mejorar concentración.",
      features: ["Gestión de aulas", "Sesiones de clase", "Reportes institucionales", "Enforcement en tiempo real"],
      color: "emerald"
    },
    {
      icon: "🏢",
      title: "Empresas",
      description: "Bienestar digital ESG para empleados. Métricas de productividad, burnout prevention y sustentabilidad digital.",
      features: ["Métricas ESG", "Bienestar digital", "Reportes corporativos", "Integración Slack/Teams"],
      color: "violet"
    }
  ];

  return (
    <section id="use-cases" className="py-24 bg-white relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-[10%] right-[5%] w-[300px] h-[300px] bg-blue-500/5 rounded-full blur-[100px]" />
      <div className="absolute bottom-[10%] left-[5%] w-[350px] h-[350px] bg-violet-500/5 rounded-full blur-[110px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Casos de Uso
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Una plataforma, múltiples aplicaciones
            </h2>
            <p className="text-lg text-slate-600">
              ByeBut se adapta a diferentes contextos con el mismo objetivo: transformación de hábitos digitales y sustentabilidad.
            </p>
          </ScrollReveal>
        </div>

        {/* Use Cases Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {useCases.map((useCase, idx) => (
            <ScrollReveal
              key={idx}
              direction="up"
              delay={idx * 100}
              className={`bg-white rounded-2xl p-8 shadow-lg border ${
                useCase.color === "blue" ? "border-blue-200 hover:border-blue-300" :
                useCase.color === "emerald" ? "border-emerald-200 hover:border-emerald-300" :
                "border-violet-200 hover:border-violet-300"
              } hover:shadow-xl transition-all`}
            >
              <div className="text-5xl mb-4">{useCase.icon}</div>
              <h3 className="text-xl font-bold text-slate-900 mb-3">{useCase.title}</h3>
              <p className="text-sm text-slate-600 mb-6 leading-relaxed">{useCase.description}</p>
              <ul className="space-y-2">
                {useCase.features.map((feature, fIdx) => (
                  <li key={fIdx} className="flex items-center gap-2 text-xs text-slate-700">
                    <span className={`w-1.5 h-1.5 rounded-full ${
                      useCase.color === "blue" ? "bg-blue-500" :
                      useCase.color === "emerald" ? "bg-emerald-500" :
                      "bg-violet-500"
                    }`} />
                    {feature}
                  </li>
                ))}
              </ul>
            </ScrollReveal>
          ))}
        </div>

        {/* Note */}
        <ScrollReveal direction="up" delay={400} className="text-center mt-12">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-100 text-slate-600 text-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Todas las funciones comparten la misma base: gamificación + enforcement técnico + sustentabilidad digital
          </div>
        </ScrollReveal>

      </div>
    </section>
  );
}
