'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  segmentCtas,
  nurtureSequence,
  commercialMetrics,
  commercialExecutionPolicy,
} from '@/data/commercialExecution';
import { readStoredLeadEvents, summarizeLeadAttribution } from '@/lib/leadAttribution';

export function CommercialExecution() {
  const [leadSummary, setLeadSummary] = useState({
    total: 0,
    sources: {},
    campaigns: {} as Record<string, number>,
  });

  useEffect(() => {
    const summary = summarizeLeadAttribution(readStoredLeadEvents());
    setLeadSummary(summary);
  }, []);

  const topSource = useMemo(() => {
    const sourceEntries = Object.entries(leadSummary.sources ?? {}) as Array<[string, number]>;
    return sourceEntries.sort((a, b) => b[1] - a[1])[0];
  }, [leadSummary]);

  const topCampaign = useMemo(() => {
    const campaignEntries = Object.entries(leadSummary.campaigns ?? {}) as Array<[string, number]>;
    return campaignEntries.sort((a, b) => b[1] - a[1])[0];
  }, [leadSummary]);

  return (
    <section className="border-t border-slate-200 bg-slate-50 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-3xl text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">
            Ejecución comercial
          </p>
          <h2 className="text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
            CTA por segmento + lead nurture + métricas reales
          </h2>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {segmentCtas.map((item) => (
            <article
              key={item.segment}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                {item.segment}
              </p>
              <h3 className="text-xl font-bold text-slate-900">{item.audience}</h3>
              <p className="mt-4 text-sm leading-6 text-slate-600">{item.message}</p>

              <div className="mt-5 space-y-3">
                <a
                  href={item.primaryHref}
                  className="block rounded-2xl bg-slate-900 px-4 py-3 text-center text-sm font-semibold text-white hover:bg-slate-700"
                >
                  {item.primaryCta}
                </a>
                <a
                  href={item.secondaryHref}
                  className="block rounded-2xl border border-slate-200 px-4 py-3 text-center text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {item.secondaryCta}
                </a>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-16 rounded-3xl border border-slate-200 bg-white p-8">
          <div className="mb-8 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Newsletter + nurture
            </p>
            <h3 className="mt-2 text-2xl font-bold text-slate-900">
              Secuencia de activación para leads
            </h3>
          </div>

          <div className="mb-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Leads persistidos
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{leadSummary.total}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Top source
              </p>
              <p className="mt-2 text-xl font-bold text-slate-900">
                {topSource ? topSource[0] : 'direct'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Top campaign
              </p>
              <p className="mt-2 text-xl font-bold text-slate-900">
                {topCampaign ? topCampaign[0] : 'general'}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {nurtureSequence.map((step) => (
              <div key={step.step} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">
                  {step.step}
                </p>
                <h4 className="mt-2 text-lg font-bold text-slate-900">{step.objective}</h4>
                <p className="mt-2 text-xs text-slate-500">{step.trigger}</p>
                <p className="mt-3 text-sm leading-6 text-slate-600">{step.content}</p>
                <div className="mt-4 text-sm font-semibold text-violet-700">{step.cta}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-16 rounded-3xl border border-violet-200 bg-violet-50 p-8">
          <h3 className="text-2xl font-bold text-slate-900">KPIs de crecimiento</h3>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {commercialMetrics.map((metric) => (
              <div
                key={metric.metric}
                className="rounded-2xl border border-violet-100 bg-white p-5"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-700">
                  {metric.metric}
                </p>
                <p className="mt-2 text-lg font-bold text-slate-900">{metric.target}</p>
                <p className="mt-2 text-sm text-slate-600">{metric.formula}</p>
                <p className="mt-3 text-xs text-slate-500">{metric.whyItMatters}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 rounded-3xl border border-slate-200 bg-slate-900 p-6 text-white">
          <h3 className="text-xl font-bold">Política operativa</h3>
          <ul className="mt-4 space-y-3 text-sm text-slate-300">
            {Object.values(commercialExecutionPolicy).map((item) => (
              <li key={item} className="flex gap-3">
                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-violet-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export default CommercialExecution;
