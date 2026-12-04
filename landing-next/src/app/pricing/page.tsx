import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldCheck, RotateCcw, BadgeDollarSign } from 'lucide-react';
import { HeaderSegmentedTheme } from '@/components/sections/HeaderSegmentedTheme';
import { FooterPremium } from '@/components/sections/FooterPremium';
import { PricingExplorer } from '@/components/sections/PricingExplorer';
import { DATA_PRICING } from '@/lib/pricing';

export const metadata: Metadata = {
  title: 'Precios | ByeBut — Planes para familias, escuelas y organizaciones',
  description:
    'Precios transparentes de ByeBut: planes para personas y familias, escuelas por alumno/año y organizaciones por persona. Sin costos ocultos, con probá gratis y cancelación cuando quieras.',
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
      'Planes claros para familias, escuelas y organizaciones. Sin costos ocultos. Probá gratis.',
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
    area: 'Hogar y familias',
    market: 'USD 3 – 15 / mes',
    byeBut: 'USD 0 – 10 / mes · incluye impacto ecológico',
  },
  {
    area: 'Equipos y oficinas',
    market: 'USD 2 – 30 / persona',
    byeBut: 'USD 6 – 10 / persona según escala',
  },
  {
    area: 'Sostenibilidad ESG',
    market: 'USD 4.000 – 12.000 / mes',
    byeBut: 'Desde USD 300 / mes + ahorro medido',
  },
  {
    area: 'Educación',
    market: 'Solo cotización',
    byeBut: 'USD 25 – 35 / alumno/año · piloto 60d',
  },
];

const TRUST_ITEMS = [
  {
    icon: ShieldCheck,
    title: 'Privacidad por diseño',
    text: 'Tus datos nunca se venden ni se usan para publicidad.',
  },
  {
    icon: RotateCcw,
    title: 'Cancelarás cuando quieras',
    text: 'Sin permanencia. Baja inmediata desde tu cuenta.',
  },
  {
    icon: BadgeDollarSign,
    title: 'Precio ligado al ahorro',
    text: 'En organizaciones, se comparte solo cuando medís ahorro real.',
  },
];

export default function PricingPage() {
  return (
    <main className="public-page antialiased bg-[#09090b] min-h-screen">
      <HeaderSegmentedTheme segment="families" />

      {/* Hero */}
      <section className="bg-[#09090b] border-b border-zinc-800/60 text-zinc-100 py-10 sm:py-12 md:py-14">
        <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12 text-center">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.05] text-zinc-50">
            Planes y precios
          </h1>
          <p className="mt-3 text-base sm:text-lg text-zinc-400 max-w-3xl mx-auto font-normal">
            Para personas y familias, escuelas, organizaciones y sostenibilidad.
          </p>
        </div>
      </section>

      {/* Tablas de precios completas (SSOT @byebut/pricing) */}
      <section className="relative py-8 sm:py-10 bg-[#09090b] text-zinc-100">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <PricingExplorer segment={null} showAudienceTabs />
        </div>
      </section>

      {/* Motor de Tasación API — acceso por API key (B2B) */}
      <section className="py-12 sm:py-16 bg-[#09090b] border-t border-zinc-800/60">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-6">
            <div className="flex-1">
              <span className="inline-block px-3 py-1 rounded-full text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 mb-3">
                API para desarrolladores
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-zinc-50">
                Motor de Tasación — proyecciones con accuracy medido
              </h2>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                API REST para predecir y valuar por dominio: forecasts de contexto de negocio,
                predict one-shot por dominio y métricas de accuracy reales del motor.
              </p>
            </div>
            <div className="md:text-right shrink-0">
              <p className="text-3xl font-bold text-zinc-50">
                USD {DATA_PRICING.apiAccess.monthlyFeeUSD}
                <span className="text-sm font-medium text-zinc-500">/mes</span>
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                {(DATA_PRICING.apiAccess.apiCallsIncluded ?? 0).toLocaleString('en-US')} calls
                incluidas · USD {DATA_PRICING.apiAccess.overagePerCallUSD} por call extra
              </p>
              <Link
                href="/tasacion"
                className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 text-zinc-950 hover:bg-emerald-400 text-sm font-semibold transition-colors"
              >
                Ver documentación
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Comparativa de mercado */}
      <section className="py-20 sm:py-28 bg-[#09090b] text-zinc-100 border-t border-zinc-800/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mb-12">
            <span className="inline-block px-4 py-1.5 rounded-full text-xs font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 mb-4">
              Contexto de mercado
            </span>
            <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-zinc-50">
              Cómo nos ubicamos <span className="text-zinc-500">en el mercado</span>
            </h2>
            <p className="mt-5 text-base sm:text-lg text-zinc-400 font-normal leading-relaxed">
              Comparamos nuestros precios con los rangos habituales de cada categoría. No todas las
              soluciones son equivalentes: ByeBut suma bienestar digital, medición de impacto y
              opciones de compensación ecológica.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
            {/* Vista móvil (<640px): cards apiladas sin scroll horizontal */}
            <div className="sm:hidden divide-y divide-zinc-800/70">
              {MARKET_ROWS.map((row, idx) => (
                <div
                  key={row.area}
                  className={`p-4 space-y-1.5 ${idx === 0 ? 'bg-emerald-500/[0.05]' : ''}`}
                >
                  <div className="text-sm font-semibold text-zinc-100">{row.area}</div>
                  <div className="text-xs text-zinc-500">Mercado: {row.market}</div>
                  <div className="text-xs text-emerald-300 font-medium">ByeBut: {row.byeBut}</div>
                </div>
              ))}
            </div>

            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-xs text-zinc-500">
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
                      className={`border-b border-zinc-800/60 last:border-0 ${
                        idx === 0 ? 'bg-emerald-500/[0.05]' : ''
                      }`}
                    >
                      <td className="px-5 sm:px-8 py-4 font-semibold text-zinc-100">{row.area}</td>
                      <td className="px-4 py-4 text-zinc-500">{row.market}</td>
                      <td className="px-4 py-4 text-emerald-300 font-medium">{row.byeBut}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="mt-4 text-[11px] text-zinc-500 text-center max-w-3xl mx-auto">
            * Rangos orientativos relevados de precios públicos y propuestas comerciales del sector
            (octubre 2026). Las prestaciones de cada proveedor varían; la comparación es de orden de
            magnitud, no de equivalencia 1:1.
          </p>
        </div>
      </section>

      {/* Confianza */}
      <section className="py-16 bg-[#09090b] border-t border-zinc-800/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TRUST_ITEMS.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6"
              >
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5 text-emerald-400" />
                </div>
                <h3 className="font-display text-base font-semibold text-zinc-100 mb-2">{title}</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{text}</p>
              </div>
            ))}
          </div>

          <div className="mt-12 text-center">
            <p className="text-sm text-zinc-400 mb-5">¿Tenés dudas sobre qué plan te conviene?</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg bg-emerald-500 text-zinc-950 hover:bg-emerald-400 font-semibold text-sm transition-colors"
              >
                Empezar gratis
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg border border-zinc-700 text-zinc-200 hover:border-zinc-500 font-semibold text-sm transition-colors"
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
