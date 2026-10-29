'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface TechSignal {
  id: string;
  title: string;
  source: string;
  category: TechCategory;
  relevance: number; // 0-100
  sentiment: 'bullish' | 'bearish' | 'neutral';
  engines: PredictionEngine[]; // qué motores activa
  timestamp: Date;
  summary: string;
  tags: string[];
  urgency: 'low' | 'medium' | 'high' | 'critical';
}

type TechCategory =
  | 'ai-ml'
  | 'web3-crypto'
  | 'security'
  | 'cloud'
  | 'frameworks'
  | 'regulations'
  | 'competitors'
  | 'esg-sustainability';

type PredictionEngine =
  | 'code-analysis'
  | 'predictions'
  | 'insights'
  | 'workflow'
  | 'creativity'
  | 'technology'
  | 'market';

interface RadarSector {
  id: TechCategory;
  label: string;
  icon: string;
  color: string;
  signalCount: number;
  avgRelevance: number;
  trend: 'rising' | 'stable' | 'falling';
}

interface MarketPulse {
  techIndex: number;
  aiAdoption: number;
  cryptoSentiment: number;
  regulatoryRisk: number;
  lastUpdated: Date;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const RUST_SIDECAR_URL = process.env.NEXT_PUBLIC_RUST_SIDECAR_URL || 'http://localhost:8080';

const CATEGORY_CONFIG: Record<
  TechCategory,
  { label: string; icon: string; color: string; gradient: string }
> = {
  'ai-ml': {
    label: 'IA & ML',
    icon: '🧠',
    color: 'text-purple-400',
    gradient: 'from-purple-950/40 to-purple-900/20',
  },
  'web3-crypto': {
    label: 'Web3 / Crypto',
    icon: '⛓️',
    color: 'text-amber-400',
    gradient: 'from-amber-950/40 to-amber-900/20',
  },
  security: {
    label: 'Seguridad',
    icon: '🛡️',
    color: 'text-red-400',
    gradient: 'from-red-950/40 to-red-900/20',
  },
  cloud: {
    label: 'Cloud / Infra',
    icon: '☁️',
    color: 'text-sky-400',
    gradient: 'from-sky-950/40 to-sky-900/20',
  },
  frameworks: {
    label: 'Frameworks',
    icon: '⚙️',
    color: 'text-emerald-400',
    gradient: 'from-emerald-950/40 to-emerald-900/20',
  },
  regulations: {
    label: 'Regulaciones',
    icon: '📋',
    color: 'text-blue-400',
    gradient: 'from-blue-950/40 to-blue-900/20',
  },
  competitors: {
    label: 'Competidores',
    icon: '🏁',
    color: 'text-orange-400',
    gradient: 'from-orange-950/40 to-orange-900/20',
  },
  'esg-sustainability': {
    label: 'ESG / Sostenibilidad',
    icon: '🌱',
    color: 'text-teal-400',
    gradient: 'from-teal-950/40 to-teal-900/20',
  },
};

const ENGINE_CONFIG: Record<PredictionEngine, { label: string; color: string }> = {
  'code-analysis': { label: 'Código', color: 'bg-blue-900/60 text-blue-300 border-blue-800/60' },
  predictions: {
    label: 'Predicciones',
    color: 'bg-purple-900/60 text-purple-300 border-purple-800/60',
  },
  insights: { label: 'Insights', color: 'bg-amber-900/60 text-amber-300 border-amber-800/60' },
  workflow: {
    label: 'Workflow',
    color: 'bg-emerald-900/60 text-emerald-300 border-emerald-800/60',
  },
  creativity: { label: 'Creatividad', color: 'bg-pink-900/60 text-pink-300 border-pink-800/60' },
  technology: { label: 'Tecnología', color: 'bg-sky-900/60 text-sky-300 border-sky-800/60' },
  market: { label: 'Mercado', color: 'bg-orange-900/60 text-orange-300 border-orange-800/60' },
};

// ─── Synthetic signals ────────────────────────────────────────────────────────

function generateSyntheticSignals(): TechSignal[] {
  const now = new Date();
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60000);

  return [
    {
      id: 'sig-001',
      title: 'Gemini 2.0 Flash Live API ya disponible con audio nativo',
      source: 'Google DeepMind Blog',
      category: 'ai-ml',
      relevance: 97,
      sentiment: 'bullish',
      engines: ['technology', 'predictions', 'market'],
      timestamp: minutesAgo(12),
      summary:
        'Google lanza Gemini 2.0 Flash con capacidades multimodales nativas en tiempo real. Alto impacto para ByeBut AI features — streaming bidireccional, audio, video sin conversión.',
      tags: ['gemini', 'google', 'multimodal', 'live-api'],
      urgency: 'critical',
    },
    {
      id: 'sig-002',
      title: 'Rust supera a Go en benchmarks de concurrencia web 2026',
      source: 'TechBenchmark.io',
      category: 'frameworks',
      relevance: 91,
      sentiment: 'bullish',
      engines: ['technology', 'code-analysis', 'insights'],
      timestamp: minutesAgo(28),
      summary:
        'Actix-web (Rust) es 3.2x más rápido que Gin (Go) bajo alta carga. Valida arquitectura del Rust Sidecar de ByeBut con Actix-web en puerto 8080.',
      tags: ['rust', 'actix-web', 'performance', 'concurrencia'],
      urgency: 'medium',
    },
    {
      id: 'sig-003',
      title: 'EU AI Act: nuevas obligaciones para sistemas de alto riesgo',
      source: 'EU Official Journal',
      category: 'regulations',
      relevance: 88,
      sentiment: 'neutral',
      engines: ['predictions', 'insights', 'market'],
      timestamp: minutesAgo(45),
      summary:
        'La CE activa artículo 13-17 del AI Act para clasificación biométrica e infraestructura crítica. Requiere auditoría ESG adicional en módulos de ByeBut.',
      tags: ['eu-ai-act', 'compliance', 'biometrics', 'regulation'],
      urgency: 'high',
    },
    {
      id: 'sig-004',
      title: 'Solana DeFi TVL supera $15B por primera vez en 2026',
      source: 'DeFiLlama',
      category: 'web3-crypto',
      relevance: 82,
      sentiment: 'bullish',
      engines: ['market', 'predictions', 'creativity'],
      timestamp: minutesAgo(67),
      summary:
        'TVL en Solana alcanza máximos históricos. Oportunidad para features de $BYE Token e integración DeFi en ByeBut vertical Web3.',
      tags: ['solana', 'defi', 'tvl', 'web3', '$bye'],
      urgency: 'medium',
    },
    {
      id: 'sig-005',
      title: 'CVE-2026-41247: vulnerabilidad crítica en JWT parsing',
      source: 'NVD / NIST',
      category: 'security',
      relevance: 95,
      sentiment: 'bearish',
      engines: ['code-analysis', 'predictions', 'insights'],
      timestamp: minutesAgo(89),
      summary:
        'Vulnerabilidad crítica CVSS 9.8 en jsonwebtoken < 9.1.0 permite bypass de firma. Verificar versión en server/ y landing-next/ urgentemente.',
      tags: ['jwt', 'cve', 'security', 'critical'],
      urgency: 'critical',
    },
    {
      id: 'sig-006',
      title: 'Vercel lanza Edge Config con latencia <1ms globalmente',
      source: 'Vercel Blog',
      category: 'cloud',
      relevance: 76,
      sentiment: 'bullish',
      engines: ['workflow', 'technology', 'predictions'],
      timestamp: minutesAgo(112),
      summary:
        'Vercel Edge Config permite leer configuración en <1ms. Aplicable para feature flags y configuración dinámica de verticales en ByeBut.',
      tags: ['vercel', 'edge', 'latency', 'cdn'],
      urgency: 'low',
    },
    {
      id: 'sig-007',
      title: 'Next.js 16: Turbopack ahora default en producción',
      source: 'Vercel / Next.js GitHub',
      category: 'frameworks',
      relevance: 89,
      sentiment: 'bullish',
      engines: ['code-analysis', 'workflow', 'technology'],
      timestamp: minutesAgo(156),
      summary:
        'Turbopack se convierte en bundler por defecto en Next.js 16 con compilaciones 83% más rápidas. Migración requerida en landing-next/.',
      tags: ['nextjs', 'turbopack', 'bundler', 'performance'],
      urgency: 'medium',
    },
    {
      id: 'sig-008',
      title: 'ISO 14064-3 actualizado: nuevos estándares Scope 3 CO2',
      source: 'ISO.org',
      category: 'esg-sustainability',
      relevance: 84,
      sentiment: 'neutral',
      engines: ['insights', 'market', 'predictions'],
      timestamp: minutesAgo(203),
      summary:
        'ISO actualiza GHG con énfasis en Scope 3 digital. Afecta directamente a co2_tracker.rs y certificados Merkle ESG de ByeBut.',
      tags: ['iso-14064', 'co2', 'scope3', 'esg', 'merkle'],
      urgency: 'high',
    },
    {
      id: 'sig-009',
      title: 'Supabase Vector soporta embeddings Gemini nativos',
      source: 'Supabase Blog',
      category: 'cloud',
      relevance: 79,
      sentiment: 'bullish',
      engines: ['technology', 'code-analysis', 'creativity'],
      timestamp: minutesAgo(241),
      summary:
        'Supabase pgvector integra embeddings text-embedding-004 desde SQL. Potencial para búsqueda semántica en marketplace ByeBut.',
      tags: ['supabase', 'pgvector', 'gemini', 'embeddings'],
      urgency: 'low',
    },
    {
      id: 'sig-010',
      title: 'Competidor directo levanta $42M Series B — App parental AI',
      source: 'Crunchbase',
      category: 'competitors',
      relevance: 93,
      sentiment: 'bearish',
      engines: ['market', 'predictions', 'creativity'],
      timestamp: minutesAgo(318),
      summary:
        'Startup de control parental con IA recauda $42M en Serie B. Competencia directa con vertical Familias de ByeBut. Revisar ventajas: $BYE Token, ESG, multi-vertical.',
      tags: ['competencia', 'funding', 'parental-ai', 'startup'],
      urgency: 'high',
    },
  ];
}

function computeMarketPulse(signals: TechSignal[]): MarketPulse {
  const bullish = signals.filter((s) => s.sentiment === 'bullish').length;
  const bearish = signals.filter((s) => s.sentiment === 'bearish').length;
  const total = signals.length || 1;
  const aiSignals = signals.filter((s) => s.category === 'ai-ml');
  const cryptoSignals = signals.filter((s) => s.category === 'web3-crypto');
  const regSignals = signals.filter((s) => s.category === 'regulations');

  return {
    techIndex: Math.round(((bullish - bearish + total) / (total * 2)) * 100),
    aiAdoption:
      aiSignals.length > 0
        ? Math.round(aiSignals.reduce((a, s) => a + s.relevance, 0) / aiSignals.length)
        : 50,
    cryptoSentiment:
      cryptoSignals.length > 0
        ? Math.round(
            cryptoSignals.reduce(
              (a, s) => a + (s.sentiment === 'bullish' ? s.relevance : 100 - s.relevance),
              0
            ) / cryptoSignals.length
          )
        : 50,
    regulatoryRisk:
      regSignals.length > 0
        ? Math.round(regSignals.reduce((a, s) => a + s.relevance, 0) / regSignals.length)
        : 30,
    lastUpdated: new Date(),
  };
}

function computeRadarSectors(signals: TechSignal[]): RadarSector[] {
  return (Object.keys(CATEGORY_CONFIG) as TechCategory[]).map((cat) => {
    const catSignals = signals.filter((s) => s.category === cat);
    const avgRelevance =
      catSignals.length > 0
        ? Math.round(catSignals.reduce((a, s) => a + s.relevance, 0) / catSignals.length)
        : 0;
    const bullishCount = catSignals.filter((s) => s.sentiment === 'bullish').length;
    const bearishCount = catSignals.filter((s) => s.sentiment === 'bearish').length;

    return {
      id: cat,
      label: CATEGORY_CONFIG[cat].label,
      icon: CATEGORY_CONFIG[cat].icon,
      color: CATEGORY_CONFIG[cat].color,
      signalCount: catSignals.length,
      avgRelevance,
      trend:
        bullishCount > bearishCount ? 'rising' : bearishCount > bullishCount ? 'falling' : 'stable',
    };
  });
}

function formatTimeAgo(date: Date): string {
  const diff = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diff < 1) return 'ahora';
  if (diff < 60) return `${diff}m`;
  const hours = Math.floor(diff / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function RelevanceMeter({ value, urgency }: { value: number; urgency: TechSignal['urgency'] }) {
  const color =
    urgency === 'critical'
      ? 'bg-red-500'
      : urgency === 'high'
        ? 'bg-orange-500'
        : urgency === 'medium'
          ? 'bg-amber-500'
          : 'bg-emerald-500';
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-14 h-1.5 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${value}%` }}
        />
      </div>
      <span className="text-[10px] text-slate-400 font-mono">{value}%</span>
    </div>
  );
}

function SentimentBadge({ sentiment }: { sentiment: TechSignal['sentiment'] }) {
  const config = {
    bullish: {
      label: '▲ Alcista',
      cls: 'bg-emerald-950/80 text-emerald-300 border-emerald-800/60',
    },
    bearish: { label: '▼ Bajista', cls: 'bg-red-950/80 text-red-300 border-red-800/60' },
    neutral: {
      label: '◆ Neutro',
      cls: 'bg-slate-800/80 text-slate-300 border-slate-700/60',
    },
  };
  const { label, cls } = config[sentiment];
  return (
    <span className={`text-[9px] font-medium px-1.5 py-0.5 rounded border ${cls}`}>{label}</span>
  );
}

function UrgencyDot({ urgency }: { urgency: TechSignal['urgency'] }) {
  const colors: Record<string, string> = {
    critical: 'bg-red-500 shadow-red-500/50',
    high: 'bg-orange-500 shadow-orange-500/50',
    medium: 'bg-amber-500 shadow-amber-500/50',
    low: 'bg-slate-500',
  };
  const pulse = urgency === 'critical' ? 'animate-pulse' : '';
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full shadow-lg shrink-0 mt-1 ${colors[urgency]} ${pulse}`}
    />
  );
}

function GaugeRing({
  value,
  label,
  strokeColor,
}: {
  value: number;
  label: string;
  strokeColor: string;
}) {
  const r = 18;
  const circ = 2 * Math.PI * r;
  const offset = circ - (value / 100) * circ;

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-12 h-12">
        <svg
          width="48"
          height="48"
          viewBox="0 0 48 48"
          className="rotate-[-90deg]"
          style={{ display: 'block' }}
        >
          <circle cx="24" cy="24" r={r} fill="none" stroke="#1e293b" strokeWidth="4" />
          <circle
            cx="24"
            cy="24"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="4"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 1.2s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center rotate-0">
          <span className="text-[11px] font-bold text-white font-mono">{value}</span>
        </div>
      </div>
      <span className="text-[9px] text-slate-500 text-center leading-tight mt-0.5 max-w-[48px]">
        {label}
      </span>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function TechRadarPanel() {
  const [signals, setSignals] = useState<TechSignal[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<TechCategory | 'all'>('all');
  const [selectedSignal, setSelectedSignal] = useState<TechSignal | null>(null);
  const [pulse, setPulse] = useState<MarketPulse | null>(null);
  const [sectors, setSectors] = useState<RadarSector[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [filterUrgency, setFilterUrgency] = useState<'all' | 'critical' | 'high'>('all');
  const [sortBy, setSortBy] = useState<'relevance' | 'time' | 'urgency'>('relevance');
  const [rustConnected, setRustConnected] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadSignals = useCallback(async () => {
    setIsLoading(true);
    let loadedFromRust = false;
    try {
      const res = await fetch(`${RUST_SIDECAR_URL}/api/v1/predictions/tech-radar/signals`, {
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.signals && Array.isArray(data.signals) && data.signals.length > 0) {
          const mappedSignals: TechSignal[] = data.signals.map(
            (s: {
              id: string;
              title: string;
              source: string;
              category: TechCategory;
              relevance: number;
              sentiment: 'bullish' | 'bearish' | 'neutral';
              engines: PredictionEngine[];
              timestamp: string;
              summary: string;
              tags: string[];
              urgency: 'low' | 'medium' | 'high' | 'critical';
            }) => ({
              ...s,
              timestamp: new Date(s.timestamp),
            })
          );
          setSignals(mappedSignals);
          if (data.pulse) {
            setPulse({
              techIndex: data.pulse.tech_index ?? 78,
              aiAdoption: data.pulse.ai_adoption ?? 85,
              cryptoSentiment: data.pulse.crypto_sentiment ?? 72,
              regulatoryRisk: data.pulse.regulatory_risk ?? 42,
              lastUpdated: new Date(data.pulse.last_updated ?? Date.now()),
            });
          } else {
            setPulse(computeMarketPulse(mappedSignals));
          }
          setSectors(computeRadarSectors(mappedSignals));
          setRustConnected(true);
          loadedFromRust = true;
        }
      }
    } catch {
      setRustConnected(false);
    }

    if (!loadedFromRust) {
      const synth = generateSyntheticSignals();
      setSignals(synth);
      setPulse(computeMarketPulse(synth));
      setSectors(computeRadarSectors(synth));
    }

    setLastRefresh(new Date());
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void loadSignals();
  }, [loadSignals]);

  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(
        () => {
          void loadSignals();
        },
        5 * 60 * 1000
      );
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoRefresh, loadSignals]);

  const filteredSignals = signals
    .filter((s) => selectedCategory === 'all' || s.category === selectedCategory)
    .filter((s) => {
      if (filterUrgency === 'critical') return s.urgency === 'critical';
      if (filterUrgency === 'high') return s.urgency === 'critical' || s.urgency === 'high';
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'relevance') return b.relevance - a.relevance;
      if (sortBy === 'time') return b.timestamp.getTime() - a.timestamp.getTime();
      const urgMap: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
      return (urgMap[b.urgency] ?? 0) - (urgMap[a.urgency] ?? 0);
    });

  const criticalCount = signals.filter((s) => s.urgency === 'critical').length;

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#090D16] text-white select-none">
      {/* Header (Golden Viewport 32px h-8) */}
      <div className="flex items-center justify-between h-8 px-3 border-b border-white/[0.08] bg-[#0F1422] shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-sm">📡</span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Tech Radar
          </span>
          {criticalCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[9px] font-bold animate-pulse">
              {criticalCount} CRÍTICO{criticalCount > 1 ? 'S' : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`flex items-center gap-1 text-[9px] ${rustConnected ? 'text-emerald-400' : 'text-slate-500'}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${rustConnected ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`}
            />
            {rustConnected ? 'Rust Live' : 'Demo'}
          </span>
          <button
            onClick={() => setAutoRefresh((v) => !v)}
            aria-label={
              autoRefresh
                ? 'Desactivar actualización automática'
                : 'Activar actualización automática'
            }
            className={`text-[9px] px-1.5 py-0.5 rounded border transition-colors ${
              autoRefresh
                ? 'border-emerald-800 text-emerald-400 bg-emerald-950/40'
                : 'border-slate-700 text-slate-500 hover:text-slate-300'
            }`}
          >
            {autoRefresh ? '⟳ Auto' : '⟳ Manual'}
          </button>
          <button
            onClick={() => void loadSignals()}
            disabled={isLoading}
            aria-label="Actualizar señales de radar"
            className="text-[9px] px-1.5 py-0.5 rounded border border-slate-700 text-slate-400 hover:text-white disabled:opacity-50 transition-colors"
          >
            {isLoading ? '···' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Market Pulse */}
      {pulse && (
        <div className="shrink-0 px-3 py-2.5 border-b border-slate-800/60 bg-slate-900/30">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
              Market Pulse
            </span>
            <span className="text-[9px] text-slate-600">
              Actualizado {formatTimeAgo(lastRefresh)}
            </span>
          </div>
          <div className="flex items-start justify-around gap-1">
            <GaugeRing value={pulse.techIndex} label="Tech Index" strokeColor="#38bdf8" />
            <GaugeRing value={pulse.aiAdoption} label="IA Adopc." strokeColor="#c084fc" />
            <GaugeRing value={pulse.cryptoSentiment} label="Crypto Sent." strokeColor="#fbbf24" />
            <GaugeRing value={pulse.regulatoryRisk} label="Riesgo Reg." strokeColor="#f87171" />
          </div>
        </div>
      )}

      {/* Category filter pills */}
      <div className="shrink-0 px-3 py-1.5 border-b border-slate-800/60 overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`text-[9px] px-2 py-0.5 rounded whitespace-nowrap transition-colors ${
              selectedCategory === 'all'
                ? 'bg-slate-700 text-white'
                : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/60'
            }`}
          >
            🌐 Todo ({signals.length})
          </button>
          {sectors
            .filter((s) => s.signalCount > 0)
            .sort((a, b) => b.avgRelevance - a.avgRelevance)
            .map((sector) => (
              <button
                key={sector.id}
                onClick={() => setSelectedCategory(sector.id)}
                className={`flex items-center gap-0.5 text-[9px] px-2 py-0.5 rounded whitespace-nowrap transition-colors ${
                  selectedCategory === sector.id
                    ? 'bg-slate-700 text-white border border-slate-600'
                    : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                {CATEGORY_CONFIG[sector.id].icon}
                {sector.label}
                <span className="text-slate-600 ml-0.5">({sector.signalCount})</span>
                {sector.trend === 'rising' && <span className="text-emerald-400">↑</span>}
                {sector.trend === 'falling' && <span className="text-red-400">↓</span>}
              </button>
            ))}
        </div>
      </div>

      {/* Controls row */}
      <div className="shrink-0 flex items-center gap-1.5 px-3 py-1 border-b border-slate-800/40 bg-slate-900/20 text-[9px]">
        <span className="text-slate-600 uppercase tracking-wider">Urgencia:</span>
        {(['all', 'high', 'critical'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilterUrgency(f)}
            className={`px-1.5 py-0.5 rounded transition-colors ${
              filterUrgency === f
                ? 'bg-slate-700 text-white'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {f === 'all' ? 'Todos' : f === 'high' ? '⚠ Alta' : '🔴 Críticos'}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <span className="text-slate-600">Orden:</span>
          {(['relevance', 'time', 'urgency'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSortBy(s)}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                sortBy === s ? 'bg-slate-700 text-white' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {s === 'relevance' ? 'Relevancia' : s === 'time' ? 'Reciente' : 'Urgencia'}
            </button>
          ))}
        </div>
      </div>

      {/* Signal detail */}
      {selectedSignal && (
        <div className="shrink-0 mx-2 my-1.5 p-2.5 rounded-lg border border-slate-700/60 bg-slate-900/70">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="flex items-start gap-1.5">
              <span className="text-base">{CATEGORY_CONFIG[selectedSignal.category].icon}</span>
              <div>
                <div className="text-[11px] font-semibold text-white leading-tight">
                  {selectedSignal.title}
                </div>
                <div className="text-[9px] text-slate-500 mt-0.5">
                  {selectedSignal.source} · {formatTimeAgo(selectedSignal.timestamp)}
                </div>
              </div>
            </div>
            <button
              onClick={() => setSelectedSignal(null)}
              className="text-slate-500 hover:text-white text-[11px] shrink-0 p-1 rounded hover:bg-slate-800"
              aria-label="Cerrar detalle de señal"
            >
              ✕
            </button>
          </div>
          <p className="text-[10px] text-slate-300 leading-relaxed mb-2">
            {selectedSignal.summary}
          </p>
          <div className="flex flex-wrap gap-1 mb-1.5">
            {selectedSignal.engines.map((eng) => (
              <span
                key={eng}
                className={`text-[9px] px-1.5 py-0.5 rounded border ${ENGINE_CONFIG[eng].color}`}
              >
                {ENGINE_CONFIG[eng].label}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {selectedSignal.tags.map((tag) => (
              <span
                key={tag}
                className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-400 border border-slate-700/40"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Signal list */}
      <div className="flex-1 overflow-y-auto px-2 py-1.5 space-y-1">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-500">
            <div className="w-5 h-5 border-2 border-slate-700 border-t-sky-400 rounded-full animate-spin" />
            <span className="text-[11px]">Escaneando señales tech...</span>
          </div>
        ) : filteredSignals.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-2 text-slate-600">
            <span className="text-xl">📡</span>
            <span className="text-[11px]">Sin señales para este filtro</span>
          </div>
        ) : (
          filteredSignals.map((signal) => (
            <button
              key={signal.id}
              onClick={() => setSelectedSignal(selectedSignal?.id === signal.id ? null : signal)}
              className={`w-full text-left p-2 rounded-lg border transition-all hover:brightness-110 bg-gradient-to-r ${CATEGORY_CONFIG[signal.category].gradient} ${
                selectedSignal?.id === signal.id
                  ? 'border-slate-600 bg-slate-800/80'
                  : 'border-slate-800/60 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start gap-1.5">
                <UrgencyDot urgency={signal.urgency} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-[11px] font-medium text-slate-100 leading-snug line-clamp-2">
                      {signal.title}
                    </span>
                    <span className="text-[9px] text-slate-600 shrink-0 mt-0.5">
                      {formatTimeAgo(signal.timestamp)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <SentimentBadge sentiment={signal.sentiment} />
                    <RelevanceMeter value={signal.relevance} urgency={signal.urgency} />
                  </div>
                  <div className="flex items-center gap-1 mt-1 flex-wrap">
                    <span
                      className={`text-[9px] font-medium ${CATEGORY_CONFIG[signal.category].color}`}
                    >
                      {CATEGORY_CONFIG[signal.category].icon}{' '}
                      {CATEGORY_CONFIG[signal.category].label}
                    </span>
                    <span className="text-slate-700 text-[9px]">·</span>
                    <span className="text-[9px] text-slate-500 truncate max-w-[80px]">
                      {signal.source}
                    </span>
                    <span className="text-slate-700 text-[9px]">·</span>
                    <div className="flex gap-0.5 flex-wrap">
                      {signal.engines.slice(0, 2).map((eng) => (
                        <span
                          key={eng}
                          className={`text-[8px] px-1 py-0.5 rounded border ${ENGINE_CONFIG[eng].color}`}
                        >
                          {ENGINE_CONFIG[eng].label}
                        </span>
                      ))}
                      {signal.engines.length > 2 && (
                        <span className="text-[8px] text-slate-600">
                          +{signal.engines.length - 2}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="shrink-0 flex items-center justify-between px-3 py-1 border-t border-slate-800/60 bg-[#090D16]">
        <span className="text-[9px] text-slate-600">
          {filteredSignals.length} señal{filteredSignals.length !== 1 ? 'es' : ''} · 7 motores Rust
        </span>
        <div className="flex items-center gap-1.5 text-[9px]">
          <span className="text-red-400">
            ⬤ {signals.filter((s) => s.urgency === 'critical').length}
          </span>
          <span className="text-orange-400">
            ⬤ {signals.filter((s) => s.urgency === 'high').length}
          </span>
          <span className="text-amber-400">
            ⬤ {signals.filter((s) => s.urgency === 'medium').length}
          </span>
        </div>
      </div>
    </div>
  );
}
