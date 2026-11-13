'use client';

/**
 * PricingReal - Arquitectura de Tarjetas de Suscripción Ultra-Minimalista
 * Inspirada en el estándar de xAI (Grok) / Apple / Linear.
 *
 * Enfoque: Alto contraste, Dark Mode Puro (Obsidian Black + Glass),
 * Jerarquía clara, cero tablas sobrecargadas, flujo de conversión sin fricción.
 *
 * SSOT: Usa @byebut/pricing para todos los valores de pricing
 */

import Link from 'next/link';
import { useState } from 'react';
import { Check, ArrowRight, Sparkles } from 'lucide-react';
import { type Segment } from '@/lib/segments';
import { FAMILY_PRICING_MULTI, convertCurrency, formatPrice } from '@byebut/pricing';

interface PricingRealProps {
  segment?: Segment | null;
}

type CurrencyCode = 'USD' | 'UYU';

interface PlanTier {
  id: string;
  name: string;
  badge?: string;
  monthlyUSD: number;
  annualUSD: number;
  annualSavingsPct: number;
  description: string;
  features: string[];
  cta: string;
  popular?: boolean;
}

// SSOT: Pricing from @byebut/pricing package
const TIERS: PlanTier[] = [
  {
    id: 'starter',
    name: 'Esencial',
    monthlyUSD: FAMILY_PRICING_MULTI.starter.monthlyUSD,
    annualUSD: FAMILY_PRICING_MULTI.starter.annualUSD,
    annualSavingsPct: FAMILY_PRICING_MULTI.starter.annualSavingsPct,
    description: 'Para personas u hogares que quieren experimentar el balance hoy mismo.',
    features: [
      'Protección en hasta 3 dispositivos',
      'Configuración automática de descanso nocturno',
      '100% Privacidad local garantizada',
      'Reporte semanal de bienestar',
      'ESG tracking básico',
    ],
    cta: 'Comenzar Gratis',
  },
  {
    id: 'premium',
    name: 'Pro Balance',
    badge: 'MÁS ELEGIDO',
    popular: true,
    monthlyUSD: FAMILY_PRICING_MULTI.premium.monthlyUSD,
    annualUSD: FAMILY_PRICING_MULTI.premium.annualUSD,
    annualSavingsPct: FAMILY_PRICING_MULTI.premium.annualSavingsPct,
    description: 'La experiencia definitiva para familias y profesionales enfocados.',
    features: [
      'Dispositivos ilimitados en todo el hogar',
      'Límites inteligentes con aprendizaje continuo',
      'Bloques de foco profundo personalizables',
      'Compensación ecológica verificada',
      'Soporte prioritario y actualizaciones continuas',
      'ESG certificado + insights de salud mental',
    ],
    cta: 'Acceder a Pro',
  },
];

export function PricingReal({ segment }: PricingRealProps) {
  const [isAnnual, setIsAnnual] = useState(true);
  const [currency, setCurrency] = useState<CurrencyCode>('USD');

  // Helper to get displayed price based on billing cycle and currency
  const getDisplayPrice = (tier: PlanTier): { price: string; monthly: number } => {
    const basePrice = isAnnual ? tier.annualUSD / 12 : tier.monthlyUSD;
    const convertedPrice = convertCurrency(basePrice, currency);
    const formattedPrice = formatPrice(
      convertedPrice,
      currency,
      currency === 'UYU' ? 'es-UY' : 'en-US'
    );
    return { price: formattedPrice, monthly: convertedPrice };
  };

  return (
    <section
      id="pricing"
      className="relative py-28 sm:py-36 bg-[#050811] text-white overflow-hidden border-t border-white/5"
    >
      {/* Background Ambient Aura */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-emerald-500/[0.04] blur-[150px] rounded-full" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header Section */}
        <div className="text-center max-w-3xl mx-auto mb-16 sm:mb-20">
          <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 mb-4">
            INVERSIÓN CLARA & TRANSPARENTE
          </span>
          <h2 className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight uppercase leading-[1.1]">
            ELEGÍ TU NIVEL DE BIENESTAR
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
            Planes directos, sin costos ocultos y con cancelación instantánea en cualquier momento.
          </p>

          {/* Currency Toggle */}
          <div className="mt-6 inline-flex items-center p-1 rounded-full bg-[#0E1322] border border-white/10">
            <button
              onClick={() => setCurrency('USD')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-all duration-300 ${
                currency === 'USD'
                  ? 'bg-white text-black shadow-lg'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              USD
            </button>
            <button
              onClick={() => setCurrency('UYU')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-all duration-300 ${
                currency === 'UYU'
                  ? 'bg-white text-black shadow-lg'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              UYU
            </button>
          </div>

          {/* Grok-style Minimal Pill Toggle */}
          <div className="mt-4 inline-flex items-center p-1.5 rounded-full bg-[#0E1322] border border-white/10 shadow-2xl backdrop-blur-xl">
            <button
              onClick={() => setIsAnnual(false)}
              className={`px-5 py-2 text-xs sm:text-sm font-semibold rounded-full transition-all duration-300 ${
                !isAnnual ? 'bg-white text-black shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              Facturación Mensual
            </button>
            <button
              onClick={() => setIsAnnual(true)}
              className={`px-5 py-2 text-xs sm:text-sm font-semibold rounded-full transition-all duration-300 flex items-center gap-1.5 ${
                isAnnual
                  ? 'bg-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>Anual</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/20 text-white font-bold uppercase">
                Ahorrá 17%
              </span>
            </button>
          </div>
        </div>

        {/* Grok / xAI Tier Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch max-w-4xl mx-auto">
          {TIERS.map((tier) => {
            const isFeatured = tier.popular;
            const { price } = getDisplayPrice(tier);
            return (
              <div
                key={tier.id}
                className={`relative rounded-3xl p-8 sm:p-10 flex flex-col justify-between transition-all duration-500 backdrop-blur-2xl ${
                  isFeatured
                    ? 'bg-[#0E1426] border-2 border-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.25)] scale-[1.02] md:-translate-y-2'
                    : 'bg-[#090D1A]/80 border border-white/10 hover:border-white/20'
                }`}
              >
                {/* Featured Badge */}
                {tier.badge && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-black uppercase tracking-widest shadow-md">
                    {tier.badge}
                  </div>
                )}

                <div>
                  {/* Tier Title */}
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-bold text-white tracking-tight">{tier.name}</h3>
                  </div>

                  {/* Price */}
                  <div className="mb-4 flex items-baseline gap-1">
                    <span className="text-4xl sm:text-5xl font-black text-white tracking-tight">
                      {price}
                    </span>
                    <span className="text-slate-400 text-sm font-medium">/ mes</span>
                  </div>

                  {/* Subtitle */}
                  <p className="text-xs sm:text-sm text-slate-300 font-light mb-8 pb-6 border-b border-white/10 leading-relaxed min-h-[40px]">
                    {tier.description}
                  </p>

                  {/* Features List */}
                  <ul className="space-y-4 mb-10 text-sm text-slate-200">
                    {tier.features.map((feat, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <div className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        </div>
                        <span className="text-xs sm:text-sm leading-relaxed">{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* CTA Button */}
                <Link
                  href="/signup"
                  className={`w-full py-4 px-6 rounded-2xl font-bold text-sm text-center tracking-wide uppercase transition-all duration-300 flex items-center justify-center gap-2 ${
                    isFeatured
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-[0_0_25px_rgba(16,185,129,0.35)] hover:scale-[1.02]'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/10 hover:border-white/20'
                  }`}
                >
                  <span>{tier.cta}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            );
          })}
        </div>

        {/* Enterprise: cotización personalizada (fuera de la tabla de precios fija) */}
        <div className="mt-16 max-w-4xl mx-auto">
          <div className="relative rounded-3xl p-8 sm:p-10 bg-[#090D1A]/80 border border-white/10 backdrop-blur-2xl overflow-hidden">
            <div className="absolute -top-16 -right-16 w-56 h-56 bg-violet-500/[0.07] blur-[100px] rounded-full pointer-events-none" />
            <div className="relative flex flex-col md:flex-row md:items-center gap-8">
              <div className="flex-1">
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-widest text-violet-300 bg-violet-500/10 border border-violet-500/25 mb-4">
                  Planes a medida
                </span>
                <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight uppercase">
                  ¿Tu organización necesita más?
                </h3>
                <p className="mt-3 text-sm sm:text-base text-slate-300 font-light leading-relaxed">
                  Equipos, instituciones y empresas contratan con alcance definido: dispositivos,
                  usuarios, integraciones, SLAs y requisitos de seguridad se cotizan según tu caso.
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-slate-200">
                  {[
                    'SLA dedicado con tiempos de respuesta garantizados',
                    'Despliegue e integración acompañados por nuestro equipo',
                    'Requisitos de seguridad, privacidad y compliance a medida',
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-3">
                      <div className="mt-0.5 w-4 h-4 rounded-full bg-violet-500/20 text-violet-300 flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                      <span className="text-xs sm:text-sm leading-relaxed">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="shrink-0">
                <Link
                  href="/contact?type=enterprise"
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-violet-500 hover:bg-violet-400 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300 shadow-[0_0_25px_rgba(139,92,246,0.3)] hover:scale-[1.02] whitespace-nowrap"
                >
                  <span>Solicitar cotización</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <p className="mt-3 text-center text-[11px] text-slate-400">
                  Respondemos en menos de 24 horas hábiles
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Trust Guarantee */}
        <div className="mt-16 text-center text-xs text-slate-400 space-y-2">
          <p>Todos los planes Pro incluyen 7 días de prueba sin cargo.</p>
          <p className="text-slate-400">Activación en un clic • Cancela cuando quieras</p>
        </div>
      </div>
    </section>
  );
}
