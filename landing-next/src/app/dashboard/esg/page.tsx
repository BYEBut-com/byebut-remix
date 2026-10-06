'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { useToast } from '@/hooks/use-toast';
import { useEsgData } from './hooks/useEsgData';
import EsgMetricsGrid from './components/EsgMetricsGrid';
import Co2TrendChart from './components/Co2TrendChart';
import MetricsComparisonChart from './components/MetricsComparisonChart';
import MerkleRootDisplay from './components/MerkleRootDisplay';
import KeyAchievementsSection from './components/KeyAchievementsSection';
import AuditabilityInfo from './components/AuditabilityInfo';
import EsgSkeletonLoader from './components/EsgSkeletonLoader';

export default function EsgDashboardPage() {
  const { isAuthenticated } = useAuthStore();
  const { toast } = useToast();
  const { data, loading, error, refetch } = useEsgData();
  const [isMounted, setIsMounted] = useState(false);

  // Hydration guard — prevents SSR/CSR mismatch
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Not mounted yet (SSR): render skeleton to avoid hydration mismatch
  if (!isMounted || loading) {
    return <EsgSkeletonLoader />;
  }

  // Auth check (secondary — DashboardShell + layout.tsx already guard this)
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-600 mb-4">
            Debes iniciar sesión para ver métricas ESG
          </p>
          <a href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </a>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="m-6 bg-red-50 border border-red-200 rounded-lg p-6">
        <h2 className="text-red-800 font-semibold">Error al cargar datos ESG</h2>
        <p className="text-red-600 text-sm mt-2">{error}</p>
        <button
          onClick={() => refetch()}
          className="mt-4 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors text-sm"
        >
          Reintentar
        </button>
      </div>
    );
  }

  // Empty guard
  if (!data) {
    return (
      <div className="text-center py-16">
        <p className="text-gray-500">No hay datos ESG disponibles.</p>
      </div>
    );
  }

  const isSimulated = data.is_simulated || data.data_mode === 'simulated';

  return (
    <div className="space-y-8 pb-12">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">
          ESG Dashboard
        </h1>
        <p className="text-gray-500 mt-2">
          Resultados de demostración; no representan telemetría operativa.
        </p>
        <p
          role="status"
          className="mt-3 inline-flex rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-900"
        >
          {isSimulated ? '[SIMULADO] Datos sintéticos' : '[NO VERIFICADO] Fuente sin validar'}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
            {data.esg_rating}
          </span>
          <span className="text-xs text-gray-400">
            Score: {data.esg_score.toFixed(1)} / 100
          </span>
        </div>
      </div>

      {/* ── Metrics grid ────────────────────────────────────────────────── */}
      <EsgMetricsGrid
        co2_saved_tonnes={data.total_co2_saved_tonnes}
        total_kwh_avoided={data.total_kwh_avoided}
        esg_score={data.esg_score}
        equivalent_trees={data.equivalent_trees}
      />

      {/* ── Charts ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Co2TrendChart
          total_co2_saved_tonnes={data.total_co2_saved_tonnes}
          events_verified={data.events_verified}
        />
        <MetricsComparisonChart
          total_kwh_avoided={data.total_kwh_avoided}
          equivalent_trees={data.equivalent_trees}
        />
      </div>

      {/* ── Merkle Root ─────────────────────────────────────────────────── */}
      <MerkleRootDisplay
        merkle_root={data.merkle_root}
        report_hash={data.report_hash}
        events_verified={data.events_verified}
        is_auditable={data.is_auditable && !isSimulated}
        onCopy={() =>
          toast({ title: '¡Copiado!', description: 'Merkle Root copiado al portapapeles.' })
        }
      />

      {/* ── Key achievements ────────────────────────────────────────────── */}
      <KeyAchievementsSection achievements={data.key_achievements} />

      {/* ── Auditability info ───────────────────────────────────────────── */}
      <AuditabilityInfo
        reportHash={data.report_hash}
        generatedAt={data.generated_at}
      />
    </div>
  );
}
