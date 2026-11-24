'use client';

import { BarChart2, ShieldCheck, Cloud, BookOpen } from 'lucide-react';

interface EsgStandardsBannerProps {
  esg_rating: string;
  esg_score: number;
}

const STANDARDS = [
  {
    id: 'gri305',
    name: 'GRI 305',
    subtitle: 'Emisiones de GEI',
    icon: <BookOpen className="w-4 h-4 text-emerald-400" />,
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/30',
    badge: 'text-emerald-300',
    description:
      'Emisiones directas e indirectas de gases de efecto invernadero conforme al estándar GRI 305 e ISO 14064.',
  },
  {
    id: 'sasb',
    name: 'SASB TC-SI',
    subtitle: 'Seguridad de Datos',
    icon: <ShieldCheck className="w-4 h-4 text-blue-400" />,
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/30',
    badge: 'text-blue-300',
    description:
      'Indicadores de uptime, incidentes de seguridad y tiempo de recuperación alineados con SASB TC-SI.',
  },
  {
    id: 'tcfd',
    name: 'TCFD',
    subtitle: 'Riesgos Climáticos',
    icon: <Cloud className="w-4 h-4 text-sky-400" />,
    bg: 'bg-sky-500/10',
    border: 'border-sky-500/30',
    badge: 'text-sky-300',
    description:
      'Divulgación de riesgos y oportunidades relacionados con el clima según el marco TCFD.',
  },
  {
    id: 'consolidated',
    name: 'Consolidado',
    subtitle: 'GRI + SASB + TCFD',
    icon: <BarChart2 className="w-4 h-4 text-violet-400" />,
    bg: 'bg-violet-500/10',
    border: 'border-violet-500/30',
    badge: 'text-violet-300',
    description:
      'Reporte consolidado que integra los tres estándares con Merkle Root auditable y score ESG ponderado.',
  },
];

export default function EsgStandardsBanner({ esg_rating, esg_score }: EsgStandardsBannerProps) {
  return (
    <div className="rounded-2xl p-6 bg-[#151B2E] border border-white/[0.08]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-sm font-bold text-slate-200">Estándares de Reporting</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Marcos internacionales aplicados en este reporte
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-xs text-slate-400">Rating ESG</p>
            <p
              className="text-2xl font-black"
              style={{
                background: 'linear-gradient(135deg, #059669, #8b5cf6)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              {esg_rating}
            </p>
          </div>
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center font-black text-lg text-white"
            style={{ background: 'linear-gradient(135deg, #059669, #8b5cf6)' }}
          >
            {esg_score.toFixed(0)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {STANDARDS.map((s) => (
          <div
            key={s.id}
            className={`rounded-xl p-4 border ${s.bg} ${s.border} flex flex-col gap-2 hover:shadow-sm transition-shadow`}
          >
            <div className="flex items-center gap-2">
              {s.icon}
              <span className={`text-xs font-bold ${s.badge}`}>{s.name}</span>
            </div>
            <p className="text-xs font-semibold text-slate-300">{s.subtitle}</p>
            <p className="text-xs text-slate-400 leading-relaxed">{s.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
