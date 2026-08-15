"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { ScrollReveal } from "@/components/ui";
import AuthModal from "@/components/auth/auth-modal";
import { Check, Sparkles, Shield, ArrowRight, Zap, Building2 } from "lucide-react";
import { contextApi } from "@/lib/api";

const starterFeatures = [
  "Registro rápido en 30s con Google, Apple o Email",
  "Hábitos y límites saludables individuales",
  "Informes básicos de progreso",
  "Modo foco guiado individual",
  "Cloud estándar (opción de modo Local disponible)",
];

const teamFeatures = [
  "Hasta 10 integrantes o dispositivos",
  "Entorno Empresa, Escuela o Familia",
  "Sincronización multi-dispositivo en tiempo real",
  "Panel de sincronía de hábitos y bienestar",
  "Gamificación completa, medallas y logros",
  "Analytics avanzados de bienestar",
  "Opción Local-First disponible (alta privacidad)",
  "30 días de prueba gratis sin tarjeta",
];

const orgFeatures = [
  "Local-First / On-Premise por defecto (Data Sovereignty)",
  "Soporte de compliance (GDPR, protección de menores)",
  "Despliegue masivo silencioso (MSI, PKG, MDM)",
  "Gestión centralizada de flotas corporativas o escolares",
  "Paneles agregados por departamento, sede o aula",
  "Integración SSO / SAML empresarial",
  "Acuerdo de SLA personalizado y soporte 24/7",
];

export function Pricing() {
  const [isAnnual, setIsAnnual] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [showEnterpriseCalculator, setShowEnterpriseCalculator] = useState(false);
  const [enterpriseDeviceCount, setEnterpriseDeviceCount] = useState(50);
  const [enterprisePricing, setEnterprisePricing] = useState<any>(null);
  const [loadingPricing, setLoadingPricing] = useState(false);

  const handleAuthClick = () => {
    setAuthModalOpen(true);
  };

  const handleCalculateEnterprisePricing = async () => {
    setLoadingPricing(true);
    try {
      const response = await contextApi.getPricing({
        context_type: 'EnterpriseSoftware',
        device_count: enterpriseDeviceCount,
      });
      if (response.data) {
        setEnterprisePricing(response.data);
      }
    } catch (error) {
      console.error('Error calculating enterprise pricing:', error);
    } finally {
      setLoadingPricing(false);
    }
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
              PLANES CLAROS Y FLEXIBLES
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 mt-4 mb-4">
              La libertad de elegir: Cloud o Soberanía de Datos
            </h2>
            <p className="text-lg text-slate-500">
              Comodidad en la nube para el día a día, o Local-First para sectores regulados.{" "}
              <strong className="text-slate-800 font-semibold">Comienza en 30 segundos sin tarjeta.</strong>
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
              <span className="px-2.5 py-0.5 text-xs font-extrabold text-emerald-700 bg-emerald-100 rounded-full uppercase tracking-wider">
                Ahorrá 25%
              </span>
            </span>
          </div>
        </ScrollReveal>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch max-w-5xl mx-auto">

          {/* Plan 1: Pro Universal (PRIMERO - PRIORIDAD EMPRESAS) */}
          <ScrollReveal direction="up" delay={200}>
            <div className="h-full relative">
              <div className="bg-slate-900 border-2 border-blue-500 text-white rounded-3xl p-8 flex flex-col justify-between h-full shadow-2xl shadow-blue-500/15 relative overflow-hidden">
                
                {/* Popular Badge */}
                <div className="absolute top-4 right-4 px-3 py-1 bg-gradient-to-r from-blue-500 to-indigo-500 text-white text-[10px] font-bold rounded-full uppercase tracking-wider flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  Más Elegido
                </div>

                <div>
                  <h3 className="text-xl font-bold text-white mb-1">Pro Universal</h3>
                  <p className="text-xs text-slate-400 mb-6">Para empresas, escuelas o familias</p>
                  
                  <div className="mb-6">
                    <span className="text-4xl font-extrabold text-white">
                      ${isAnnual ? "9" : "12"}
                    </span>
                    <span className="text-xs text-slate-400 ml-1">/ mes</span>
                  </div>

                  <div className="space-y-3 pt-6 border-t border-slate-800">
                    {teamFeatures.map((feature) => (
                      <div key={feature} className="flex items-center gap-2.5 text-xs text-slate-300">
                        <Check className="w-4 h-4 text-blue-400 shrink-0" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-8">
                  <button
                    onClick={handleAuthClick}
                    className="w-full py-3.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold text-sm hover:from-blue-500 hover:to-indigo-500 transition-all shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.02]"
                  >
                    <span>Probar 30 Días Gratis</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* Plan 2: Starter (SEGUNDO) */}
          <ScrollReveal direction="up" delay={300}>
            <div className="h-full">
              <div className="bg-white border border-slate-200/80 rounded-3xl p-8 flex flex-col justify-between h-full hover:shadow-xl transition-all duration-300">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-xl font-bold text-slate-900">Starter</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-500" /> Registro Rápido
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mb-6">Exploración individual en 30 segundos</p>
                  
                  <div className="mb-6">
                    <span className="text-4xl font-extrabold text-slate-900">$0</span>
                    <span className="text-xs text-slate-500 ml-1">/ para siempre</span>
                  </div>

                  <div className="space-y-3 pt-6 border-t border-slate-100">
                    {starterFeatures.map((feature) => (
                      <div key={feature} className="flex items-center gap-2.5 text-xs text-slate-600">
                        <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-8">
                  <button
                    onClick={handleAuthClick}
                    className="w-full py-3 rounded-xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Comenzar Gratis en 30s
                  </button>
                </div>
              </div>
            </div>
          </ScrollReveal>

          {/* Plan 3: Enterprise / Institucional (TERCERO) */}
          <ScrollReveal direction="up" delay={400}>
            <div className="h-full">
              <div className="bg-white border border-slate-200/80 rounded-3xl p-8 flex flex-col justify-between h-full hover:shadow-xl transition-all duration-300">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-xl font-bold text-slate-900">Institucional</h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 flex items-center gap-1 border border-emerald-200">
                      <Shield className="w-3 h-3 text-emerald-600" /> Data Sovereignty
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mb-6">Gobiernos, colegios y empresas reguladas</p>
                  
                  <div className="mb-6">
                    <span className="text-4xl font-extrabold text-slate-900">A Medida</span>
                    <span className="text-xs text-slate-500 ml-1">/ según despliegue</span>
                  </div>

                  <div className="space-y-3 pt-6 border-t border-slate-100">
                    {orgFeatures.map((feature) => (
                      <div key={feature} className="flex items-center gap-2.5 text-xs text-slate-600">
                        <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-8">
                  <a
                    href="/onboarding/enterprise"
                    className="w-full py-3 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition-colors flex items-center justify-center no-underline cursor-pointer"
                  >
                    Contactar Especialista
                  </a>
                </div>
              </div>
            </div>
          </ScrollReveal>

        </div>

      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultMode="register"
      />
    </section>
  );
}
