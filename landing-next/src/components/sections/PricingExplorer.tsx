'use client';

/**
 * PricingExplorer — Tablas de precios completas y coherentes.
 *
 * Consume los view-models de `@/lib/pricing-view` (que a su vez leen el
 * SSOT `@byebut/pricing`). Se usa en la home (`PricingReal`) y en `/pricing`.
 *
 * Copy orientado a beneficios, sin tecnicismos internos.
 */

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Check, ArrowRight, Building2, GraduationCap, Users, Leaf } from 'lucide-react';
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

const AUDIENCE_ICONS: Record<PricingAudience, typeof Users> = {
  families: Users,
  schools: GraduationCap,
  organizations: Building2,
  esg: Leaf,
};

interface PricingExplorerProps {
  segment?: Segment | null;
  /** Si es true, muestra el selector de audiencia aunque haya segmento */
  showAudienceTabs?: boolean;
  /**
   * Fija la audiencia y oculta el selector — usado en la home para no
   * mostrar tabs de verticales (Escuelas/ESG) en la narrativa centrada.
   * `/pricing` lo deja libre.
   */
  audienceLock?: PricingAudience;
  /** Si es true, incluye el bloque "¿Necesitás algo a medida?" */
  showEnterpriseCta?: boolean;
  compact?: boolean;
}

export function PricingExplorer({
  segment,
  showAudienceTabs = true,
  audienceLock,
  showEnterpriseCta = true,
  compact = false,
}: PricingExplorerProps) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [audienceChoice, setAudienceChoice] = useState<PricingAudience>(() =>
    audienceForSegment(segment)
  );
  const audience = audienceLock ?? audienceChoice;

  const tables = useMemo(() => getPricingTables(segment, currency), [segment, currency]);
  const activeTable: PricingTableData | undefined =
    tables.find((t) => t.audience === audience) ?? tables[0];

  const audiences = (Object.keys(AUDIENCE_LABELS) as PricingAudience[]).filter(
    (a) => a !== 'organizations' || segment !== 'families'
  );

  return (
    <div className="w-full">
      {/* Controles: audiencia + moneda (tabs ocultos si hay audienceLock;
          el toggle de moneda sigue disponible para planes personales) */}
      {showAudienceTabs && (
        <div className="flex flex-col items-center gap-4 mb-10">
          {!audienceLock && (
            <div
              role="tablist"
              aria-label="Audiencia de precios"
              className="inline-flex flex-wrap justify-center items-center gap-1.5 p-1.5 rounded-full bg-zinc-900 border border-zinc-800"
            >
              {audiences.map((a) => {
                const Icon = AUDIENCE_ICONS[a];
                const isActive = audience === a;
                return (
                  <button
                    key={a}
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setAudienceChoice(a)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-full transition-colors duration-200 ${
                      isActive
                        ? 'bg-emerald-500 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {AUDIENCE_LABELS[a]}
                  </button>
                );
              })}
            </div>
          )}

          {audience === 'families' && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              {/* Ciclo mensual/anual — solo planes familiares tienen
                  precio anual en el SSOT. */}
              <div
                role="tablist"
                aria-label="Ciclo de facturación"
                className="inline-flex items-center p-1 rounded-full bg-zinc-900 border border-zinc-800"
              >
                {(['monthly', 'annual'] as const).map((c) => (
                  <button
                    key={c}
                    role="tab"
                    aria-selected={cycle === c}
                    onClick={() => setCycle(c)}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors duration-200 ${
                      cycle === c
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {c === 'monthly'
                      ? 'Mensual'
                      : `Anual −${FAMILY_PRICING.premium.annualSavingsPct ?? 0}%`}
                  </button>
                ))}
              </div>
              <div className="inline-flex items-center p-1 rounded-full bg-zinc-900 border border-zinc-800">
                {(['USD', 'UYU'] as CurrencyCode[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => setCurrency(c)}
                    className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors duration-200 ${
                      currency === c
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!activeTable ? null : activeTable.audience === 'organizations' ? (
        <OrganizationTables table={activeTable} />
      ) : (
        <PlanCardsGrid table={activeTable} compact={compact} cycle={cycle} />
      )}

      {activeTable.footnote && (
        <p className="mt-8 text-center text-xs text-zinc-500">{activeTable.footnote}</p>
      )}

      {showEnterpriseCta && audience !== 'families' && (
        <div className="mt-10 text-center">
          <Link
            href="/contact?type=enterprise"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-zinc-700 text-zinc-200 hover:border-zinc-500 font-semibold text-sm transition-colors duration-200"
          >
            <span>Solicitar propuesta a medida</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}
    </div>
  );
}

// ─── Plan cards (familias / escuelas / esg) ──────────────────────────────────

function PlanCardsGrid({
  table,
  compact,
  cycle = 'monthly',
}: {
  table: PricingTableData;
  compact?: boolean;
  cycle?: 'monthly' | 'annual';
}) {
  const cols =
    table.plans.length >= 4
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
      : table.plans.length === 3
        ? 'grid-cols-1 md:grid-cols-3'
        : 'grid-cols-1 md:grid-cols-2';

  return (
    <div className="text-center mb-8">
      <h3 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50 tracking-tight">
        {table.title}
      </h3>
      <p className="mt-2 text-sm sm:text-base text-zinc-400 font-normal max-w-2xl mx-auto">
        {table.subtitle}
      </p>

      <div className={`mt-10 grid ${cols} gap-5 items-stretch max-w-6xl mx-auto`}>
        {table.plans.map((plan) => {
          const featured = plan.popular;
          const isAnnual = cycle === 'annual' && !!plan.priceAnnual;
          const displayPrice = isAnnual ? plan.priceAnnual : plan.price;
          const displaySuffix = isAnnual ? plan.priceAnnualSuffix : plan.priceSuffix;
          return (
            <div
              key={plan.id}
              className={`relative rounded-xl p-6 sm:p-8 flex flex-col justify-between transition-colors duration-200 ${
                featured
                  ? 'bg-zinc-900 border border-emerald-500/50 md:-translate-y-2'
                  : 'bg-zinc-900/50 border border-zinc-800 hover:border-zinc-700'
              }`}
            >
              {plan.badge && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 text-[11px] font-semibold whitespace-nowrap">
                  {plan.badge}
                </div>
              )}

              <div>
                <h4 className="font-display text-lg font-bold text-zinc-100 tracking-tight">
                  {plan.name}
                </h4>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl sm:text-4xl font-bold text-zinc-50 tracking-tight">
                    {displayPrice}
                  </span>
                  {displaySuffix && (
                    <span className="text-zinc-500 text-xs sm:text-sm font-medium">
                      {displaySuffix}
                    </span>
                  )}
                </div>
                {plan.perUnitNote && (
                  <p className="mt-1 text-[11px] text-emerald-400/90 font-medium">
                    {plan.perUnitNote}
                  </p>
                )}
                {plan.annualNote && !isAnnual && (
                  <p className="mt-1 text-[11px] text-emerald-400 font-medium">{plan.annualNote}</p>
                )}
                {isAnnual && plan.annualSavingsPct != null && plan.annualSavingsPct > 0 && (
                  <p className="mt-1 text-[11px] text-emerald-400 font-medium">
                    Ahorrás {plan.annualSavingsPct}% vs mensual
                  </p>
                )}
                <p
                  className={`text-xs sm:text-sm text-zinc-400 font-normal leading-relaxed ${
                    compact ? 'mb-4' : 'mb-6 pb-5 border-b border-zinc-800'
                  }`}
                >
                  {plan.description}
                </p>

                <ul className={`space-y-3 ${compact ? 'mb-6' : 'mb-8'} text-sm text-zinc-300`}>
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <div className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                      <span className="text-xs sm:text-sm leading-relaxed">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={plan.ctaHref}
                className={`w-full py-3.5 px-6 rounded-lg font-semibold text-xs sm:text-sm text-center transition-colors duration-200 flex items-center justify-center gap-2 ${
                  featured
                    ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                    : 'border border-zinc-700 text-zinc-200 hover:border-zinc-500'
                }`}
              >
                <span>{plan.cta}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Organizaciones: tabla por persona + modelos por resultado ───────────────

function OrganizationTables({ table }: { table: PricingTableData }) {
  return (
    <div>
      <div className="text-center mb-10">
        <h3 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50 tracking-tight">
          {table.title}
        </h3>
        <p className="mt-2 text-sm sm:text-base text-zinc-400 font-normal max-w-2xl mx-auto">
          {table.subtitle}
        </p>
      </div>

      {table.seatTiers && table.seatTiers.length > 0 && (
        <div className="max-w-4xl mx-auto mb-14">
          <h4 className="text-xs font-medium text-emerald-400 tracking-wide mb-4 text-center">
            Plan por persona
          </h4>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-xs text-zinc-500">
                    <th className="text-left px-5 sm:px-8 py-4 font-semibold">Plan</th>
                    <th className="text-left px-4 py-4 font-semibold">Tamaño del equipo</th>
                    <th className="text-left px-4 py-4 font-semibold">Mensual</th>
                    <th className="text-left px-4 py-4 font-semibold">Anual</th>
                  </tr>
                </thead>
                <tbody>
                  {table.seatTiers.map((row, idx) => (
                    <tr
                      key={row.label}
                      className={`border-b border-zinc-800/60 last:border-0 ${
                        idx === 1 ? 'bg-emerald-500/[0.05]' : ''
                      }`}
                    >
                      <td className="px-5 sm:px-8 py-4 font-semibold text-zinc-100">{row.label}</td>
                      <td className="px-4 py-4 text-zinc-400">{row.seats} personas</td>
                      <td className="px-4 py-4 text-zinc-200">{row.monthlyPerSeat}</td>
                      <td className="px-4 py-4 text-zinc-500">{row.annualPerSeat}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-center text-[11px] text-zinc-500">
            Todos los planes incluyen prueba de 7 días. Sin tarjeta para empezar.
          </p>
        </div>
      )}

      {table.segmentModels && table.segmentModels.length > 0 && (
        <div className="max-w-5xl mx-auto">
          <h4 className="text-xs font-medium text-emerald-400 tracking-wide mb-4 text-center">
            Modelos según tu actividad
          </h4>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-xs text-zinc-500">
                    <th className="text-left px-5 sm:px-8 py-4 font-semibold">Actividad</th>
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
                      <td className="px-5 sm:px-8 py-4 font-semibold text-zinc-100 whitespace-nowrap">
                        {row.segmentLabel}
                      </td>
                      <td className="px-4 py-4 text-zinc-200 whitespace-nowrap">{row.base}</td>
                      <td className="px-4 py-4 text-zinc-200 whitespace-nowrap">{row.perUnit}</td>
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
          <p className="mt-3 text-center text-[11px] text-zinc-500">
            Los modelos por resultado comparten parte del ahorro medido: pagás menos cuando más
            ahorrás.
          </p>
        </div>
      )}
    </div>
  );
}
