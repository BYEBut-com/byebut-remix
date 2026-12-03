import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, RotateCcw, BadgeDollarSign } from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { PricingExplorer } from '@/components/sections/PricingExplorer';
import { GRADIENTS } from '@/lib/design-constants';
import { DATA_PRICING } from '@/lib/pricing';

export const metadata: Metadata = {
  title: 'Precios | ByeBut — Planes para familias, escuelas y organizaciones',
  description:
    'Precios transparentes de ByeBut: planes para personas y familias, escuelas por alumno/año y organizaciones por persona. Sin costos ocultos, con prueba gratis y cancelación cuando quieras.',
  keywords: [
    'precios byeBut',
    'planes bienestar digital',
    'control parental precio',
    'software escuelas precio',
    'bienestar laboral precio',
    'ESG certificación precio',
  ],
  openGraph: {
    title: 'Precios | ByeBut',
    description:
      'Planes claros para familias, escuelas y organizaciones. Sin costos ocultos. Prueba gratis.',
    url: 'https://byebut.com/pricing',
    type: 'website',
  },
  alternates: { canonical: 'https://byebut.com/pricing' },
};

export const dynamic = 'force-dynamic';

/**
 * Comparativa de mercado — rangos orientativos relevados de precios públicos
 * y cotizaciones de mercado (investigación interna 2026-10-29,
 * docs/COMPETITOR_ANALYSIS_PRICING_2026-10-29.md y docs/PRICING_COMPETITIVE_ANALYSIS.md).
 * No incluye tecnicismos ni nombres de productos de terceros en la tabla;
 * la aclaración final mantiene la comparación honesta.
 */
const MARKET_ROWS: Array<{ area: string; market: string; byeBut: string }> = [
  {
    area: 'Bienestar digital para el hogar',
    market: 'USD 3 a 15 por mes según funciones',
    byeBut:
      'USD 7 a 10 por mes (hay plan gratis) — e incluye medición de impacto y compensación ecológica',
  },
  {
    area: 'Bienestar y organización para equipos',
    market: 'USD 2 a 30 por persona/mes',
    byeBut: 'USD 10 a 6 por persona/mes según escala del equipo',
  },
  {
    area: 'Sostenibilidad y reportes para empresas',
    market: 'USD 4.000 a 12.000 por mes, cotización',
    byeBut: 'Desde USD 300 por mes + parte del ahorro medido',
  },
  {
    area: 'Gestión responsable en educación',
    market: 'Por cotización, sin precio público estándar',
    byeBut: 'USD 25 a 35 por alumno/año, con piloto de 60 días',
  },
];

const TRUST_ITEMS = [
  {
    icon: ShieldCheck,
    title: 'Privacidad por diseño',
    text: 'Los datos del hogar y de los menores nunca se venden ni se usan para publicidad.',
  },
  {
    icon: RotateCcw,
    title: 'Cancelás cuando quieras',
    text: 'Sin permanencia ni letra chica. La baja es inmediata desde tu cuenta.',
  },
  {
    icon: BadgeDollarSign,
    title: 'Precio que baja con el ahorro',
    text: 'En organizaciones, parte del precio se comparte solo cuando medís ahorro real.',
  },
];

export default function PricingPage() {
  return (
    <main className="public-page antialiased bg-[#070A12] min-h-screen">
      <HeaderSegmentedTheme segment="families" />

      {/* Hero */}
      <section
        className={`bg-gradient-to-br ${GRADIENTS.families?.hero ?? 'from-emerald-600 to-teal-700'} text-white py-10 sm:py-12 md:py-14`}
      >
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-[1.05]">
            Planes y precios
          </h1>
          <p className="mt-3 text-base sm:text-lg text-white/85 max-w-3xl mx-auto font-light">
            Para personas y familias, escuelas, organizaciones y sostenibilidad.
          </p>
        </div>
      </section>

      {/* Tablas de precios completas (SSOT @byebut/pricing) */}
      <section className="relative py-8 sm:py-10 bg-[#050811] text-white">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <PricingExplorer segment={null} showAudienceTabs />
        </div>
      </section>

      {/* Motor de Tasación API — acceso por API key (B2B) */}
      <section className="py-12 sm:py-16 bg-[#070A12] border-t border-white/5">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-white/10 bg-[#0D1220]/80 backdrop-blur-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-6">
            <div className="flex-1">
              <span className="inline-block px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-widest text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 mb-3">
                API para desarrolladores
              </span>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                Motor de Tasación — proyecciones con accuracy medido
              </h2>
              <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                API REST para predecir y valuar por dominio: forecasts de contexto de negocio,
                predict one-shot por dominio y métricas de accuracy reales del motor.
              </p>
            </div>
            <div className="md:text-right shrink-0">
              <p className="text-3xl font-black text-white">
                USD {DATA_PRICING.apiAccess.monthlyFeeUSD}
                <span className="text-sm font-medium text-slate-400">/mes</span>
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {(DATA_PRICING.apiAccess.apiCallsIncluded ?? 0).toLocaleString('en-US')} calls
                incluidas · USD {DATA_PRICING.apiAccess.overagePerCallUSD} por call extra
              </p>
              <Link
                href="/tasacion"
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-bold transition-colors"
              >
                Ver documentación
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Comparativa de mercado */}
      <section className="py-20 sm:py-28 bg-[#0A0F1E] text-white border-t border-white/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mb-12">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest text-cyan-300 bg-cyan-500/10 border border-cyan-500/20 mb-4">
              Contexto de mercado
            </span>
            <h2 className="text-3xl sm:text-5xl font-black tracking-tight uppercase leading-[1.1]">
              Cómo nos ubicamos <span className="text-slate-500">en el mercado</span>
            </h2>
            <p className="mt-5 text-base sm:text-lg text-slate-300 font-light leading-relaxed">
              Comparamos nuestros precios con los rangos habituales de cada categoría. No todas las
              soluciones son equivalentes: ByeBut suma bienestar digital, medición de impacto y
              opciones de compensación ecológica.
            </p>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#0D1220]/80 backdrop-blur-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                    <th className="text-left px-5 sm:px-8 py-4 font-semibold">Área</th>
                    <th className="text-left px-4 py-4 font-semibold">
                      Rango habitual del mercado
                    </th>
                    <th className="text-left px-4 py-4 font-semibold">ByeBut</th>
                  </tr>
                </thead>
                <tbody>
                  {MARKET_ROWS.map((row, idx) => (
                    <tr
                      key={row.area}
                      className={`border-b border-white/5 last:border-0 ${
                        idx === 0 ? 'bg-emerald-500/[0.03]' : ''
                      }`}
                    >
                      <td className="px-5 sm:px-8 py-4 font-semibold text-white">{row.area}</td>
                      <td className="px-4 py-4 text-slate-400">{row.market}</td>
                      <td className="px-4 py-4 text-emerald-200 font-medium">{row.byeBut}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="mt-4 text-[11px] text-slate-500 text-center max-w-3xl mx-auto">
            * Rangos orientativos relevados de precios públicos y propuestas comerciales del sector
            (octubre 2026). Las prestaciones de cada proveedor varían; la comparación es de orden de
            magnitud, no de equivalencia 1:1.
          </p>
        </div>
      </section>

      {/* Confianza */}
      <section className="py-16 bg-[#050811] border-t border-white/5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TRUST_ITEMS.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-xl"
              >
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="text-base font-bold text-white mb-2">{title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 text-center">
            <p className="text-sm text-slate-400 mb-5">¿Tenés dudas sobre qué plan te conviene?</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300 shadow-[0_0_25px_rgba(16,185,129,0.3)]"
              >
                Empezar gratis
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-white/20 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300"
              >
                Hablar con una persona
              </Link>
            </div>
          </div>
        </div>
      </section>

      <FooterPremium />
    </main>
  );
}
