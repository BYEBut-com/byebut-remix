'use client';

/**
 * PricingEditorialV2 — Sección de precios editorial sobre Papel Alabastro (#F6F3EC)
 *
 * Consume el SSOT real `@byebut/pricing` vía `@/lib/pricing-view` (cero precios
 * hardcodeados). A diferencia de antes (que bloqueaba audienceLock="families"),
 * muestra tabs reales para todas las audiencias del SSOT.
 */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { InfoHint } from '@/components/ui/InfoHint';
import type { Segment } from '@/lib/segments';
import { FAMILY_PRICING } from '@/lib/pricing';
import {
  AUDIENCE_LABELS,
  audienceForSegment,
  getPricingTables,
  type CurrencyCode,
  type PricingAudience,
  type PricingTableData,
} from '@/lib/pricing-view';

interface PricingEditorialV2Props {
  segment?: Segment | null;
}

export function PricingEditorialV2({ segment = null }: PricingEditorialV2Props) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [audience, setAudience] = useState<PricingAudience>(() => audienceForSegment(segment));

  const tables = useMemo(() => getPricingTables(segment, currency), [segment, currency]);
  const activeTable: PricingTableData | undefined =
    tables.find((t) => t.audience === audience) ?? tables[0];

  const audiences = (Object.keys(AUDIENCE_LABELS) as PricingAudience[]).filter((a) =>
    tables.some((t) => t.audience === a)
  );

  return (
    <section
      id="pricing"
      className="le-band-paper le-paper-grain relative py-20 sm:py-28 border-b border-[#DDD6C8]"
    >
      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#E8451E] mb-3">
            Inversión clara y verificable
          </p>
          <h2 className="font-editorial text-4xl sm:text-5xl lg:text-[3.6rem] font-medium tracking-[-0.03em] leading-[1.03] text-[#141210]">
            Planes pensados para <em className="italic font-normal">empezar hoy.</em>
          </h2>
          <p className="mt-4 text-base sm:text-lg text-[#5C564D] leading-relaxed">
            Los precios y alcances publicados salen de la tabla vigente. Cambiá de audiencia para
            comparar planes de personas, escuelas, equipos y ESG; revisá las condiciones de cada
            opción antes de contratar.
          </p>
        </div>

        {/* Controles editoriales */}
        <div className="flex flex-col items-center gap-4 mb-12">
          <div
            role="tablist"
            aria-label="Audiencia de precios"
            className="inline-flex flex-wrap justify-center items-center gap-1.5 rounded-full border border-[#C8BFB0] bg-[#FAF8F4] p-1.5"
          >
            {audiences.map((a) => {
              const isActive = audience === a;
              return (
                <button
                  key={a}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setAudience(a)}
                  className={`rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                    isActive ? 'bg-[#141210] text-[#F6F3EC]' : 'text-[#5C564D] hover:text-[#141210]'
                  }`}
                >
                  {AUDIENCE_LABELS[a]}
                </button>
              );
            })}
          </div>

          {audience === 'families' && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="inline-flex items-center gap-1.5">
                <div
                  role="tablist"
                  aria-label="Ciclo de facturación"
                  className="inline-flex items-center rounded-full border border-[#DDD6C8] bg-[#EFEBE2] p-1"
                >
                  {(['monthly', 'annual'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="tab"
                      aria-selected={cycle === c}
                      onClick={() => setCycle(c)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        cycle === c
                          ? 'bg-[#E8451E] text-[#FAF8F4]'
                          : 'text-[#5C564D] hover:text-[#141210]'
                      }`}
                    >
                      {c === 'monthly'
                        ? 'Mensual'
                        : `Anual −${FAMILY_PRICING.premium.annualSavingsPct ?? 0}%`}
                    </button>
                  ))}
                </div>
                <InfoHint label="¿Cómo funciona el ciclo anual?" title="Facturación flexible">
                  El precio anual y el descuento se muestran para el plan seleccionado. Podés
                  solicitar la cancelación desde tu panel; revisá las condiciones del plan para
                  conocer la fecha efectiva y el acceso posterior.
                </InfoHint>
              </div>

              <div className="inline-flex items-center gap-1.5">
                <div className="inline-flex items-center rounded-full border border-[#DDD6C8] bg-[#EFEBE2] p-1">
                  {(['USD', 'UYU'] as CurrencyCode[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCurrency(c)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        currency === c
                          ? 'bg-[#141210] text-[#F6F3EC]'
                          : 'text-[#5C564D] hover:text-[#141210]'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <InfoHint
                  label="¿En qué moneda se cobra?"
                  title="USD y UYU (Uruguay)"
                  href="/pricing"
                  linkLabel="Ver detalles de facturación"
                >
                  USD es la referencia internacional. En UYU ves el estimado local; el cobro en
                  Uruguay se procesa por Mercado Pago.
                </InfoHint>
              </div>
            </div>
          )}
        </div>

        {!activeTable ? null : activeTable.audience === 'organizations' ? (
          <OrganizationEditorialTables table={activeTable} />
        ) : (
          <EditorialPlanCards table={activeTable} cycle={cycle} />
        )}

        {audience === 'families' && (
          <div className="mx-auto mt-10 max-w-4xl rounded-2xl border border-[#DDD6C8] bg-[#FAF8F4] p-6 text-sm leading-relaxed text-[#5C564D]">
            <h3 className="font-semibold text-[#141210]">Alcance y condiciones</h3>
            <p className="mt-2">
              El agente de escritorio se ofrece para Windows. El registro de dispositivos usa
              almacenamiento cloud por defecto; los modos local e híbrido y el flujo de datos
              dependen del módulo y sus requisitos de consentimiento.
            </p>
            <p className="mt-2">
              El catálogo de precios define límites de dispositivos, pero no publica una cuota
              universal de almacenamiento, agentes o automatizaciones. Al cancelar, el estado pasa a
              cancelado y los controles de acceso no lo consideran activo; no prometemos acceso
              hasta el fin del período solo porque esa fecha quede registrada.
            </p>
            <p className="mt-2">
              Los importes en UYU se muestran desde el catálogo local. Revisá el total y las
              condiciones de facturación en el checkout antes de confirmar.
            </p>
            <Link
              href="/privacy-center"
              className="mt-3 inline-flex font-semibold text-[#9A3219] underline underline-offset-4"
            >
              Ver mapa de datos y privacidad
            </Link>
          </div>
        )}

        {activeTable?.footnote && (
          <p className="mt-8 text-center text-xs text-[#5C564D]">{activeTable.footnote}</p>
        )}

        <div className="mt-10 text-center">
          <Link
            href="/pricing"
            className="le-link-underline text-sm text-[#141210] hover:text-[#E8451E] transition-colors"
          >
            <span>Ver comparativa completa en /pricing</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function EditorialPlanCards({
  table,
  cycle,
}: {
  table: PricingTableData;
  cycle: 'monthly' | 'annual';
}) {
  const cols =
    table.plans.length >= 4
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
      : table.plans.length === 3
        ? 'grid-cols-1 md:grid-cols-3'
        : 'grid-cols-1 md:grid-cols-2';

  return (
    <div>
      <div className="text-center mb-10">
        <h3 className="font-editorial text-2xl sm:text-3xl font-medium text-[#141210]">
          {table.title}
        </h3>
        <p className="mt-1.5 text-sm sm:text-base text-[#5C564D] max-w-2xl mx-auto">
          {table.subtitle}
        </p>
      </div>

      <div className={`grid ${cols} gap-5 items-stretch max-w-6xl mx-auto`}>
        {table.plans.map((plan) => {
          const featured = !!plan.popular;
          const isAnnual = cycle === 'annual' && !!plan.priceAnnual;
          const displayPrice = isAnnual ? plan.priceAnnual : plan.price;
          const displaySuffix = isAnnual ? plan.priceAnnualSuffix : plan.priceSuffix;

          return (
            <article
              key={plan.id}
              className={`le-card-lift relative flex flex-col justify-between rounded-3xl p-7 sm:p-8 border ${
                featured
                  ? 'bg-[#0F0E0D] text-[#F6F3EC] border-[#0F0E0D] shadow-[0_28px_60px_-28px_rgba(15,14,13,0.65)]'
                  : 'bg-[#FAF8F4] text-[#141210] border-[#DDD6C8]'
              }`}
            >
              {plan.badge && (
                <span
                  className={`absolute -top-3 left-7 rounded-full px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap ${
                    featured ? 'bg-[#B8F53C] text-[#0F0E0D]' : 'bg-[#141210] text-[#F6F3EC]'
                  }`}
                >
                  {plan.badge}
                </span>
              )}

              <div>
                <h4 className="font-editorial text-2xl font-medium tracking-tight">{plan.name}</h4>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="font-editorial text-4xl sm:text-5xl font-medium tracking-[-0.03em]">
                    {displayPrice}
                  </span>
                  {displaySuffix && (
                    <span
                      className={`text-xs sm:text-sm ${
                        featured ? 'text-[#B0A89C]' : 'text-[#5C564D]'
                      }`}
                    >
                      {displaySuffix}
                    </span>
                  )}
                </div>

                {plan.perUnitNote && (
                  <p
                    className={`mt-1.5 text-xs font-medium ${
                      featured ? 'text-[#B8F53C]' : 'text-[#E8451E]'
                    }`}
                  >
                    {plan.perUnitNote}
                  </p>
                )}
                {plan.annualNote && !isAnnual && (
                  <p
                    className={`mt-1.5 text-xs font-medium ${
                      featured ? 'text-[#B8F53C]' : 'text-[#E8451E]'
                    }`}
                  >
                    {plan.annualNote}
                  </p>
                )}
                {isAnnual && plan.annualSavingsPct != null && plan.annualSavingsPct > 0 && (
                  <p
                    className={`mt-1.5 text-xs font-medium ${
                      featured ? 'text-[#B8F53C]' : 'text-[#E8451E]'
                    }`}
                  >
                    Ahorrás {plan.annualSavingsPct}% vs mensual
                  </p>
                )}

                <p
                  className={`mt-3 text-sm leading-relaxed pb-5 mb-5 border-b ${
                    featured ? 'text-[#B0A89C] border-[#2A2622]' : 'text-[#5C564D] border-[#DDD6C8]'
                  }`}
                >
                  {plan.description}
                </p>

                <ul className="space-y-2.5 mb-8">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-sm leading-snug">
                      <Check
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          featured ? 'text-[#B8F53C]' : 'text-[#E8451E]'
                        }`}
                        aria-hidden="true"
                      />
                      <span className={featured ? 'text-[#E8E2D7]' : 'text-[#2B2723]'}>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={plan.ctaHref}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-semibold transition-colors ${
                  featured
                    ? 'bg-[#E8451E] text-[#FAF8F4] hover:bg-[#CF3A17]'
                    : 'border border-[#141210] text-[#141210] hover:bg-[#141210] hover:text-[#F6F3EC]'
                }`}
              >
                <span>{plan.cta}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function OrganizationEditorialTables({ table }: { table: PricingTableData }) {
  return (
    <div className="max-w-5xl mx-auto">
      <div className="text-center mb-10">
        <h3 className="font-editorial text-2xl sm:text-3xl font-medium text-[#141210]">
          {table.title}
        </h3>
        <p className="mt-1.5 text-sm sm:text-base text-[#5C564D] max-w-2xl mx-auto">
          {table.subtitle}
        </p>
      </div>

      {table.seatTiers && table.seatTiers.length > 0 && (
        <div className="mb-10 overflow-hidden rounded-3xl border border-[#DDD6C8] bg-[#FAF8F4]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#DDD6C8] font-mono text-[11px] uppercase tracking-[0.14em] text-[#5C564D]">
                  <th className="text-left px-6 py-4 font-semibold">Plan</th>
                  <th className="text-left px-4 py-4 font-semibold">Equipo</th>
                  <th className="text-left px-4 py-4 font-semibold">Mensual</th>
                  <th className="text-left px-4 py-4 font-semibold">Anual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C8]">
                {table.seatTiers.map((row, idx) => (
                  <tr key={row.label} className={idx === 1 ? 'bg-[#E8451E]/[0.06]' : ''}>
                    <td className="px-6 py-4 font-editorial text-lg font-medium text-[#141210]">
                      {row.label}
                    </td>
                    <td className="px-4 py-4 text-[#5C564D]">{row.seats} personas</td>
                    <td className="px-4 py-4 font-semibold text-[#141210]">{row.monthlyPerSeat}</td>
                    <td className="px-4 py-4 text-[#5C564D]">{row.annualPerSeat}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {table.segmentModels && table.segmentModels.length > 0 && (
        <div className="overflow-hidden rounded-3xl border border-[#DDD6C8] bg-[#FAF8F4]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#DDD6C8] font-mono text-[11px] uppercase tracking-[0.14em] text-[#5C564D]">
                  <th className="text-left px-6 py-4 font-semibold">Actividad</th>
                  <th className="text-left px-4 py-4 font-semibold">Base</th>
                  <th className="text-left px-4 py-4 font-semibold">Por unidad</th>
                  <th className="text-left px-4 py-4 font-semibold">Condiciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD6C8]">
                {table.segmentModels.map((row) => (
                  <tr key={row.segmentLabel}>
                    <td className="px-6 py-4 font-semibold text-[#141210] whitespace-nowrap">
                      {row.segmentLabel}
                    </td>
                    <td className="px-4 py-4 text-[#2B2723] whitespace-nowrap">{row.base}</td>
                    <td className="px-4 py-4 text-[#2B2723] whitespace-nowrap">{row.perUnit}</td>
                    <td className="px-4 py-4 text-[#5C564D] text-xs leading-relaxed">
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
      )}

      <div className="mt-8 text-center">
        <Link href="/contact?type=enterprise" className="le-btn-primary text-sm">
          <span>Solicitar propuesta a medida</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
