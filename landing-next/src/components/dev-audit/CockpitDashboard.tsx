'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { CockpitReport } from '@/lib/audit-cockpit';

interface CockpitDashboardProps {
  report: CockpitReport;
}

const QUADRANT_COLORS: Record<string, string> = {
  quick_win: '#b8f53c',
  big_bet: '#e8451e',
  strategic_slow: '#b0a89c',
};

const QUADRANT_LABELS: Record<string, string> = {
  quick_win: 'Quick Win',
  big_bet: 'Big Bet',
  strategic_slow: 'Estratégico',
};

export function CockpitDashboard({ report }: CockpitDashboardProps) {
  const [selectedQuadrant, setSelectedQuadrant] = useState<string>('all');

  const filteredQueue = useMemo(() => {
    if (selectedQuadrant === 'all') return report.priority_queue;
    return report.priority_queue.filter((i) => i.quadrant === selectedQuadrant);
  }, [report.priority_queue, selectedQuadrant]);

  const chartW = 560;
  const chartH = 260;
  const pad = { top: 24, right: 24, bottom: 38, left: 42 };
  const plotW = chartW - pad.left - pad.right;
  const plotH = chartH - pad.top - pad.bottom;

  const maxEffort = useMemo(() => {
    const m = Math.max(...report.priority_queue.map((i) => i.effort_weeks), 6);
    return Math.ceil(m + 1);
  }, [report.priority_queue]);

  const toX = (effort: number) => pad.left + (effort / maxEffort) * plotW;
  const toY = (impact: number) => pad.top + plotH - (impact / 10) * plotH;

  return (
    <div
      className="min-h-screen p-6 md:p-10"
      style={{
        backgroundColor: 'var(--le-obsidian, #0f0e0d)',
        color: 'var(--le-obsidian-text, #f6f3ec)',
        fontFamily: 'var(--le-font-sans)',
      }}
    >
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#2a2622] pb-6">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-[#e8451e]">
              Dev Cockpit · On-Demand (cero peso en producción)
            </p>
            <h1
              className="text-3xl md:text-4xl font-semibold mt-1"
              style={{ fontFamily: 'var(--le-font-editorial)' }}
            >
              Auditoría de Cableado y Paridad
            </h1>
            <p className="text-xs font-mono text-[#b0a89c] mt-2">
              Snapshot: {new Date(report.snapshot_generated_at).toLocaleString()} · Regenerar con{' '}
              <span className="text-[#b8f53c]">npm run audit:generate</span>
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <Link
              href="/"
              className="px-3 py-1.5 rounded border border-[#2a2622] bg-[#171513] hover:border-[#b8f53c] transition-colors"
            >
              ← Landing
            </Link>
            <Link
              href="/dev-routes"
              className="px-3 py-1.5 rounded border border-[#b8f53c]/60 bg-[#b8f53c]/10 text-[#b8f53c] hover:bg-[#b8f53c]/20 transition-colors"
            >
              Mapa de rutas (/dev-routes) →
            </Link>
          </div>
        </header>

        {/* KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#2a2622] bg-[#171513] p-4">
            <p className="text-xs font-mono text-[#b0a89c] uppercase">Índice de paridad</p>
            <p className="text-3xl font-mono font-semibold mt-2 text-[#b8f53c] tabular-nums">
              {report.totals.parity_index_vs_leaders}
              <span className="text-sm text-[#b0a89c] ml-1">/100</span>
            </p>
            <p className="text-xs text-[#b0a89c] mt-1">
              {report.totals.categories_ahead_count} adelante ·{' '}
              {report.totals.categories_behind_count} atrás
            </p>
          </div>

          <div className="rounded-xl border border-[#2a2622] bg-[#171513] p-4">
            <p className="text-xs font-mono text-[#b0a89c] uppercase">Efectivo vs. Declarado</p>
            <p className="text-3xl font-mono font-semibold mt-2 tabular-nums">
              {report.totals.weighted_effective_score}
              <span className="text-sm text-[#b0a89c] ml-2">
                ({report.totals.weighted_declared_score} decl.)
              </span>
            </p>
            <p className="text-xs text-[#b0a89c] mt-1">
              Factor de cableado: {report.repo_wiring_health.overall_factor}
            </p>
          </div>

          <div className="rounded-xl border border-[#2a2622] bg-[#171513] p-4">
            <p className="text-xs font-mono text-[#b0a89c] uppercase">Archivos cableados</p>
            <p className="text-3xl font-mono font-semibold mt-2 tabular-nums">
              {report.repo_wiring_health.wiring_ratio}%
            </p>
            <p className="text-xs text-[#b0a89c] mt-1">
              {report.repo_wiring_health.orphan_candidates} huérfanos /{' '}
              {report.repo_wiring_health.total_files} archivos
            </p>
          </div>

          <div className="rounded-xl border border-[#2a2622] bg-[#171513] p-4">
            <p className="text-xs font-mono text-[#b0a89c] uppercase">APIs con match directo</p>
            <p className="text-3xl font-mono font-semibold mt-2 tabular-nums">
              {report.repo_wiring_health.api_consumption_ratio}%
            </p>
            <p className="text-xs text-[#b0a89c] mt-1">
              {report.repo_wiring_health.unconsumed_api_routes} /{' '}
              {report.repo_wiring_health.api_routes} sin match
            </p>
          </div>
        </section>

        {/* Barras SVG: Paridad */}
        <section className="rounded-xl border border-[#2a2622] bg-[#171513] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium">Paridad por categoría</h2>
              <p className="text-xs text-[#b0a89c] mt-0.5">
                Puntaje estratégico (`audit/benchmarks.json`) ajustado por cableado real
                (`audit/audit-snapshot.json`).
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-mono text-[#b0a89c]">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#b8f53c] inline-block" />
                Efectivo
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#4f4940] inline-block" />
                Declarado
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-0.5 h-3 bg-[#e8451e] inline-block" />
                Líder
              </span>
            </div>
          </div>

          <div className="space-y-4">
            {report.categories.map((cat) => {
              const isAhead = cat.gap_vs_leader >= 0;
              return (
                <div key={cat.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#f6f3ec]">{cat.label}</span>
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#0f0e0d] text-[#b0a89c] border border-[#2a2622]">
                        {cat.status}
                      </span>
                    </div>
                    <div className="font-mono text-xs tabular-nums flex items-center gap-3">
                      <span className="text-[#b0a89c]">
                        {cat.effective_score} / {cat.max_competitor_score}
                      </span>
                      <span className={isAhead ? 'text-[#b8f53c]' : 'text-[#e8451e]'}>
                        {isAhead ? `+${cat.gap_vs_leader}` : cat.gap_vs_leader}
                      </span>
                    </div>
                  </div>

                  <svg
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="w-full h-3 rounded bg-[#0f0e0d] overflow-visible"
                    role="img"
                    aria-label={`${cat.label}: efectivo ${cat.effective_score}, declarado ${cat.declared_score}, líder ${cat.max_competitor_score}`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={Math.min(100, Math.max(0, cat.declared_score))}
                      height={6}
                      rx={1}
                      fill="#4f4940"
                    />
                    <rect
                      x={0}
                      y={0}
                      width={Math.min(100, Math.max(0, cat.effective_score))}
                      height={6}
                      rx={1}
                      fill="#b8f53c"
                    />
                    <line
                      x1={Math.min(100, Math.max(0, cat.max_competitor_score))}
                      x2={Math.min(100, Math.max(0, cat.max_competitor_score))}
                      y1={-1}
                      y2={7}
                      stroke="#e8451e"
                      strokeWidth={0.9}
                    />
                  </svg>
                </div>
              );
            })}
          </div>
        </section>

        {/* Matriz Esfuerzo vs. Impacto + Cola de prioridad */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-[#2a2622] bg-[#171513] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-lg font-medium">Matriz Esfuerzo vs. Impacto</h2>
                <p className="text-xs text-[#b0a89c]">
                  Arriba a la izquierda = máximo retorno en menos semanas.
                </p>
              </div>
              <div className="flex gap-1.5 text-[11px] font-mono">
                {(['all', 'quick_win', 'big_bet', 'strategic_slow'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setSelectedQuadrant(q)}
                    className={`px-2 py-1 rounded border transition-colors ${
                      selectedQuadrant === q
                        ? 'border-[#b8f53c] bg-[#b8f53c]/15 text-[#b8f53c]'
                        : 'border-[#2a2622] bg-[#0f0e0d] text-[#b0a89c] hover:text-[#f6f3ec]'
                    }`}
                  >
                    {q === 'all' ? 'Todos' : QUADRANT_LABELS[q]}
                  </button>
                ))}
              </div>
            </div>

            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
              {[2, 4, 6, 8, 10].map((v) => (
                <g key={v}>
                  <line
                    x1={pad.left}
                    x2={chartW - pad.right}
                    y1={toY(v)}
                    y2={toY(v)}
                    stroke="#2a2622"
                    strokeWidth={1}
                  />
                  <text
                    x={pad.left - 8}
                    y={toY(v) + 4}
                    textAnchor="end"
                    className="fill-[#b0a89c] text-[10px] font-mono"
                  >
                    {v}
                  </text>
                </g>
              ))}

              <line
                x1={toX(maxEffort / 2)}
                x2={toX(maxEffort / 2)}
                y1={pad.top}
                y2={chartH - pad.bottom}
                stroke="#4f4940"
                strokeDasharray="4 4"
              />
              <line
                x1={pad.left}
                x2={chartW - pad.right}
                y1={toY(7)}
                y2={toY(7)}
                stroke="#4f4940"
                strokeDasharray="4 4"
              />

              {Array.from({ length: maxEffort + 1 }, (_, i) => i).map((w) => (
                <text
                  key={w}
                  x={toX(w)}
                  y={chartH - 14}
                  textAnchor="middle"
                  className="fill-[#b0a89c] text-[10px] font-mono"
                >
                  {w}w
                </text>
              ))}

              {filteredQueue.map((item) => {
                const cx = toX(item.effort_weeks);
                const cy = toY(item.impact_score);
                const color = QUADRANT_COLORS[item.quadrant] ?? '#b0a89c';
                return (
                  <g key={item.item_id}>
                    <circle cx={cx} cy={cy} r={6} fill={color} fillOpacity={0.95} />
                    <text x={cx + 9} y={cy + 3} className="fill-[#f6f3ec] text-[10px] font-mono">
                      {item.item_id}
                    </text>
                  </g>
                );
              })}

              <text
                x={chartW / 2}
                y={chartH - 2}
                textAnchor="middle"
                className="fill-[#b0a89c] text-[10px] font-mono"
              >
                Esfuerzo (semanas)
              </text>
            </svg>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#2a2622] bg-[#171513] p-6">
            <h2 className="text-lg font-medium mb-1">Cola de prioridad (ROI)</h2>
            <p className="text-xs text-[#b0a89c] mb-4">
              Ordenado por <span className="font-mono">impact_score / effort_weeks</span>.
            </p>
            <div className="divide-y divide-[#2a2622]">
              {filteredQueue.map((item) => (
                <div key={item.item_id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-sm truncate text-[#f6f3ec]">{item.item_id}</p>
                    <p className="text-xs text-[#b0a89c] mt-0.5">
                      {item.effort_weeks} sem · impacto {item.impact_score}/10
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-semibold text-[#b8f53c] tabular-nums">
                      {item.roi_ratio}x
                    </p>
                    <p className="text-[10px] font-mono text-[#b0a89c] uppercase">
                      {QUADRANT_LABELS[item.quadrant] ?? item.quadrant}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Señales reales de código */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-xl border border-[#2a2622] bg-[#171513] p-5">
            <h3 className="text-sm font-mono uppercase text-[#e8451e] mb-3">
              Primeras APIs sin match directo (señal, no borrado automático)
            </h3>
            <ul className="space-y-1.5 text-xs font-mono text-[#b0a89c]">
              {report.top_unconsumed_apis.map((api) => (
                <li key={api} className="truncate">
                  {api}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-[#2a2622] bg-[#171513] p-5">
            <h3 className="text-sm font-mono uppercase text-[#b8f53c] mb-3">
              Primeros archivos sin inbound import (candidatos a revisar)
            </h3>
            <ul className="space-y-1.5 text-xs font-mono text-[#b0a89c]">
              {report.top_orphan_candidates.map((file) => (
                <li key={file} className="truncate">
                  {file}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
