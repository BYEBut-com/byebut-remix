"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { ScrollReveal } from "@/components/ui";
import AuthModal from "@/components/auth/auth-modal";

const freeFeatures = [
  "1 dispositivo móvil",
  "Almacenamiento 100% local",
  "Límites de tiempo básicos",
  "Reportes locales simples",
  "Sin conexión a internet requerida",
];

const familyFeatures = [
  "Hasta 5 dispositivos activos",
  "Sincronización E2E (cifrada)",
  "Curfew dinámico flexible",
  "Monitoreo de hábitos inteligente",
  "Seguimiento de huella CO₂",
  "Soporte prioritario por email",
  "30 días de prueba sin cargo",
];

const institutionalFeatures = [
  "Despliegue on-premise flexible",
  "Dashboards agregados anónimos",
  "Integración SSO / SAML",
  "Capacitación & Onboarding",
  "Acuerdo de SLA personalizado",
  "Soporte técnico 24/7",
  "Análisis avanzado de cohortes",
];

export function Pricing() {
  const [isAnnual, setIsAnnual] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const handleAuthClick = () => {
    setAuthModalOpen(true);
  };

  return (
    <section id="pricing" className="py-24 bg-slate-50 relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute top-[30%] left-[5%] w-[350px] h-[350px] bg-blue-500/5 rounded-full blur-[90px]" />
      <div className="absolute bottom-[20%] right-[5%] w-[400px] h-[400px] bg-violet-500/5 rounded-full blur-[110px]" />

      <div className="max-w-6xl mx-auto px-5 relative z-10">
        
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-12">
          <ScrollReveal direction="up">
            <span className="text-blue-600 font-extrabold uppercase tracking-wider text-xs bg-blue-50 px-3 py-1.5 rounded-md">
              Planes Flexibles
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              Transparente. Sin vender tus datos.
            </h2>
            <p className="text-lg text-slate-500">
              Cobramos un precio justo para <strong className="text-slate-800 font-semibold">no tener que monetizar tu información</strong>.
            </p>
          </ScrollReveal>
        </div>

        {/* Toggle Billing switch */}
        <ScrollReveal direction="up" delay={150}>
          <div className="flex justify-center items-center gap-4 mb-16">
            <span className={`text-sm font-bold ${!isAnnual ? "text-slate-800" : "text-slate-400"} transition-colors`}>
              Pago Mensual
            </span>
            <button
              onClick={() => setIsAnnual(!isAnnual)}
              className="w-14 h-8 bg-blue-600 rounded-full p-1 cursor-pointer transition-all duration-300 relative border-none"
              aria-label="Alternar facturación anual"
              aria-pressed={isAnnual}
            >
              <div className={`w-6 h-6 bg-white rounded-full transition-transform duration-300 shadow-md ${isAnnual ? "translate-x-6" : "translate-x-0"}`} />
            </button>
            <span className={`text-sm font-bold flex items-center gap-2 ${isAnnual ? "text-slate-800" : "text-slate-400"} transition-colors`}>
              Pago Anual
              <span className="px-2 py-0.5 text-3xs font-extrabold text-emerald-600 bg-emerald-100/75 rounded-full uppercase tracking-wider">
                Ahorrá 29%
              </span>
            </span>
          </div>
        </ScrollReveal>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch max-w-5xl mx-auto">
          
          {/* Plan 1: Gratis (MVP Beta) */}
          <ScrollReveal direction="up" delay={200}>
            <div className="h-full">
              <div className="bg-white border border-slate-100 rounded-2xl p-8 flex flex-col justify-between h-full hover:shadow-lg transition-all duration-300 hover:border-slate-200">
              <div>
                <h3 className="text-lg font-extrabold text-slate-800 mb-2">MVP Free</h3>
                <p className="text-xs text-slate-400 mb-6">Para explorar el monitoreo Local-First básico</p>
                <div className="text-3xl font-black text-slate-850 mb-1">
                  $0
                  <span className="text-sm text-slate-400 font-normal">/siempre</span>
                </div>
                <p className="text-2xs text-slate-400 mb-8">Uso individual local offline</p>

                <ul className="space-y-3 mb-8">
                  {freeFeatures.map((f) => (
                    <li key={f} className="text-xs text-slate-500 flex items-start gap-2.5">
                      <span className="text-emerald-500 font-bold select-none">✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>

              <Button variant="secondary" className="w-full" onClick={handleAuthClick}>
                Empezar gratis
              </Button>
            </div>
            </div>
          </ScrollReveal>

          {/* Plan 2: Premium Familiar (DESTACADO con borde animado) */}
          <ScrollReveal direction="up" delay={100}>
            <div className="h-full relative scale-102 lg:scale-105 z-10">
              {/* Animated conic gradient border card wrapper */}
              <div className="animated-border rounded-2xl h-full shadow-[0_20px_50px_rgba(59,130,246,0.15)] flex flex-col justify-between p-8 relative overflow-hidden">
              
              {/* Recommended Badge */}
              <span className="absolute top-4 right-4 px-2.5 py-0.5 rounded-full text-3xs font-extrabold text-blue-600 bg-blue-50 border border-blue-200 uppercase tracking-wider z-20">
                Popular
              </span>

              <div className="relative z-10">
                <h3 className="text-lg font-extrabold text-slate-800 mb-2">Premium Familiar</h3>
                <p className="text-xs text-slate-400 mb-6">Sincronización multi-dispositivo cifrada E2E</p>
                
                <div className="text-4xl font-black text-blue-600 mb-1 flex items-baseline gap-1">
                  ${isAnnual ? "4.16" : "5.99"}
                  <span className="text-sm text-slate-400 font-normal">/mes</span>
                </div>

                <p className="text-2xs text-slate-400 mb-8">
                  {isAnnual ? "Facturado anualmente ($49.99/año)" : "Facturación de renovación mensual"}
                </p>

                <ul className="space-y-3 mb-8">
                  {familyFeatures.map((f) => (
                    <li key={f} className="text-xs text-slate-600 font-medium flex items-start gap-2.5">
                      <span className="text-emerald-500 font-bold select-none">✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="relative z-10">
                <Button variant="glow" className="w-full" onClick={handleAuthClick}>
                  Prueba Gratis (30 días)
                </Button>
              </div>
            </div>
            </div>
          </ScrollReveal>

          {/* Plan 3: Institucional */}
          <ScrollReveal direction="up" delay={300}>
            <div className="h-full">
              <div className="bg-white border border-slate-100 rounded-2xl p-8 flex flex-col justify-between h-full hover:shadow-lg transition-all duration-300 hover:border-slate-200">
              <div>
                <h3 className="text-lg font-extrabold text-slate-800 mb-2">Institucional</h3>
                <p className="text-xs text-slate-400 mb-6">Para instituciones educativas y empresas</p>
                <div className="text-2xl font-black text-slate-450 mb-1 mt-1.5">
                  Consultar
                </div>
                <p className="text-2xs text-slate-400 mb-8">Tarifas personalizadas por volumen</p>

                <ul className="space-y-3 mb-8">
                  {institutionalFeatures.map((f) => (
                    <li key={f} className="text-xs text-slate-500 flex items-start gap-2.5">
                      <span className="text-emerald-500 font-bold select-none">✓</span>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>

              <button
                disabled
                aria-disabled="true"
                className="w-full py-3 rounded-lg border border-slate-200 text-slate-400 font-bold text-sm bg-slate-50/50 cursor-not-allowed select-none transition-colors"
              >
                Disponible Q1 2027
              </button>
            </div>
            </div>
          </ScrollReveal>

        </div>

      </div>

      {/* Auth Modal */}
      <AuthModal 
        isOpen={authModalOpen} 
        onClose={() => setAuthModalOpen(false)}
        defaultMode="register"
      />
    </section>
  );
}
