// LEGACY / UNUSED — no importar en pages; candidato a archive
'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { ScrollReveal } from '@/components/ui';
import AuthModal from '@/components/auth/auth-modal';
import {
  Check,
  Sparkles,
  Shield,
  ArrowRight,
  Zap,
  Building2,
  Users,
  GraduationCap,
} from 'lucide-react';
import { contextApi } from '@/lib/api';

type Segment =
  'enterprise' | 'family' | 'school' | 'government' | 'healthcare' | 'casino' | 'retail' | 'office';

// B2B Features
const b2bStarterFeatures = [
  'Hasta 25 usuarios',
  'Registro rápido en 30s con SSO',
  'Hábitos y límites saludables individuales',
  'Informes básicos de progreso',
  'Modo foco guiado individual',
  'Cloud estándar',
];

const b2bBusinessFeatures = [
  'Hasta 100 usuarios',
  'Sincronización multi-dispositivo en tiempo real',
  'Panel de sincronía de hábitos y bienestar',
  'Gamificación completa, medallas y logros',
  'Analytics avanzados de bienestar',
  'Opción Local-First disponible (alta privacidad)',
  '7 días de prueba gratis sin tarjeta',
];

const b2bEnterpriseFeatures = [
  'Usuarios ilimitados',
  'Local-First / On-Premise por defecto (Data Sovereignty)',
  'Soporte de compliance (GDPR, protección de menores)',
  'Despliegue masivo silencioso (MSI, PKG, MDM)',
  'Gestión centralizada de flotas corporativas',
  'Paneles agregados por departamento y sede',
  'Integración SSO / SAML empresarial',
  'Acuerdo de SLA personalizado y soporte 24/7',
  'Add-on ESG/Carbon disponible',
];

// Family Features
const familyBasicFeatures = [
  'Hasta 4 miembros de familia',
  'Registro rápido en 30s',
  'Hábitos y límites saludables individuales',
  'Informes básicos de progreso',
  'Modo foco guiado individual',
  'Cloud estándar',
];

const familyPremiumFeatures = [
  'Hasta 8 miembros de familia',
  'Sincronización multi-dispositivo en tiempo real',
  'Panel de sincronía de hábitos y bienestar',
  'Gamificación completa, medallas y logros',
  'Analytics avanzados de bienestar',
  'Controles parentales avanzados',
  'Opción Local-First disponible',
];

const familyUltimateFeatures = [
  'Miembros ilimitados',
  'Local-First / On-Premise disponible',
  'Todos los controles de seguridad',
  'Prioridad en soporte',
  'Acceso a nuevas features en beta',
  'Customización de reglas familiares',
];

// School Features
const schoolPilotFeatures = [
  'Hasta 50 alumnos',
  'Prueba piloto gratuita por 3 meses',
  'Panel básico de bienestar del aula',
  'Informes de progreso agregados',
  'Registro simplificado para docentes',
  'Cloud estándar',
];

const schoolInstitutionFeatures = [
  'Hasta 500 alumnos',
  'Paneles por aula y grado',
  'Gestión de docentes y administradores',
  'Compliance de protección de menores',
  'Integración con sistemas educativos',
  'Analytics de bienestar institucional',
  'Opción Local-First disponible',
];

const schoolNetworkFeatures = [
  'Alumnos ilimitados',
  'Gestión multi-sede / red de colegios',
  'Local-First / On-Premise por defecto',
  'SSO / SAML para instituciones',
  'Paneles agregados por red',
  'SLA personalizado y soporte dedicado',
  'Integración con sistemas de gestión escolar',
];

export function Pricing() {
  const [segment, setSegment] = useState<Segment>('enterprise');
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

  const showBillingToggle = segment === 'enterprise' || segment === 'family';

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
              Soluciones diseñadas para cada necesidad
            </h2>
            <p className="text-lg text-slate-500">
              Comodidad en la nube para el día a día, o Local-First para sectores regulados.{' '}
              <strong className="text-slate-800 font-semibold">
                Comienza en 30 segundos sin tarjeta.
              </strong>
            </p>
          </ScrollReveal>
        </div>

        {/* Segment Switcher */}
        <ScrollReveal direction="up" delay={100}>
          <div className="flex justify-center items-center gap-2 mb-12">
            {[
              { id: 'enterprise' as Segment, label: 'Empresas', icon: Building2 },
              { id: 'family' as Segment, label: 'Familias', icon: Users },
              { id: 'school' as Segment, label: 'Escuelas', icon: GraduationCap },
            ].map((seg) => (
              <button
                key={seg.id}
                onClick={() => setSegment(seg.id)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold transition-all ${
                  segment === seg.id
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/25'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                <seg.icon className="w-4 h-4" />
                {seg.label}
              </button>
            ))}
          </div>
        </ScrollReveal>

        {/* Toggle Billing switch (solo para B2B y Familia) */}
        {showBillingToggle && (
          <ScrollReveal direction="up" delay={150}>
            <div className="flex justify-center items-center gap-4 mb-16">
              <span
                className={`text-sm font-bold ${!isAnnual ? 'text-slate-800' : 'text-slate-400'} transition-colors`}
              >
                Pago Mensual
              </span>
              <button
                onClick={() => setIsAnnual(!isAnnual)}
                className="w-14 h-8 bg-blue-600 rounded-full p-1 cursor-pointer transition-all duration-300 relative border-none"
                aria-label="Alternar facturación anual"
                aria-pressed={isAnnual}
              >
                <div
                  className={`w-6 h-6 bg-white rounded-full transition-transform duration-300 shadow-md ${isAnnual ? 'translate-x-6' : 'translate-x-0'}`}
                />
              </button>
              <span
                className={`text-sm font-bold flex items-center gap-2 ${isAnnual ? 'text-slate-800' : 'text-slate-400'} transition-colors`}
              >
                Pago Anual
                <span className="px-2.5 py-0.5 text-xs font-extrabold text-orange-700 bg-orange-100 rounded-full uppercase tracking-wider">
                  Ahorrá 25%
                </span>
              </span>
            </div>
          </ScrollReveal>
        )}

        {/* Enterprise Pricing Grid */}
        {segment === 'enterprise' && (
          <ScrollReveal direction="up" delay={200}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch max-w-5xl mx-auto">
              {/* Starter */}
              <div className="h-full">
                <div className="bg-white border border-slate-200/80 rounded-3xl p-8 flex flex-col justify-between h-full hover:shadow-xl transition-all duration-300">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-xl font-bold text-slate-900">Starter</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-500" /> Para PyMEs
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mb-6">Equipos pequeños en crecimiento</p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-slate-900">
                        ${isAnnual ? '3' : '4'}
                      </span>
                      <span className="text-xs text-slate-500 ml-1">/ usuario/mes</span>
                      <p className="text-[10px] text-slate-400 mt-1">Mínimo 10 usuarios</p>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-100">
                      {b2bStarterFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-600"
                        >
                          <Check className="w-4 h-4 text-orange-500 shrink-0" />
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
                      Comenzar Prueba Gratis
                    </button>
                  </div>
                </div>
              </div>

              {/* Business (Popular) */}
              <div className="h-full relative">
                <div className="bg-slate-900 border-2 border-blue-500 text-white rounded-3xl p-8 flex flex-col justify-between h-full shadow-2xl shadow-blue-500/15 relative overflow-hidden">
                  {/* Popular Badge */}
                  <div className="absolute top-4 right-4 px-3 py-1 bg-gradient-to-r from-blue-500 to-indigo-500 text-white text-[10px] font-bold rounded-full uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    Más Elegido
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-white mb-1">Business</h3>
                    <p className="text-xs text-slate-400 mb-6">Para empresas en expansión</p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-white">
                        ${isAnnual ? '6' : '8'}
                      </span>
                      <span className="text-xs text-slate-400 ml-1">/ usuario/mes</span>
                      <p className="text-[10px] text-slate-400 mt-1">Mínimo 25 usuarios</p>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-800">
                      {b2bBusinessFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-300"
                        >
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
                      <span>Probar 7 Días Gratis</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Enterprise */}
              <div className="h-full">
                <div className="bg-white border border-slate-200/80 rounded-3xl p-8 flex flex-col justify-between h-full hover:shadow-xl transition-all duration-300">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-xl font-bold text-slate-900">Enterprise</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 flex items-center gap-1 border border-orange-200">
                        <Shield className="w-3 h-3 text-orange-600" /> Data Sovereignty
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mb-6">
                      Corporaciones y empresas reguladas
                    </p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-slate-900">A Medida</span>
                      <span className="text-xs text-slate-500 ml-1">/ según escala</span>
                      <p className="text-[10px] text-slate-400 mt-1">Desde $10/usuario/mes</p>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-100">
                      {b2bEnterpriseFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-600"
                        >
                          <Check className="w-4 h-4 text-orange-500 shrink-0" />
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
                      Contactar Ventas
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
        )}

        {/* Family Pricing Grid */}
        {segment === 'family' && (
          <ScrollReveal direction="up" delay={200}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch max-w-5xl mx-auto">
              {/* Basic */}
              <div className="h-full">
                <div className="bg-white border border-slate-200/80 rounded-3xl p-8 flex flex-col justify-between h-full hover:shadow-xl transition-all duration-300">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-xl font-bold text-slate-900">Básico</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 flex items-center gap-1">
                        <Zap className="w-3 h-3 text-amber-500" /> Para empezar
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mb-6">Familias pequeñas</p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-slate-900">
                        ${isAnnual ? '3.75' : '4.99'}
                      </span>
                      <span className="text-xs text-slate-500 ml-1">/ familia/mes</span>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-100">
                      {familyBasicFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-600"
                        >
                          <Check className="w-4 h-4 text-orange-500 shrink-0" />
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
                      Comenzar Prueba Gratis
                    </button>
                  </div>
                </div>
              </div>

              {/* Premium (Popular) */}
              <div className="h-full relative">
                <div className="bg-slate-900 border-2 border-blue-500 text-white rounded-3xl p-8 flex flex-col justify-between h-full shadow-2xl shadow-blue-500/15 relative overflow-hidden">
                  {/* Popular Badge */}
                  <div className="absolute top-4 right-4 px-3 py-1 bg-gradient-to-r from-blue-500 to-indigo-500 text-white text-[10px] font-bold rounded-full uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    Más Elegido
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-white mb-1">Premium</h3>
                    <p className="text-xs text-slate-400 mb-6">Familias en crecimiento</p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-white">
                        ${isAnnual ? '7.50' : '9.99'}
                      </span>
                      <span className="text-xs text-slate-400 ml-1">/ familia/mes</span>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-800">
                      {familyPremiumFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-300"
                        >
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
                      <span>Probar 7 Días Gratis</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Ultimate */}
              <div className="h-full">
                <div className="bg-white border border-slate-200/80 rounded-3xl p-8 flex flex-col justify-between h-full hover:shadow-xl transition-all duration-300">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-xl font-bold text-slate-900">Ultimate</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 flex items-center gap-1 border border-orange-200">
                        <Shield className="w-3 h-3 text-orange-600" /> Máxima Protección
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mb-6">Familias grandes y completas</p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-slate-900">
                        ${isAnnual ? '11.25' : '14.99'}
                      </span>
                      <span className="text-xs text-slate-500 ml-1">/ familia/mes</span>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-100">
                      {familyUltimateFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-600"
                        >
                          <Check className="w-4 h-4 text-orange-500 shrink-0" />
                          <span>{feature}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-8">
                    <button
                      onClick={handleAuthClick}
                      className="w-full py-3 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Comenzar Prueba Gratis
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ScrollReveal>
        )}

        {/* School Pricing Grid */}
        {segment === 'school' && (
          <ScrollReveal direction="up" delay={200}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch max-w-5xl mx-auto">
              {/* Pilot */}
              <div className="h-full">
                <div className="bg-white border border-slate-200/80 rounded-3xl p-8 flex flex-col justify-between h-full hover:shadow-xl transition-all duration-300">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-xl font-bold text-slate-900">Pilot</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 flex items-center gap-1 border border-orange-200">
                        <Zap className="w-3 h-3 text-orange-600" /> Gratis
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mb-6">Para probar el impacto</p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-slate-900">$0</span>
                      <span className="text-xs text-slate-500 ml-1">/ 3 meses</span>
                      <p className="text-[10px] text-slate-400 mt-1">Hasta 50 alumnos</p>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-100">
                      {schoolPilotFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-600"
                        >
                          <Check className="w-4 h-4 text-orange-500 shrink-0" />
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
                      Iniciar Pilot Gratis
                    </button>
                  </div>
                </div>
              </div>

              {/* Institution (Popular) */}
              <div className="h-full relative">
                <div className="bg-slate-900 border-2 border-blue-500 text-white rounded-3xl p-8 flex flex-col justify-between h-full shadow-2xl shadow-blue-500/15 relative overflow-hidden">
                  {/* Popular Badge */}
                  <div className="absolute top-4 right-4 px-3 py-1 bg-gradient-to-r from-blue-500 to-indigo-500 text-white text-[10px] font-bold rounded-full uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-300" />
                    Más Elegido
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-white mb-1">Institución</h3>
                    <p className="text-xs text-slate-400 mb-6">Para colegios individuales</p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-white">$1.50</span>
                      <span className="text-xs text-slate-400 ml-1">/ alumno/mes</span>
                      <p className="text-[10px] text-slate-400 mt-1">Hasta 500 alumnos</p>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-800">
                      {schoolInstitutionFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-300"
                        >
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
                      <span>Comenzar Prueba</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Network */}
              <div className="h-full">
                <div className="bg-white border border-slate-200/80 rounded-3xl p-8 flex flex-col justify-between h-full hover:shadow-xl transition-all duration-300">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="text-xl font-bold text-slate-900">Red</h3>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 flex items-center gap-1 border border-orange-200">
                        <Shield className="w-3 h-3 text-orange-600" /> Multi-sede
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mb-6">Redes de colegios y distritos</p>

                    <div className="mb-6">
                      <span className="text-4xl font-extrabold text-slate-900">A Medida</span>
                      <span className="text-xs text-slate-500 ml-1">/ según escala</span>
                      <p className="text-[10px] text-slate-400 mt-1">Desde $1/alumno/mes</p>
                    </div>

                    <div className="space-y-3 pt-6 border-t border-slate-100">
                      {schoolNetworkFeatures.map((feature) => (
                        <div
                          key={feature}
                          className="flex items-center gap-2.5 text-xs text-slate-600"
                        >
                          <Check className="w-4 h-4 text-orange-500 shrink-0" />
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
            </div>
          </ScrollReveal>
        )}
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultMode="register"
      />
    </section>
  );
}
