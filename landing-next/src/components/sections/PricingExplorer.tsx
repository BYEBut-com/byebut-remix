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
  /** Si es true, incluye el bloque "¿Necesitás algo a medida?" */
  showEnterpriseCta?: boolean;
  compact?: boolean;
}

export function PricingExplorer({
  segment,
  showAudienceTabs = true,
  showEnterpriseCta = true,
  compact = false,
}: PricingExplorerProps) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [audience, setAudience] = useState<PricingAudience>(() => audienceForSegment(segment));

  const tables = useMemo(() => getPricingTables(segment, currency), [segment, currency]);
  const activeTable: PricingTableData | undefined =
    tables.find((t) => t.audience === audience) ?? tables[0];

  const audiences = (Object.keys(AUDIENCE_LABELS) as PricingAudience[]).filter(
    (a) => a !== 'organizations' || segment !== 'families'
  );

  return (
    <div className="w-full">
      {/* Controles: audiencia + moneda */}
      {showAudienceTabs && (
        <div className="flex flex-col items-center gap-4 mb-10">
          <div
            role="tablist"
            aria-label="Audiencia de precios"
            className="inline-flex flex-wrap justify-center items-center gap-1.5 p-1.5 rounded-full bg-[#0E1322] border border-white/10"
          >
            {audiences.map((a) => {
              const Icon = AUDIENCE_ICONS[a];
              const isActive = audience === a;
              return (
                <button
                  key={a}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setAudience(a)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-full transition-all duration-300 ${
                    isActive
                      ? 'bg-emerald-500 text-white shadow-[0_0_20px_rgba(16,185,129,0.4)]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {AUDIENCE_LABELS[a]}
                </button>
              );
            })}
          </div>

          {audience === 'families' && (
            <div className="inline-flex items-center p-1 rounded-full bg-[#0E1322] border border-white/10">
              {(['USD', 'UYU'] as CurrencyCode[]).map((c) => (
                <button
                  key={c}
                  onClick={() => setCurrency(c)}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-all duration-300 ${
                    currency === c ? 'bg-white text-black shadow-lg' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {!activeTable ? null : activeTable.audience === 'organizations' ? (
        <OrganizationTables table={activeTable} />
      ) : (
        <PlanCardsGrid table={activeTable} compact={compact} />
      )}

      {activeTable.footnote && (
        <p className="mt-8 text-center text-xs text-slate-400">{activeTable.footnote}</p>
      )}

      {showEnterpriseCta && audience !== 'families' && (
        <div className="mt-10 text-center">
          <Link
            href="/contact?type=enterprise"
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 hover:border-white/20 text-white font-bold text-sm tracking-wide uppercase transition-all duration-300"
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

function PlanCardsGrid({ table, compact }: { table: PricingTableData; compact?: boolean }) {
  const cols =
    table.plans.length >= 4
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
      : table.plans.length === 3
        ? 'grid-cols-1 md:grid-cols-3'
        : 'grid-cols-1 md:grid-cols-2';

  return (
    <div className="text-center mb-8">
      <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight uppercase">
        {table.title}
      </h3>
      <p className="mt-2 text-sm sm:text-base text-slate-300 font-light max-w-2xl mx-auto">
        {table.subtitle}
      </p>

      <div className={`mt-10 grid ${cols} gap-5 items-stretch max-w-6xl mx-auto`}>
        {table.plans.map((plan) => {
          const featured = plan.popular;
          return (
            <div
              key={plan.id}
              className={`relative rounded-3xl p-6 sm:p-8 flex flex-col justify-between transition-all duration-500 backdrop-blur-2xl ${
                featured
                  ? 'bg-[#0E1426] border-2 border-emerald-400 shadow-[0_0_50px_rgba(16,185,129,0.25)] md:-translate-y-2'
                  : 'bg-[#090D1A]/80 border border-white/10 hover:border-white/20'
              }`}
            >
              {plan.badge && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-black uppercase tracking-widest shadow-md whitespace-nowrap">
                  {plan.badge}
                </div>
              )}

              <div>
                <h4 className="text-lg font-bold text-white tracking-tight">{plan.name}</h4>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
                    {plan.price}
                  </span>
                  {plan.priceSuffix && (
                    <span className="text-slate-400 text-xs sm:text-sm font-medium">
                      {plan.priceSuffix}
                    </span>
                  )}
                </div>
                {plan.annualNote && (
                  <p className="mt-1 text-[11px] text-emerald-300/80 font-medium">
                    {plan.annualNote}
                  </p>
                )}
                <p
                  className={`text-xs sm:text-sm text-slate-300 font-light leading-relaxed ${
                    compact ? 'mb-4' : 'mb-6 pb-5 border-b border-white/10'
                  }`}
                >
                  {plan.description}
                </p>

                <ul className={`space-y-3 ${compact ? 'mb-6' : 'mb-8'} text-sm text-slate-200`}>
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <div className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                      <span className="text-xs sm:text-sm leading-relaxed">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={plan.ctaHref}
                className={`w-full py-3.5 px-6 rounded-2xl font-bold text-xs sm:text-sm text-center tracking-wide uppercase transition-all duration-300 flex items-center justify-center gap-2 ${
                  featured
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-[0_0_25px_rgba(16,185,129,0.35)] hover:scale-[1.02]'
                    : 'bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/10 hover:border-white/20'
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
        <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight uppercase">
          {table.title}
        </h3>
        <p className="mt-2 text-sm sm:text-base text-slate-300 font-light max-w-2xl mx-auto">
          {table.subtitle}
        </p>
      </div>

      {table.seatTiers && table.seatTiers.length > 0 && (
        <div className="max-w-4xl mx-auto mb-14">
          <h4 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-4 text-center">
            Plan por persona
          </h4>
          <div className="rounded-3xl border border-white/10 bg-[#0D1220]/80 backdrop-blur-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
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
                      className={`border-b border-white/5 last:border-0 ${
                        idx === 1 ? 'bg-emerald-500/[0.04]' : ''
                      }`}
                    >
                      <td className="px-5 sm:px-8 py-4 font-semibold text-white">{row.label}</td>
                      <td className="px-4 py-4 text-slate-300">{row.seats} personas</td>
                      <td className="px-4 py-4 text-slate-200">{row.monthlyPerSeat}</td>
                      <td className="px-4 py-4 text-slate-400">{row.annualPerSeat}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-center text-[11px] text-slate-500">
            Todos los planes incluyen prueba de 7 días. Sin tarjeta para empezar.
          </p>
        </div>
      )}

      {table.segmentModels && table.segmentModels.length > 0 && (
        <div className="max-w-5xl mx-auto">
          <h4 className="text-sm font-bold uppercase tracking-widest text-slate-400 mb-4 text-center">
            Modelos según tu actividad
          </h4>
          <div className="rounded-3xl border border-white/10 bg-[#0D1220]/80 backdrop-blur-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-slate-400">
                    <th className="text-left px-5 sm:px-8 py-4 font-semibold">Actividad</th>
                    <th className="text-left px-4 py-4 font-semibold">Base</th>
                    <th className="text-left px-4 py-4 font-semibold">Por unidad</th>
                    <th className="text-left px-4 py-4 font-semibold">Condiciones</th>
                  </tr>
                </thead>
                <tbody>
                  {table.segmentModels.map((row) => (
                    <tr key={row.segmentLabel} className="border-b border-white/5 last:border-0">
                      <td className="px-5 sm:px-8 py-4 font-semibold text-white whitespace-nowrap">
                        {row.segmentLabel}
                      </td>
                      <td className="px-4 py-4 text-slate-200 whitespace-nowrap">{row.base}</td>
                      <td className="px-4 py-4 text-slate-200 whitespace-nowrap">
                        {row.perUnit}
                      </td>
                      <td className="px-4 py-4 text-slate-400 text-xs leading-relaxed">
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
          <p className="mt-3 text-center text-[11px] text-slate-500">
            Los modelos por resultado comparten parte del ahorro medido: pagás menos cuando más
            ahorrás.
          </p>
        </div>
      )}
    </div>
  );
}
