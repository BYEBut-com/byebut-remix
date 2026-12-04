/**
 * VerticalPricingSection — Sección de precios para landings verticales.
 *
 * Mismo SSOT que la home (@byebut/pricing vía @/lib/pricing-view),
 * con el estilo zinc/emerald dark del resto del sitio. Elimina precios
 * hardcodeados que divergían del resto del sitio.
 */

import Link from 'next/link';
import { Check } from 'lucide-react';
import type { Segment } from '@/lib/segments';
import { audienceForSegment, getPricingTables, AUDIENCE_LABELS } from '@/lib/pricing-view';
import { SPACING } from '@/lib/design-constants';

interface VerticalPricingSectionProps {
  segment: Segment;
  title?: string;
  subtitle?: string;
}

const CTA_HREFS: Record<string, string> = {
  schools: '/contact?type=schools',
  enterprise: '/contact?type=enterprise',
  families: '/signup',
};

const ACCENT = {
  border: 'border-emerald-500',
  badge: 'text-emerald-300 bg-emerald-500/10 border border-emerald-500/30',
  button:
    'bg-emerald-500 text-zinc-950 hover:bg-emerald-400 font-semibold rounded-lg',
} as const;

export function VerticalPricingSection({ segment, title, subtitle }: VerticalPricingSectionProps) {
  const audience = audienceForSegment(segment);
  const tables = getPricingTables(segment, 'USD');
  const table = tables.find((t) => t.audience === audience) ?? tables[0];
  const accent = ACCENT;

  if (!table) return null;

  const heading =
    title ??
    (segment === 'schools'
      ? 'Precios diseñados para presupuestos educativos'
      : `Precios para ${AUDIENCE_LABELS[audience].toLowerCase()}`);
  const sub =
    subtitle ??
    (segment === 'schools'
      ? 'Modelo simple por alumno con piloto para instituciones'
      : 'Planes transparentes, sin costos ocultos');

  return (
    <section
      id="precios"
      className={`${SPACING.section} bg-transparent text-zinc-100 border-t border-zinc-800/60`}
    >
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        <div className="text-center mb-12">
          <h2 className="font-display text-3xl font-bold text-zinc-50 tracking-tight mb-4">
            {heading}
          </h2>
          <p className="text-base sm:text-lg text-zinc-400 max-w-3xl mx-auto leading-relaxed">
            {sub}
          </p>
        </div>

        {table.plans.length > 0 ? (
          <div
            className={`grid gap-8 ${
              table.plans.length >= 4
                ? 'md:grid-cols-2 xl:grid-cols-4'
                : table.plans.length === 3
                  ? 'md:grid-cols-3'
                  : 'md:grid-cols-2'
            }`}
          >
            {table.plans.map((plan, idx) => (
              <div
                key={plan.id}
                className={`bg-zinc-900/50 border border-zinc-800 rounded-xl p-8 flex flex-col transition-colors hover:border-zinc-700 ${
                  plan.popular ? `border-2 ${accent.border}` : ''
                }`}
              >
                {plan.popular && (
                  <div
                    className={`font-semibold mb-2 text-xs ${accent.badge} inline-block px-3 py-1 rounded-full w-fit`}
                  >
                    Más Popular
                  </div>
                )}
                <h3 className="font-display text-2xl font-bold text-zinc-100 mb-2">{plan.name}</h3>
                <p className="text-zinc-400 mb-4 text-sm min-h-[40px]">{plan.description}</p>
                <div className="font-display text-3xl font-bold text-zinc-50 mb-1">
                  {plan.price}
                  {plan.priceSuffix && (
                    <span className="text-base text-zinc-500 font-medium"> {plan.priceSuffix}</span>
                  )}
                </div>
                {plan.annualNote && (
                  <p className="text-xs text-emerald-400 font-medium mb-4">{plan.annualNote}</p>
                )}
                {!plan.annualNote && <div className="mb-4" />}
                <ul className="space-y-3 mb-6 flex-1">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start text-sm text-zinc-300">
                      <Check className="w-5 h-5 text-emerald-400 mr-2 shrink-0 mt-0.5" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  href={plan.ctaHref}
                  className={`block text-center py-3 transition-colors ${accent.button}`}
                >
                  {plan.cta}
                </Link>
              </div>
            ))}
          </div>
        ) : table.seatTiers && table.seatTiers.length > 0 ? (
          <>
            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
              {table.seatTiers.map((tier, idx) => (
                <div
                  key={tier.label}
                  className={`bg-zinc-900/50 border border-zinc-800 rounded-xl p-6 transition-colors hover:border-zinc-700 ${
                    idx === 1 ? `border-2 ${accent.border}` : ''
                  }`}
                >
                  {idx === 1 && (
                    <div
                      className={`font-semibold mb-2 text-xs ${accent.badge} inline-block px-3 py-1 rounded-full`}
                    >
                      Recomendado
                    </div>
                  )}
                  <h3 className="font-display text-xl font-bold text-zinc-100">{tier.label}</h3>
                  <p className="text-sm text-zinc-500 mb-4">{tier.seats} personas</p>
                  <div className="font-display text-2xl font-bold text-zinc-50 mb-1">
                    {tier.monthlyPerSeat}
                  </div>
                  <div className="text-xs text-zinc-500 mb-4">{tier.annualPerSeat}</div>
                  {tier.annualSavingsPct > 0 && (
                    <p className="text-xs text-emerald-400 font-medium mb-3">
                      Ahorro anual del {tier.annualSavingsPct}%
                    </p>
                  )}
                  <Link
                    href={CTA_HREFS[segment] ?? '/contact'}
                    className={`block text-center py-2.5 text-sm transition-colors ${accent.button}`}
                  >
                    {tier.label === 'Custom' ? 'Contactar ventas' : 'Comenzar'}
                  </Link>
                </div>
              ))}
            </div>
            {table.segmentModels && table.segmentModels.length > 0 && (
              <div className="mt-12">
                <h3 className="font-display text-xl font-bold text-zinc-100 text-center mb-6">
                  Modelos según tu actividad
                </h3>
                <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-zinc-800 text-xs tracking-wider text-zinc-500">
                          <th className="text-left px-6 py-4 font-semibold">Actividad</th>
                          <th className="text-left px-4 py-4 font-semibold">Base</th>
                          <th className="text-left px-4 py-4 font-semibold">Por unidad</th>
                          <th className="text-left px-4 py-4 font-semibold">Condiciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {table.segmentModels.map((row) => (
                          <tr
                            key={row.segmentLabel}
                            className="border-b border-zinc-800/60 last:border-0"
                          >
                            <td className="px-6 py-4 font-semibold text-zinc-100 whitespace-nowrap">
                              {row.segmentLabel}
                            </td>
                            <td className="px-4 py-4 text-zinc-300 whitespace-nowrap">
                              {row.base}
                            </td>
                            <td className="px-4 py-4 text-zinc-300 whitespace-nowrap">
                              {row.perUnit}
                            </td>
                            <td className="px-4 py-4 text-zinc-500 text-xs leading-relaxed">
                              {row.unit}
                              <br />
                              {row.extras}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : null}

        {table.footnote && (
          <p className="mt-8 text-center text-xs text-zinc-500">{table.footnote}</p>
        )}

        <div className="mt-10 text-center">
          <Link
            href={CTA_HREFS[segment] ?? '/contact'}
            className={`inline-flex items-center gap-2 px-8 py-4 transition-colors ${accent.button}`}
          >
            {segment === 'schools' ? 'Iniciar piloto' : 'Solicitar propuesta'}
          </Link>
        </div>
      </div>
    </section>
  );
}
