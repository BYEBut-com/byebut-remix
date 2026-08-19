"use client";

import { Button } from "@/components/ui";
import { ScrollReveal } from "@/components/ui";

export function Sustainability() {
  return (
    <section className="py-24 bg-gradient-to-b from-slate-50 to-emerald-50 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-[20%] left-[5%] w-[400px] h-[400px] bg-emerald-500/5 rounded-full blur-[120px]" />
      <div className="absolute bottom-[20%] right-[5%] w-[350px] h-[350px] bg-blue-500/5 rounded-full blur-[100px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <ScrollReveal direction="up">
            <span className="text-emerald-600 font-extrabold uppercase tracking-wider text-xs bg-emerald-50 px-3 py-1.5 rounded-md">
              Sustentabilidad Digital
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Tu impacto ambiental, en tiempo real
            </h2>
            <p className="text-lg text-slate-600">
              Cada hora de pantalla consume energía. ByeBut mide tu huella digital y te ayuda a reducirla con gamificación y conciencia real.
            </p>
          </ScrollReveal>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-16">
          {[
            {
              icon: "⚡",
              value: "2.5 kg",
              label: "CO₂ ahorrado por mes",
              description: "Equivalente a plantar 1 árbol",
              color: "emerald"
            },
            {
              icon: "💡",
              value: "15 kWh",
              label: "Energía ahorrada",
              description: "Suficiente para iluminar 1 casa por semana",
              color: "blue"
            },
            {
              icon: "🌱",
              value: "100+",
              label: "Árboles virtuales",
              description: "Comunidad plantando juntos",
              color: "green"
            }
          ].map((metric, idx) => (
            <ScrollReveal
              key={idx}
              direction="up"
              delay={idx * 100}
            >
              <div className="bg-white rounded-2xl p-8 shadow-lg border border-slate-100 hover:shadow-xl transition-shadow">
                <div className="text-5xl mb-4">{metric.icon}</div>
                <div className="text-3xl font-black text-slate-900 mb-2">{metric.value}</div>
                <div className="text-sm font-semibold text-slate-600 mb-3">{metric.label}</div>
                <div className="text-xs text-slate-500">{metric.description}</div>
              </div>
            </ScrollReveal>
          ))}
        </div>

        {/* How it works */}
        <ScrollReveal direction="up" delay={400}>
          <div className="max-w-4xl mx-auto">
            <div className="bg-white rounded-2xl p-8 shadow-lg border border-slate-100">
            <h3 className="text-2xl font-bold text-slate-900 mb-6 text-center">
              ¿Cómo funciona?
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  step: "1",
                  title: "Mide tu uso",
                  description: "ByeBut rastrea tu tiempo de pantalla y calcula tu huella de CO₂ en tiempo real"
                },
                {
                  step: "2",
                  title: "Reduce impacto",
                  description: "Gamificación y retos te motivan a reducir horas de pantalla diarias"
                },
                {
                  step: "3",
                  title: "Planta árboles",
                  description: "Tus ahorros se convierten en árboles reales plantados por nuestros partners"
                }
              ].map((item, idx) => (
                <div key={idx} className="text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 font-bold flex items-center justify-center text-lg mx-auto mb-4">
                    {item.step}
                  </div>
                  <h4 className="font-bold text-slate-900 mb-2">{item.title}</h4>
                  <p className="text-sm text-slate-600">{item.description}</p>
                </div>
              ))}
            </div>
            </div>
          </div>
        </ScrollReveal>

        {/* CTA */}
        <ScrollReveal direction="up" delay={500}>
          <div className="text-center mt-12">
            <Button variant="glow" size="lg">
              Calcular mi huella digital
            </Button>
            <p className="text-sm text-slate-500 mt-4">
              Gratis • Sin compromiso • Resultados instantáneos
            </p>
          </div>
        </ScrollReveal>

      </div>
    </section>
  );
}
