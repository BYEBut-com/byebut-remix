/**
 * VerticalPricingSection — Sección de precios para landings verticales.
 *
 * Mismo SSOT que la home (@byebut/pricing vía @/lib/pricing-view),
 * con el estilo claro de las páginas de segmento. Elimina precios
 * hardcodeados que divergían del resto del sitio.
 */

import Link from 'next/link';
import { Check } from 'lucide-react';
import type { Segment } from '@/lib/segments';
import { audienceForSegment, getPricingTables, AUDIENCE_LABELS } from '@/lib/pricing-view';
import { GRADIENTS, SPACING } from '@/lib/design-constants';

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

function accentFor(segment: Segment): { border: string; badge: string; button: string } {
  switch (segment) {
    case 'schools':
      return {
        border: 'border-purple-500',
        badge: 'text-purple-700 bg-purple-100',
        button: 'bg-purple-600 hover:bg-purple-700',
      };
    case 'families':
      return {
        border: 'border-emerald-500',
        badge: 'text-emerald-700 bg-emerald-100',
        button: 'bg-emerald-600 hover:bg-emerald-700',
      };
    default:
      return {
        border: 'border-indigo-500',
        badge: 'text-indigo-700 bg-indigo-100',
        button: 'bg-indigo-600 hover:bg-indigo-700',
      };
  }
}

export function VerticalPricingSection({ segment, title, subtitle }: VerticalPricingSectionProps) {
  const audience = audienceForSegment(segment);
  const tables = getPricingTables(segment, 'USD');
  const table = tables.find((t) => t.audience === audience) ?? tables[0];
  const accent = accentFor(segment);
  const gradient = GRADIENTS[segment]?.hero ?? GRADIENTS.enterprise.hero;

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
    <section id="precios" className={`${SPACING.section} bg-gray-50`}>
      <div className="w-full max-w-7xl mx-auto px-6 sm:px-8 lg:px-12">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-bold text-gray-900 mb-4">{heading}</h2>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto">{sub}</p>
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
                className={`bg-white rounded-2xl shadow-lg p-8 flex flex-col ${
                  plan.popular ? `border-2 ${accent.border}` : ''
                }`}
              >
                {plan.popular && (
                  <div
                    className={`font-semibold mb-2 text-sm ${accent.badge} inline-block px-3 py-1 rounded-full w-fit`}
                  >
                    Más Popular
                  </div>
                )}
                <h3 className="text-2xl font-bold text-gray-900 mb-2">{plan.name}</h3>
                <p className="text-gray-600 mb-4 text-sm min-h-[40px]">{plan.description}</p>
                <div className="text-3xl font-bold text-slate-900 mb-1">
                  {plan.price}
                  {plan.priceSuffix && (
                    <span className="text-base text-gray-500 font-medium"> {plan.priceSuffix}</span>
                  )}
                </div>
                {plan.annualNote && (
                  <p className="text-xs text-emerald-700 font-medium mb-4">{plan.annualNote}</p>
                )}
                {!plan.annualNote && <div className="mb-4" />}
                <ul className="space-y-3 mb-6 flex-1">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start text-sm text-gray-700">
                      <Check className="w-5 h-5 text-green-500 mr-2 shrink-0 mt-0.5" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  href={plan.ctaHref}
                  className={`block text-center text-white py-3 rounded-lg font-semibold hover:opacity-90 transition-opacity ${accent.button}`}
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
                  className={`bg-white rounded-2xl shadow-lg p-6 ${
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
                  <h3 className="text-xl font-bold text-gray-900">{tier.label}</h3>
                  <p className="text-sm text-gray-500 mb-4">{tier.seats} personas</p>
                  <div className="text-2xl font-bold text-slate-900 mb-1">
                    {tier.monthlyPerSeat}
                  </div>
                  <div className="text-xs text-gray-500 mb-4">{tier.annualPerSeat}</div>
                  {tier.annualSavingsPct > 0 && (
                    <p className="text-xs text-emerald-700 font-medium mb-3">
                      Ahorro anual del {tier.annualSavingsPct}%
                    </p>
                  )}
                  <Link
                    href={CTA_HREFS[segment] ?? '/contact'}
                    className={`block text-center text-white py-2.5 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity ${accent.button}`}
                  >
                    {tier.label === 'Custom' ? 'Contactar ventas' : 'Comenzar'}
                  </Link>
                </div>
              ))}
            </div>
            {table.segmentModels && table.segmentModels.length > 0 && (
              <div className="mt-12">
                <h3 className="text-xl font-bold text-gray-900 text-center mb-6">
                  Modelos según tu actividad
                </h3>
                <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 text-xs uppercase tracking-wider text-gray-500">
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
                            className="border-b border-gray-100 last:border-0"
                          >
                            <td className="px-6 py-4 font-semibold text-gray-900 whitespace-nowrap">
                              {row.segmentLabel}
                            </td>
                            <td className="px-4 py-4 text-gray-700 whitespace-nowrap">
                              {row.base}
                            </td>
                            <td className="px-4 py-4 text-gray-700 whitespace-nowrap">
                              {row.perUnit}
                            </td>
                            <td className="px-4 py-4 text-gray-500 text-xs leading-relaxed">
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
          <p className="mt-8 text-center text-xs text-gray-500">{table.footnote}</p>
        )}

        <div className="mt-10 text-center">
          <Link
            href={CTA_HREFS[segment] ?? '/contact'}
            className={`inline-flex items-center gap-2 text-white px-8 py-4 rounded-lg font-semibold hover:opacity-90 transition-opacity bg-gradient-to-r ${gradient}`}
          >
            {segment === 'schools' ? 'Iniciar piloto' : 'Solicitar propuesta'}
          </Link>
        </div>
      </div>
    </section>
  );
}
