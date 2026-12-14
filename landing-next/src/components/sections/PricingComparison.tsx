'use client';

/**
 * PricingComparison — Tabla comparativa ByeBut Familia vs alternativas
 * de control parental / bienestar digital, con lectura de ROI.
 *
 * Reglas de honestidad (doctrina del repo):
 * - Precios de competidores = "referencia pública orientativa", con
 *   disclaimer visible. No afirmamos ser "el más barato".
 * - El agente ByeBut es Windows + dashboard web; la fila de plataformas
 *   lo declara — no insinuamos cobertura iOS/Android que no existe.
 * - Sin métricas de ahorro inventadas: el ROI se expresa como costo
 *   por dispositivo, que es calculable desde FAMILY_PRICING.
 */

import { Check, Minus, ArrowRight } from 'lucide-react';
import { FAMILY_PRICING } from '@/lib/pricing';
import Link from 'next/link';

interface ComparisonRow {
  label: string;
  byebut: string;
  competitors: string;
}

const ROWS: ComparisonRow[] = [
  {
    label: 'Precio de entrada',
    byebut: 'Gratis, sin tarjeta',
    competitors: 'Gratis (Family Link) / desde ~$15/año (referencia)',
  },
  {
    label: 'Plan familiar pago',
    byebut: `$${FAMILY_PRICING.premium.monthlyUSD}/mes — hasta ${FAMILY_PRICING.premium.maxDevices} dispositivos`,
    competitors: 'Plan familiar ~$55/año (referencia orientativa)',
  },
  {
    label: 'Dónde corre',
    byebut: 'Agente en Windows + dashboard web',
    competitors: 'Apps Android/iOS/Windows según plan',
  },
  {
    label: 'Privacidad',
    byebut: 'IA y datos procesados en tu dispositivo',
    competitors: 'Procesamiento en la nube del proveedor',
  },
  {
    label: 'Medición de impacto',
    byebut: 'Hábitos, límites y huella CO₂ según módulo',
    competitors: 'Reportes de uso y tiempo de pantalla',
  },
  {
    label: 'Controles',
    byebut: 'Límites de tiempo, horarios, bloques de concentración',
    competitors: 'Filtros, límites y geolocalización según plan',
  },
];

export function PricingComparison() {
  const perDevice =
    FAMILY_PRICING.premium.maxDevices > 0
      ? (FAMILY_PRICING.premium.monthlyUSD / FAMILY_PRICING.premium.maxDevices).toFixed(2)
      : null;

  return (
    <div className="mt-16 max-w-5xl mx-auto">
      <div className="text-center mb-8">
        <h3 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50 tracking-tight">
          ByeBut vs el resto
        </h3>
        <p className="mt-2 text-sm text-zinc-400 max-w-2xl mx-auto">
          Comparativa orientativa frente a las alternativas de control parental y bienestar digital
          más conocidas.
        </p>
      </div>

      {/* ROI strip */}
      <div className="mb-6 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-5 text-center">
        <p className="text-sm text-zinc-300">
          <span className="font-semibold text-emerald-300">ROI inmediato:</span> Premium Familiar a
          ${FAMILY_PRICING.premium.monthlyUSD}/mes cubre hasta {FAMILY_PRICING.premium.maxDevices}{' '}
          dispositivos
          {perDevice && (
            <>
              {' '}
              — menos de <span className="font-semibold text-emerald-300">${perDevice}</span> por
              dispositivo al mes.
            </>
          )}{' '}
          El plan se paga solo si evita una suscripción más cara o baja el consumo.
        </p>
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-zinc-800 text-xs text-zinc-500">
                <th className="text-left px-5 sm:px-8 py-4 font-semibold">Característica</th>
                <th className="text-left px-4 py-4 font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    ByeBut
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                      Recomendado
                    </span>
                  </span>
                </th>
                <th className="text-left px-4 py-4 font-semibold">Alternativas*</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr
                  key={row.label}
                  className="border-b border-zinc-800/60 last:border-0 hover:bg-zinc-800/20 transition-colors"
                >
                  <td className="px-5 sm:px-8 py-4 font-semibold text-zinc-100 whitespace-nowrap">
                    {row.label}
                  </td>
                  <td className="px-4 py-4 text-zinc-200 text-xs sm:text-sm leading-relaxed bg-emerald-500/[0.05]">
                    <span className="inline-flex items-start gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      {row.byebut}
                    </span>
                  </td>
                  <td className="px-4 py-4 text-zinc-400 text-xs sm:text-sm leading-relaxed">
                    <span className="inline-flex items-start gap-1.5">
                      <Minus className="w-3.5 h-3.5 text-zinc-600 shrink-0 mt-0.5" />
                      {row.competitors}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-3 text-[11px] text-zinc-500 text-center leading-relaxed">
        *Precios de referencia públicos y orientativos (Family Link, Qustodio, Kaspersky Safe Kids y
        similares); pueden variar por región, promociones y características de cada plan. Verificá
        siempre en el sitio oficial del proveedor.
      </p>

      <div className="mt-6 text-center">
        <Link
          href="/pricing"
          className="inline-flex items-center gap-2 text-sm font-medium text-emerald-400 hover:text-emerald-300 transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          Ver todos los planes, incluidas las opciones para empresas
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
