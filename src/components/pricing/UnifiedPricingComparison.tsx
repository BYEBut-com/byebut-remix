/**
 * UnifiedPricingComparison — Rediseño Completo
 * ─────────────────────────────────────────────
 * Fuente de precios: src/lib/pricing.ts (única fuente de verdad)
 * Pago: MercadoPago únicamente
 */
import { useState, useCallback } from 'react';
import {
  CheckCircle2, X, ChevronDown, Zap, Heart, Building2, GraduationCap,
  Sparkles, Shield, Users, ArrowRight, Star, Lock, Globe, Cpu,
} from 'lucide-react';
import SchemaOrg from '../SEO/SchemaOrg';
import {
  FAMILY_PRICING,
  CORPORATE_TIERS,
  SCHOOL_PRICING,
  getCorporateTier,
  calculateCorporateTotal,
  formatUSD,
  type BillingCycle,
} from '../../lib/pricing';

export type PricingSegment = 'family' | 'corporate' | 'school';

interface UnifiedPricingComparisonProps {
  segment: PricingSegment;
  onSelectPlan?: (planId: string) => void;
  onFamilyCheckout?: (billingCycle: BillingCycle) => void;
  onSchoolContact?: (planId: string) => void;
  onCorporateCheckout?: (seats: number, billingCycle: BillingCycle) => void;
}

// ─── Helpers visuales ────────────────────────────────────────────────────────

const glow = {
  teal:    'shadow-[0_0_40px_rgba(20,184,166,0.18)]',
  violet:  'shadow-[0_0_40px_rgba(139,92,246,0.18)]',
  emerald: 'shadow-[0_0_40px_rgba(16,185,129,0.18)]',
  amber:   'shadow-[0_0_40px_rgba(245,158,11,0.12)]',
};

function Badge({ children, variant = 'teal' }: { children: React.ReactNode; variant?: string }) {
  const map: Record<string, string> = {
    teal:    'bg-teal-500/15 text-teal-300 border-teal-500/25',
    violet:  'bg-violet-500/15 text-violet-300 border-violet-500/25',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25',
    amber:   'bg-amber-500/15 text-amber-300 border-amber-500/25',
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10px] font-black uppercase tracking-widest ${map[variant] ?? map.teal}`}>
      {children}
    </span>
  );
}

function FeatureRow({ included, children }: { included: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-sm">
      {included
        ? <CheckCircle2 className="w-4.5 h-4.5 shrink-0 text-teal-400 mt-0.5" />
        : <X className="w-4.5 h-4.5 shrink-0 text-slate-600 mt-0.5" />
      }
      <span className={included ? 'text-slate-300' : 'text-slate-600 line-through'}>{children}</span>
    </li>
  );
}

function LocalFirstBadge() {
  return (
    <div className="flex items-center gap-1.5 mt-4 pt-4 border-t border-slate-700/50">
      <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      <span className="text-[11px] text-emerald-400 font-semibold">Tus datos nunca salen de tu control · LocalFirst</span>
    </div>
  );
}

// ─── Sección: FAMILIA ────────────────────────────────────────────────────────

function FamilyPricing({ onFamilyCheckout }: { onFamilyCheckout?: (c: BillingCycle) => void }) {
  const [cycle, setCycle] = useState<BillingCycle>('annual');
  const p = FAMILY_PRICING.premium;

  const displayPrice = cycle === 'annual' ? p.annualMonthlyEquivUSD : p.monthlyUSD;
  const annualTotal   = p.annualUSD;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

      {/* --- FREE --- */}
      <div className={`relative flex flex-col rounded-3xl p-7 border border-slate-700/60 bg-slate-900/60 backdrop-blur-sm transition-all duration-300 hover:border-slate-600 hover:${glow.emerald}`}>
        <Badge variant="emerald"><Star className="w-3 h-3" /> Gratis para siempre</Badge>
        <h3 className="mt-4 text-2xl font-black text-white">Plan Gratuito</h3>
        <p className="text-slate-400 text-sm mt-1">Para dar los primeros pasos sin compromiso</p>
        <div className="mt-4 flex items-baseline gap-1">
          <span className="text-4xl font-black text-white">$0</span>
          <span className="text-slate-400 text-sm">para siempre</span>
        </div>
        <ul className="mt-6 space-y-2.5 flex-1">
          <FeatureRow included={true}>Hasta 2 dispositivos</FeatureRow>
          <FeatureRow included={true}>Tablero familiar básico</FeatureRow>
          <FeatureRow included={true}>Pacto familiar interactivo</FeatureRow>
          <FeatureRow included={true}>Reporte semanal por email</FeatureRow>
          <FeatureRow included={false}>Asistente de crianza con IA</FeatureRow>
          <FeatureRow included={false}>Desafíos premium ilimitados</FeatureRow>
          <FeatureRow included={false}>Reportes en PDF / Excel</FeatureRow>
          <FeatureRow included={false}>Alertas de uso excesivo</FeatureRow>
        </ul>
        <LocalFirstBadge />
        <button
          id="family-free-cta"
          onClick={() => onFamilyCheckout?.('monthly')}
          className="mt-6 w-full py-3.5 rounded-2xl border border-slate-600 text-white font-bold text-sm hover:border-slate-400 hover:bg-slate-800 transition-all duration-200 cursor-pointer"
        >
          Comenzar Gratis
        </button>
        <p className="text-center text-slate-600 text-xs mt-3">Sin tarjeta. Sin trucos.</p>
      </div>

      {/* --- PREMIUM --- */}
      <div className={`relative flex flex-col rounded-3xl p-7 border-2 border-teal-500/60 bg-gradient-to-br from-teal-950/40 via-slate-900 to-slate-900 backdrop-blur-sm transition-all duration-300 ${glow.teal} hover:border-teal-400`}>

        {/* Shine animado */}
        <div className="absolute inset-0 rounded-3xl overflow-hidden pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-br from-teal-500/5 via-transparent to-transparent" />
          <div className="absolute -top-1/2 -left-1/2 w-full h-full bg-gradient-to-br from-teal-400/10 via-transparent to-transparent rotate-12 animate-[spin_8s_linear_infinite] opacity-30" />
        </div>

        <div className="relative z-10 flex items-center justify-between">
          <Badge variant="teal"><Sparkles className="w-3 h-3" /> Recomendado</Badge>
          {/* Toggle mensual / anual */}
          <div className="flex bg-slate-800/80 p-1 rounded-xl border border-slate-700 text-xs font-bold gap-0.5">
            <button
              onClick={() => setCycle('monthly')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${cycle === 'monthly' ? 'bg-white text-slate-900' : 'text-slate-400 hover:text-white'}`}
            >
              Mensual
            </button>
            <button
              onClick={() => setCycle('annual')}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 ${cycle === 'annual' ? 'bg-teal-500 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Anual
              {cycle === 'annual' && <span className="bg-amber-400 text-slate-900 text-[9px] px-1.5 py-0.5 rounded-full font-black">-30%</span>}
            </button>
          </div>
        </div>

        <h3 className="relative z-10 mt-4 text-2xl font-black text-white">Premium Familiar</h3>
        <p className="relative z-10 text-slate-400 text-sm mt-1">La experiencia completa de bienestar digital</p>

        <div className="relative z-10 mt-4">
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-black text-teal-300">${displayPrice.toFixed(2)}</span>
            <div>
              <span className="text-slate-400 text-sm block">/mes</span>
              {cycle === 'annual' && (
                <span className="text-teal-400 text-xs font-bold">${annualTotal}/año · ahorras ${((p.monthlyUSD * 12) - annualTotal).toFixed(2)}</span>
              )}
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-teal-500/10 border border-teal-500/20">
            <Zap className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span className="text-teal-300 text-xs font-bold">14 días gratis · Sin tarjeta de crédito</span>
          </div>
        </div>

        <ul className="relative z-10 mt-6 space-y-2.5 flex-1">
          <FeatureRow included={true}>Dispositivos ilimitados para toda la familia</FeatureRow>
          <FeatureRow included={true}>Asistente de crianza empático con IA</FeatureRow>
          <FeatureRow included={true}>Desafíos familiares premium ilimitados</FeatureRow>
          <FeatureRow included={true}>Reportes ejecutivos en PDF y Excel</FeatureRow>
          <FeatureRow included={true}>Alertas preventivas de uso excesivo</FeatureRow>
          <FeatureRow included={true}>Talleres mensuales con psicopedagogos</FeatureRow>
          <FeatureRow included={true}>Soporte prioritario por chat</FeatureRow>
          <FeatureRow included={true}>Modo "tiempo en familia" coordinado</FeatureRow>
        </ul>
        <LocalFirstBadge />

        <button
          id="family-premium-cta"
          onClick={() => onFamilyCheckout?.(cycle)}
          className="relative z-10 mt-6 group w-full py-4 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-white font-black text-sm shadow-xl shadow-teal-500/25 transition-all duration-200 hover:scale-[1.02] active:scale-95 overflow-hidden cursor-pointer"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
          <span className="relative flex items-center justify-center gap-2">
            <Sparkles className="w-4 h-4" />
            Comenzar 14 días gratis
          </span>
        </button>
        <p className="relative z-10 text-center text-slate-500 text-xs mt-3">
          Después, {cycle === 'annual' ? `$${annualTotal}/año` : `$${p.monthlyUSD}/mes`} · Cancela cuando quieras
        </p>
      </div>

    </div>
  );
}

// ─── Sección: CORPORATIVO ────────────────────────────────────────────────────

function CorporatePricing({ onCorporateCheckout }: { onCorporateCheckout?: (seats: number, c: BillingCycle) => void }) {
  const [seats, setSeats]   = useState(25);
  const [cycle, setCycle]   = useState<BillingCycle>('annual');
  const calc = calculateCorporateTotal(seats, cycle);
  const tier = getCorporateTier(seats);
  const isCustom = tier.label === 'Custom';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

      {/* Columna izquierda: tiers */}
      <div className="lg:col-span-2 space-y-4">
        {CORPORATE_TIERS.filter(t => t.label !== 'Custom').map((t) => {
          const active = tier.label === t.label;
          return (
            <div
              key={t.label}
              onClick={() => setSeats(t.minSeats + 5)}
              className={`p-5 rounded-2xl border cursor-pointer transition-all duration-200 ${
                active
                  ? 'border-violet-500/60 bg-gradient-to-br from-violet-950/40 to-slate-900 shadow-[0_0_30px_rgba(139,92,246,0.15)]'
                  : 'border-slate-700/50 bg-slate-900/40 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className={`font-black text-sm ${active ? 'text-violet-300' : 'text-slate-400'}`}>{t.label}</span>
                <Badge variant="violet">{t.minSeats}–{t.maxSeats === Infinity ? '∞' : t.maxSeats} seats</Badge>
              </div>
              <div className="flex items-baseline gap-1">
                <span className={`text-2xl font-black ${active ? 'text-white' : 'text-slate-500'}`}>
                  ${cycle === 'annual' ? t.annualPerSeatUSD : t.monthlyPerSeatUSD}
                </span>
                <span className="text-slate-500 text-xs">/seat/mes</span>
              </div>
              {t.discountPct > 0 && (
                <span className="text-xs text-emerald-400 font-bold mt-1 block">↓ {t.discountPct}% vs precio base</span>
              )}
            </div>
          );
        })}

        {/* Enterprise Custom */}
        <div className={`p-5 rounded-2xl border cursor-pointer transition-all duration-200 ${isCustom ? 'border-amber-500/40 bg-gradient-to-br from-amber-950/20 to-slate-900' : 'border-slate-700/50 bg-slate-900/40 hover:border-slate-600'}`}
          onClick={() => setSeats(1001)}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="font-black text-sm text-amber-300">Enterprise Custom</span>
            <Badge variant="amber">1000+ seats</Badge>
          </div>
          <span className="text-slate-400 text-sm">Precio negociado · SLA 99.9% · White-label</span>
        </div>
      </div>

      {/* Columna derecha: calculadora + CTA */}
      <div className="lg:col-span-3 flex flex-col gap-5">

        {/* Calculadora */}
        <div className="p-6 rounded-2xl border border-slate-700/60 bg-slate-900/60 backdrop-blur-sm">
          <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Calculadora de licencias</p>

          {/* Slider */}
          <div className="mb-4">
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm text-slate-300 font-semibold">Empleados activos</span>
              <span className="text-2xl font-black text-white font-mono">{seats.toLocaleString()}</span>
            </div>
            <input
              id="corp-seats-slider"
              type="range" min="10" max="1500" step="5" value={seats}
              onChange={(e) => setSeats(Number(e.target.value))}
              className="w-full h-2 rounded-lg accent-violet-500 cursor-pointer bg-slate-700"
            />
            <div className="flex justify-between text-[10px] text-slate-600 mt-1 font-mono">
              <span>10</span><span>50</span><span>250</span><span>1000</span><span>1500+</span>
            </div>
          </div>

          {/* Ciclo */}
          <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700 text-xs font-bold gap-0.5 mb-5">
            <button onClick={() => setCycle('monthly')} className={`flex-1 py-2 rounded-lg transition-all cursor-pointer ${cycle === 'monthly' ? 'bg-white text-slate-900' : 'text-slate-400 hover:text-white'}`}>Mensual</button>
            <button onClick={() => setCycle('annual')} className={`flex-1 py-2 rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${cycle === 'annual' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              Anual <span className="bg-amber-400 text-slate-900 text-[9px] px-1.5 py-0.5 rounded-full font-black">-20%</span>
            </button>
          </div>

          {/* Desglose */}
          {!isCustom ? (
            <div className="space-y-2 text-sm border-t border-slate-700 pt-4">
              <div className="flex justify-between text-slate-400">
                <span>Tier activo:</span>
                <span className="font-bold text-violet-300">{tier.label} ({tier.minSeats}–{tier.maxSeats === Infinity ? '∞' : tier.maxSeats} seats)</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Precio por seat:</span>
                <span className="font-bold text-white">{formatUSD(calc.perSeat)}/seat/mes</span>
              </div>
              {cycle === 'annual' && (
                <div className="flex justify-between text-emerald-400 text-xs font-bold">
                  <span>Descuento anual:</span><span>-20% aplicado</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-black border-t border-slate-700 pt-3 mt-2">
                <span className="text-white">Total {cycle === 'annual' ? 'anual' : 'mensual'}:</span>
                <span className="text-violet-300">{formatUSD(calc.total)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500">
                <span>Equivale a:</span>
                <span>{formatUSD(calc.total / (cycle === 'annual' ? 12 : 1))}/mes</span>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-center">
              <p className="text-amber-300 font-black text-sm">+1000 empleados → Precio personalizado</p>
              <p className="text-slate-400 text-xs mt-1">Incluye SLA 99.9%, white-label, onboarding dedicado</p>
            </div>
          )}
        </div>

        {/* Features del tier */}
        <div className="p-6 rounded-2xl border border-slate-700/60 bg-slate-900/60">
          <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Incluido en {tier.label}</p>
          <ul className="space-y-2">
            <FeatureRow included={true}>Panel de bienestar digital del equipo</FeatureRow>
            <FeatureRow included={true}>Alertas de burnout y uso excesivo</FeatureRow>
            <FeatureRow included={true}>Reportes mensuales automáticos</FeatureRow>
            <FeatureRow included={true}>Integración Slack / Microsoft Teams</FeatureRow>
            <FeatureRow included={seats >= 51}>Analytics avanzados + métricas ESG</FeatureRow>
            <FeatureRow included={seats >= 51}>Account manager dedicado</FeatureRow>
            <FeatureRow included={seats >= 251}>Integración SSO + HRIS</FeatureRow>
            <FeatureRow included={seats >= 251}>SLA 99.5% garantizado</FeatureRow>
            <FeatureRow included={seats >= 1001}>White-label / Multi-país</FeatureRow>
            <FeatureRow included={seats >= 1001}>SLA 99.9% + soporte 24/7</FeatureRow>
          </ul>
          <LocalFirstBadge />
        </div>

        {/* CTA */}
        {!isCustom ? (
          <button
            id="corporate-checkout-cta"
            onClick={() => onCorporateCheckout?.(seats, cycle)}
            className="group w-full py-4 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white font-black text-sm shadow-xl shadow-violet-500/20 transition-all duration-200 hover:scale-[1.02] active:scale-95 overflow-hidden relative cursor-pointer"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
            <span className="relative flex items-center justify-center gap-2">
              <Zap className="w-4 h-4" />
              Comenzar prueba de 30 días gratis
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        ) : (
          <button
            id="corporate-enterprise-cta"
            onClick={() => onCorporateCheckout?.(seats, cycle)}
            className="group w-full py-4 rounded-2xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-black text-sm shadow-xl transition-all duration-200 hover:scale-[1.02] cursor-pointer"
          >
            <span className="flex items-center justify-center gap-2">
              <Building2 className="w-4 h-4" /> Hablar con el equipo de ventas
            </span>
          </button>
        )}
        <p className="text-center text-slate-500 text-xs -mt-2">30 días gratis · ROI garantizado en 90 días</p>
      </div>
    </div>
  );
}

// ─── Sección: ESCUELAS ───────────────────────────────────────────────────────

function SchoolPricing({ onSchoolContact }: { onSchoolContact?: (planId: string) => void }) {
  const [track, setTrack] = useState<'privada' | 'publica'>('privada');

  return (
    <div className="space-y-6">

      {/* Selector de track */}
      <div className="flex bg-slate-800/80 p-1.5 rounded-2xl border border-slate-700 max-w-sm mx-auto">
        <button
          onClick={() => setTrack('privada')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${track === 'privada' ? 'bg-emerald-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
        >
          <span className="flex items-center justify-center gap-1.5"><GraduationCap className="w-4 h-4" />Escuela Privada</span>
        </button>
        <button
          onClick={() => setTrack('publica')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer ${track === 'publica' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
        >
          <span className="flex items-center justify-center gap-1.5"><Globe className="w-4 h-4" />Escuela Pública / Ceibal</span>
        </button>
      </div>

      {track === 'privada' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

          {/* PILOTO */}
          <div className="flex flex-col rounded-3xl p-6 border border-slate-700/60 bg-slate-900/60 transition-all hover:border-slate-600">
            <Badge variant="emerald">Gratis · 60 días</Badge>
            <h3 className="mt-4 text-xl font-black text-white">Piloto</h3>
            <p className="text-slate-400 text-xs mt-1">Probá antes de comprometer presupuesto</p>
            <div className="mt-4 flex items-baseline gap-1">
              <span className="text-4xl font-black text-white">$0</span>
            </div>
            <ul className="mt-5 space-y-2 flex-1">
              <FeatureRow included={true}>Hasta 50 alumnos</FeatureRow>
              <FeatureRow included={true}>Panel docente básico</FeatureRow>
              <FeatureRow included={true}>Reportes semanales PDF</FeatureRow>
              <FeatureRow included={true}>Soporte por email</FeatureRow>
              <FeatureRow included={false}>Panel de dirección</FeatureRow>
              <FeatureRow included={false}>Alertas de bullying</FeatureRow>
            </ul>
            <LocalFirstBadge />
            <button
              id="school-pilot-cta"
              onClick={() => onSchoolContact?.('school-pilot')}
              className="mt-5 w-full py-3 rounded-2xl border border-emerald-500/40 text-emerald-400 font-bold text-sm hover:bg-emerald-500/10 transition-all cursor-pointer"
            >
              Solicitar Piloto Gratis
            </button>
          </div>

          {/* BÁSICO */}
          <div className="flex flex-col rounded-3xl p-6 border border-slate-700/60 bg-slate-900/60 transition-all hover:border-emerald-500/40">
            <Badge variant="emerald">Desde 50 alumnos</Badge>
            <h3 className="mt-4 text-xl font-black text-white">Básico</h3>
            <p className="text-slate-400 text-xs mt-1">Para colegios que ya vieron el piloto</p>
            <div className="mt-4">
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black text-emerald-300">$1.50</span>
                <span className="text-slate-400 text-sm">/alumno/año</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">50 alumnos → solo $75/año</p>
            </div>
            <ul className="mt-5 space-y-2 flex-1">
              <FeatureRow included={true}>Alumnos ilimitados</FeatureRow>
              <FeatureRow included={true}>Panel docente</FeatureRow>
              <FeatureRow included={true}>Reportes trimestrales</FeatureRow>
              <FeatureRow included={true}>Alertas de uso</FeatureRow>
              <FeatureRow included={false}>Panel de dirección</FeatureRow>
              <FeatureRow included={false}>Alertas de bullying</FeatureRow>
            </ul>
            <LocalFirstBadge />
            <button
              id="school-basic-cta"
              onClick={() => onSchoolContact?.('school-basic')}
              className="mt-5 w-full py-3 rounded-2xl border border-slate-600 text-white font-bold text-sm hover:bg-slate-800 hover:border-slate-400 transition-all cursor-pointer"
            >
              Solicitar cotización
            </button>
          </div>

          {/* INSTITUCIONAL */}
          <div className={`relative flex flex-col rounded-3xl p-6 border-2 border-emerald-500/50 bg-gradient-to-br from-emerald-950/30 to-slate-900 ${glow.emerald} transition-all`}>
            <Badge variant="emerald"><Star className="w-3 h-3" /> Recomendado</Badge>
            <h3 className="mt-4 text-xl font-black text-white">Institucional</h3>
            <p className="text-slate-400 text-xs mt-1">Para colegios desde 100 alumnos</p>
            <div className="mt-4">
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black text-emerald-300">$2.50</span>
                <span className="text-slate-400 text-sm">/alumno/año</span>
              </div>
              <p className="text-xs text-emerald-400 font-bold mt-1">100 alumnos → $250/año · Menos que una fotocopia</p>
            </div>
            <ul className="mt-5 space-y-2 flex-1">
              <FeatureRow included={true}>Alumnos y dispositivos ilimitados</FeatureRow>
              <FeatureRow included={true}>Panel docente + panel de dirección</FeatureRow>
              <FeatureRow included={true}>Reportes para ministerio/inspectoría</FeatureRow>
              <FeatureRow included={true}>Comunicación familia-escuela</FeatureRow>
              <FeatureRow included={true}>Alertas de bullying digital</FeatureRow>
              <FeatureRow included={true}>Soporte prioritario 24/7</FeatureRow>
              <FeatureRow included={true}>Integración con SIS existente</FeatureRow>
            </ul>
            <LocalFirstBadge />
            <button
              id="school-institutional-cta"
              onClick={() => onSchoolContact?.('school-institutional')}
              className="mt-5 group w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm shadow-lg transition-all duration-200 hover:scale-[1.02] overflow-hidden relative cursor-pointer"
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              <span className="relative">Contactar al equipo</span>
            </button>
            <p className="text-center text-slate-500 text-xs mt-2">Respuesta en menos de 24 horas</p>
          </div>

        </div>
      ) : (
        /* Track Escuela Pública / Ceibal */
        <div className="max-w-2xl mx-auto rounded-3xl border border-blue-500/30 bg-gradient-to-br from-blue-950/20 to-slate-900 p-10 text-center">
          <div className="w-16 h-16 rounded-2xl bg-blue-500/15 flex items-center justify-center mx-auto mb-5">
            <Globe className="w-8 h-8 text-blue-400" />
          </div>
          <Badge variant="teal"><Cpu className="w-3 h-3" /> B2G · Institucional Público</Badge>
          <h3 className="mt-4 text-2xl font-black text-white">Escuelas Públicas y Plan Ceibal</h3>
          <p className="text-slate-400 text-sm mt-3 max-w-md mx-auto">
            Las escuelas públicas tienen un proceso de adquisición estatal. ByeBut puede integrarse
            con la infraestructura de <strong className="text-blue-300">Plan Ceibal</strong> y otras redes públicas —
            con los datos permaneciendo 100% bajo jurisdicción de la institución.
          </p>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
            {[
              { icon: Shield, title: 'Datos en Uruguay', desc: 'Instalación on-premise en servidores del Estado. Nunca salen del país.' },
              { icon: Lock, title: 'LocalFirst por diseño', desc: 'Arquitectura sin centralización en servidores de ByeBut.' },
              { icon: Users, title: 'Proceso de licitación', desc: 'Acompañamos el proceso de compra pública según normativa uruguaya.' },
            ].map((item) => (
              <div key={item.title} className="p-4 rounded-xl bg-blue-500/5 border border-blue-500/15">
                <item.icon className="w-5 h-5 text-blue-400 mb-2" />
                <p className="text-white text-sm font-bold">{item.title}</p>
                <p className="text-slate-400 text-xs mt-1">{item.desc}</p>
              </div>
            ))}
          </div>
          <button
            id="school-public-cta"
            onClick={() => onSchoolContact?.('school-public')}
            className="mt-8 px-8 py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-black text-sm transition-all hover:scale-[1.02] cursor-pointer"
          >
            Solicitar propuesta institucional
          </button>
          <p className="text-slate-500 text-xs mt-2">Respuesta en 48 hs hábiles · Sin costo inicial</p>
        </div>
      )}
    </div>
  );
}

// ─── Componente principal ────────────────────────────────────────────────────

export default function UnifiedPricingComparison({
  segment,
  onSelectPlan,
  onFamilyCheckout,
  onSchoolContact,
  onCorporateCheckout,
}: UnifiedPricingComparisonProps) {
  const [faqOpen, setFaqOpen] = useState<number | null>(null);

  const handleFamilyCheckout = useCallback((c: BillingCycle) => {
    onFamilyCheckout?.(c);
    onSelectPlan?.(`family-premium-${c}`);
  }, [onFamilyCheckout, onSelectPlan]);

  const handleCorporateCheckout = useCallback((seats: number, c: BillingCycle) => {
    onCorporateCheckout?.(seats, c);
  }, [onCorporateCheckout]);

  const handleSchoolContact = useCallback((planId: string) => {
    onSchoolContact?.(planId);
    onSelectPlan?.(planId);
  }, [onSchoolContact, onSelectPlan]);

  // Schema.org
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `ByeBut ${segment === 'family' ? 'Familiar' : segment === 'corporate' ? 'Corporativo' : 'Escuelas'}`,
    offers: segment === 'family' ? [
      { '@type': 'Offer', name: 'Gratuito', price: '0', priceCurrency: 'USD' },
      { '@type': 'Offer', name: 'Premium Familiar', price: `${FAMILY_PRICING.premium.monthlyUSD}`, priceCurrency: 'USD', eligibleDuration: 'P1M' },
    ] : [],
  };

  const segmentLabel = { family: 'Familiar', corporate: 'Corporativo', school: 'Escuelas' }[segment];
  const segmentIcon  = { family: <Heart className="w-4 h-4" />, corporate: <Building2 className="w-4 h-4" />, school: <GraduationCap className="w-4 h-4" /> }[segment];

  const faqs: Record<PricingSegment, Array<{ q: string; a: string }>> = {
    family: [
      { q: '¿Cuánto tiempo dura la prueba?', a: '14 días completos con acceso a todas las funciones Premium. Sin tarjeta de crédito requerida.' },
      { q: '¿Puedo cancelar en cualquier momento?', a: 'Sí. Desde tu panel en un clic, sin llamadas ni burocracia.' },
      { q: '¿Cuántos dispositivos incluye el plan?', a: 'El plan Free cubre 2 dispositivos. Premium cubre dispositivos ilimitados para toda la familia.' },
      { q: '¿Mis hijos pueden ver lo que registro?', a: 'No. ByeBut mide tiempos de pantalla, no contenido. Nunca sabemos qué mensaje escribió tu hijo.' },
    ],
    corporate: [
      { q: '¿Cómo funciona el trial corporativo?', a: '30 días con acceso completo para tu equipo. Un especialista de onboarding te acompaña desde el día 1.' },
      { q: '¿El precio escala automáticamente?', a: 'Sí. El tier se ajusta automáticamente según la cantidad de empleados activos que configures.' },
      { q: '¿Puedo integrar con mi HRIS actual?', a: 'Sí. Integración con BambooHR, Workday, SAP SuccessFactors desde el tier Growth (51+).' },
    ],
    school: [
      { q: '¿Qué pasa después del piloto de 60 días?', a: 'Recibes un informe completo del impacto y una propuesta para continuar. Sin presión.' },
      { q: '¿Los datos de los alumnos salen de la institución?', a: 'No. Nuestra arquitectura LocalFirst mantiene todos los datos bajo el control directo de tu institución.' },
      { q: '¿Cuánto tiempo toma la implementación?', a: 'Tenemos casos de puesta en marcha en menos de 48 horas para colegios privados.' },
    ],
  };

  return (
    <section className="py-20 px-4 relative z-10" id="pricing">
      <SchemaOrg schema={schema} />

      <div className="max-w-6xl mx-auto">

        {/* Header */}
        <div className="text-center mb-14">
          <div className="inline-flex items-center gap-2 mb-4 px-3.5 py-1.5 rounded-full bg-slate-800/80 border border-slate-700 text-slate-300 text-xs font-bold">
            {segmentIcon}
            Planes {segmentLabel} · Transparentes y sin sorpresas
          </div>
          <h2 className="text-3xl md:text-5xl font-black text-white mb-3 tracking-tight">
            Elige el plan perfecto
          </h2>
          <p className="text-slate-400 text-base max-w-xl mx-auto">
            Sin costos ocultos. Sin contratos eternos. Cancela cuando quieras.
          </p>
        </div>

        {/* Contenido por segmento */}
        {segment === 'family'    && <FamilyPricing    onFamilyCheckout={handleFamilyCheckout} />}
        {segment === 'corporate' && <CorporatePricing  onCorporateCheckout={handleCorporateCheckout} />}
        {segment === 'school'    && <SchoolPricing     onSchoolContact={handleSchoolContact} />}

        {/* Garantías */}
        <div className="mt-14 grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { icon: Shield,       label: 'LocalFirst', sub: 'Tus datos bajo tu control' },
            { icon: Zap,          label: 'Sin contratos', sub: 'Cancela cuando quieras' },
            { icon: Lock,         label: 'GDPR / LGPD', sub: 'Compliance certificado' },
            { icon: CheckCircle2, label: 'Soporte real', sub: 'Personas que responden' },
          ].map((g) => (
            <div key={g.label} className="flex items-center gap-3 p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
              <g.icon className="w-5 h-5 text-teal-400 shrink-0" />
              <div>
                <p className="text-white text-sm font-bold">{g.label}</p>
                <p className="text-slate-500 text-xs">{g.sub}</p>
              </div>
            </div>
          ))}
        </div>

        {/* FAQ */}
        <div className="mt-14 max-w-2xl mx-auto">
          <h3 className="text-xl font-black text-white mb-6 text-center">Preguntas frecuentes</h3>
          <div className="space-y-3">
            {faqs[segment].map((faq, i) => (
              <button
                key={i}
                id={`faq-pricing-${segment}-${i}`}
                onClick={() => setFaqOpen(faqOpen === i ? null : i)}
                className="w-full text-left rounded-2xl p-4 bg-slate-900/60 border border-slate-700 hover:border-slate-600 transition-all text-white cursor-pointer"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-bold text-sm">{faq.q}</p>
                  <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${faqOpen === i ? 'rotate-180' : ''}`} />
                </div>
                {faqOpen === i && <p className="text-slate-400 text-sm mt-3 leading-relaxed">{faq.a}</p>}
              </button>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
}
