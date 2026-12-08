import type { Metadata } from 'next';
import Link from 'next/link';
import {
  CORPORATE_TIERS,
  PERFORMANCE_PRICING,
  HYBRID_PRICING,
  formatUSD,
} from '@byebut/pricing';

export const metadata: Metadata = {
  title: 'ByeBut for Business | Eficiencia energética + ESG + Bienestar digital',
  description:
    'Plataforma B2B de ByeBut: gestión energética de dispositivos (BEDS-2026), reportes ESG con evidencia auditable y bienestar corporativo. Piloto de 30 días.',
  keywords: [
    'eficiencia energética empresarial',
    'ESG reporting',
    'gestión de flotas de dispositivos',
    'bienestar corporativo',
    'DOOH',
    'sostenibilidad',
  ],
  openGraph: {
    title: 'ByeBut for Business',
    description:
      'Eficiencia energética + ESG + bienestar digital para tu industria. Piloto de 30 días.',
    url: 'https://byebut.com/for-business',
    type: 'website',
  },
};

const VERTICALS = [
  {
    name: 'Energía & Flotas (BEDS-2026)',
    desc: 'Telemetría, comandos y evidencia MRV por dispositivo para pantallas, TVs y equipos. Estándar abierto con one-pager público.',
    href: '/beds/onepager',
    tag: 'Más maduro',
  },
  {
    name: 'Enterprise',
    desc: 'Bienestar de equipos, ESG reporting y NFTs de reconocimiento para empleados. Dashboards por rol ya en producción.',
    href: '/enterprise',
    tag: 'Alta prioridad',
  },
  {
    name: 'Government',
    desc: 'Métricas de impacto y cumplimiento para organismos públicos. Reportes exportables.',
    href: '/government',
    tag: 'En desarrollo',
  },
];

const PERFORMANCE_ROWS = Object.values(PERFORMANCE_PRICING).filter(
  (p) => p.segment !== undefined
);
const HYBRID_ROWS = Object.values(HYBRID_PRICING);

export default function ForBusinessPage() {
  return (
    <main className="min-h-screen bg-[#09090b] text-white">
      {/* Hero */}
      <section className="mx-auto max-w-5xl px-6 pb-16 pt-24 text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan-300">
          ByeBut for Business
        </p>
        <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
          Eficiencia energética, ESG y bienestar —{' '}
          <span className="text-cyan-300">con evidencia, no estimaciones</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-zinc-400">
          Una plataforma que mide el consumo real de tus dispositivos, genera reportes ESG
          auditables y mejora el bienestar de tus equipos. Sin dashboards que mienten:
          cada número viene de telemetría firmada.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/contact"
            className="rounded-lg bg-cyan-500 px-6 py-3 text-sm font-semibold text-black transition hover:bg-cyan-400"
          >
            Solicitar piloto de 30 días
          </Link>
          <Link
            href="/beds/onepager"
            className="rounded-lg border border-white/15 px-6 py-3 text-sm font-semibold text-zinc-200 transition hover:border-cyan-400/60 hover:text-cyan-300"
          >
            Ver one-pager técnico BEDS-2026
          </Link>
        </div>
      </section>

      {/* Verticales */}
      <section className="mx-auto max-w-5xl px-6 py-12">
        <h2 className="text-2xl font-bold tracking-tight">Por industria</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {VERTICALS.map((v) => (
            <Link
              key={v.name}
              href={v.href}
              className="group rounded-xl border border-white/10 bg-white/[0.03] p-5 transition hover:border-cyan-400/50"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-zinc-100 group-hover:text-cyan-300">{v.name}</h3>
                <span className="rounded-full border border-cyan-400/30 px-2 py-0.5 text-[10px] uppercase tracking-wider text-cyan-300">
                  {v.tag}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{v.desc}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Pricing: 3 modelos reales del SSOT */}
      <section className="mx-auto max-w-6xl px-6 py-12">
        <h2 className="text-2xl font-bold tracking-tight">Modelos de pricing</h2>
        <p className="mt-2 text-sm text-zinc-500">
          Tres modelos reales ya operativos en la plataforma — elegís el que matchea tu
          estructura de costos.
        </p>

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          {/* Seat-based */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
            <h3 className="font-semibold text-zinc-100">Por asiento (seat-based)</h3>
            <p className="mt-1 text-xs text-zinc-500">Corporate / equipos</p>
            <ul className="mt-4 space-y-2 text-sm text-zinc-300">
              {CORPORATE_TIERS.filter((t) => t.label !== 'Custom').map((t) => (
                <li key={t.label} className="flex justify-between border-b border-white/5 pb-2">
                  <span>
                    {t.label}{' '}
                    <span className="text-zinc-500">
                      ({t.minSeats}–{t.maxSeats === Infinity ? '∞' : t.maxSeats} seats)
                    </span>
                  </span>
                  <span className="font-mono text-cyan-300">
                    {formatUSD(t.annualPerSeatUSD)}/seat/año
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-zinc-500">
              Desde {formatUSD(8)}/seat/mes en plan anual. Trial de 7 días.
            </p>
          </div>

          {/* Performance-based */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
            <h3 className="font-semibold text-zinc-100">Por resultado (performance)</h3>
            <p className="mt-1 text-xs text-zinc-500">Pagás por ahorro medido, no por licencia</p>
            <ul className="mt-4 space-y-3 text-sm text-zinc-300">
              {PERFORMANCE_ROWS.map((p) => (
                <li key={p.segment} className="border-b border-white/5 pb-2">
                  <div className="flex justify-between">
                    <span className="capitalize">{p.segment}</span>
                    <span className="font-mono text-cyan-300">
                      {p.unitType === 'kwh' ? `$${p.perUnitUSD}/kWh` : `$${p.perUnitUSD}/tCO₂`}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{p.description}</p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-zinc-500">
              Setup desde {formatUSD(2000)} + base mensual. Garantía de ahorro mínima por segmento.
            </p>
          </div>

          {/* Hybrid */}
          <div className="rounded-xl border border-cyan-400/30 bg-cyan-400/[0.04] p-6">
            <h3 className="font-semibold text-zinc-100">Híbrido (suscripción + share)</h3>
            <p className="mt-1 text-xs text-zinc-500">Lo más pedido por enterprise</p>
            <ul className="mt-4 space-y-3 text-sm text-zinc-300">
              {HYBRID_ROWS.map((p) => (
                <li key={p.segment} className="border-b border-white/5 pb-2">
                  <div className="flex justify-between">
                    <span className="capitalize">{p.segment}</span>
                    <span className="font-mono text-cyan-300">
                      {formatUSD(p.monthlyBaseUSD)}/mes + {formatUSD(p.perUnitUSD)}/{p.unitType}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{p.description}</p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-zinc-500">
              Share del ahorro energético (hasta 10%) o fee por unidad — combina predecibilidad
              con alineación de incentivos.
            </p>
          </div>
        </div>
      </section>

      {/* Piloto */}
      <section className="mx-auto max-w-3xl px-6 py-16 text-center">
        <h2 className="text-2xl font-bold tracking-tight">Empezá con un piloto de 30 días</h2>
        <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400">
          Piloto acotado a una zona, piso o flota chica. Salís con un reporte de impacto medido
          — números reales, no proyecciones. Si no convence, no hay lock-in.
        </p>
        <Link
          href="/contact"
          className="mt-6 inline-block rounded-lg bg-cyan-500 px-8 py-3 text-sm font-semibold text-black transition hover:bg-cyan-400"
        >
          Hablar con el equipo
        </Link>
        <p className="mt-4 text-xs text-zinc-600">
          ¿Querés el detalle técnico del estándar?{' '}
          <Link href="/beds/onepager" className="text-cyan-400 hover:underline">
            One-pager BEDS-2026
          </Link>
        </p>
      </section>
    </main>
  );
}
