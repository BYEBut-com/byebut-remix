'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { useSubscription } from '@/hooks/useSubscription';
import ModulePaywall from '@/components/dashboard/ModulePaywall';
import { useToast } from '@/hooks/use-toast';
import { useEsgData } from './hooks/useEsgData';
import EsgMetricsGrid from './components/EsgMetricsGrid';
import Co2TrendChart from './components/Co2TrendChart';
import EsgRadarChart from './components/EsgRadarChart';
import MerkleRootDisplay from './components/MerkleRootDisplay';
import KeyAchievementsSection from './components/KeyAchievementsSection';
import AuditabilityInfo from './components/AuditabilityInfo';
import EsgSkeletonLoader from './components/EsgSkeletonLoader';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';
import EsgCertificatesTable from './components/EsgCertificatesTable';
import EsgStandardsBanner from './components/EsgStandardsBanner';
import { ModuleErrorBoundary } from '@/components/error-boundary';
import { Leaf, RefreshCw, AlertCircle, BarChart3, FileCheck2, BookOpen } from 'lucide-react';

type Tab = 'overview' | 'certificates' | 'standards';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Resumen', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'certificates', label: 'Certificados', icon: <FileCheck2 className="w-4 h-4" /> },
  { id: 'standards', label: 'Estándares', icon: <BookOpen className="w-4 h-4" /> },
];

export default function EsgDashboardPage() {
  const { isAuthenticated } = useAuthStore();
  const { toast } = useToast();
  const { data, certificates, loading, error, refetch } = useEsgData();
  const { subscription: subStatus, isLoading: subLoading } = useSubscription();
  const [isMounted, setIsMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
    toast({ title: 'Datos actualizados', description: 'Reporte ESG recargado correctamente.' });
  };

  if (!isMounted || loading) return <EsgSkeletonLoader />;

  if (subLoading) return <EsgSkeletonLoader />;

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">Debés iniciar sesión para ver métricas ESG</p>
          <a href="/auth" className="text-emerald-400 hover:underline">
            Ir a autenticación
          </a>
        </div>
      </div>
    );
  }

  if (!subStatus.hasActiveSubscription) {
    return <ModulePaywall moduleName="ESG Dashboard" />;
  }

  if (error) {
    return (
      <div className="m-6 rounded-2xl p-8 border border-red-500/30 bg-red-500/10 flex flex-col items-center gap-4">
        <AlertCircle className="w-12 h-12 text-red-400" />
        <div className="text-center">
          <h2 className="text-red-300 font-bold text-lg">Error al cargar datos ESG</h2>
          <p className="text-red-300/80 text-sm mt-2">{error}</p>
        </div>
        <button
          onClick={() => refetch()}
          className="px-5 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors text-sm font-semibold"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="text-center py-16">
        <p className="text-slate-400">No hay datos ESG disponibles.</p>
      </div>
    );
  }

  const isSimulated = data.is_simulated || data.data_mode === 'simulated';

  return (
    <div className="space-y-8 pb-16">
      {/* ── Hero Header ────────────────────────────────────────────────── */}
      <div
        className="relative rounded-3xl overflow-hidden p-8 md:p-10"
        style={{
          background: 'linear-gradient(135deg, #064e3b 0%, #065f46 40%, #1e3a5f 100%)',
        }}
      >
        {/* Decorative orbs */}
        <div
          className="absolute top-0 right-0 w-80 h-80 rounded-full opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #34d399, transparent)' }}
        />
        <div
          className="absolute bottom-0 left-0 w-64 h-64 rounded-full opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #818cf8, transparent)' }}
        />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/10 backdrop-blur flex items-center justify-center flex-shrink-0 border border-white/20">
              <Leaf className="w-7 h-7 text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
                  ESG Dashboard
                </h1>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-bold text-emerald-300">
                  {data.esg_rating}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-400/30 text-xs font-semibold text-amber-300">
                  {isSimulated ? '🔬 SIMULADO' : '⚠️ No verificado'}
                </span>
              </div>
              <p className="text-emerald-200/80 text-sm mt-2 max-w-lg">
                Reporte de impacto ambiental de ejemplo. Los datos mostrados son ilustrativos — no
                representan mediciones reales de tu organización.
              </p>
              <div className="flex flex-wrap gap-3 mt-4">
                {[
                  {
                    label: 'GRI 305',
                    color: 'bg-emerald-500/30 text-emerald-200 border-emerald-500/40',
                  },
                  { label: 'SASB TC-SI', color: 'bg-blue-500/30 text-blue-200 border-blue-500/40' },
                  { label: 'TCFD', color: 'bg-sky-500/30 text-sky-200 border-sky-500/40' },
                  {
                    label: 'ISO 14064',
                    color: 'bg-violet-500/30 text-violet-200 border-violet-500/40',
                  },
                ].map((badge) => (
                  <span
                    key={badge.label}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${badge.color}`}
                  >
                    {badge.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-3">
            <div className="text-right">
              <p className="text-emerald-300/60 text-xs font-semibold uppercase tracking-wider">
                Score global
              </p>
              <p className="text-5xl font-black text-white mt-1">
                {(data.esg_score ?? 0).toFixed(1)}
              </p>
              <p className="text-emerald-300/60 text-xs">sobre 100 puntos</p>
            </div>
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-xs font-semibold hover:bg-white/20 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? 'Actualizando…' : 'Actualizar datos'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Metrics Grid ─────────────────────────────────────────────── */}
      <ModuleErrorBoundary moduleName="Métricas ESG">
        <EsgMetricsGrid
          co2_saved_tonnes={data.total_co2_saved_tonnes}
          total_kwh_avoided={data.total_kwh_avoided}
          esg_score={data.esg_score}
          equivalent_trees={data.equivalent_trees}
        />
      </ModuleErrorBoundary>

      {/* ── Tabs ─────────────────────────────────────────────────────── */}
      <div
        role="tablist"
        aria-label="Secciones del reporte ESG"
        className="flex gap-1 p-1 rounded-xl w-fit bg-white/[0.05] border border-white/[0.08]"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            id={`esg-tab-${tab.id}`}
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`esg-panel-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 ${
              activeTab === tab.id
                ? 'bg-[#0F1422] text-white shadow-sm border border-white/[0.08]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Tab: Overview ────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div
          id="esg-panel-overview"
          role="tabpanel"
          aria-labelledby="esg-tab-overview"
          className="space-y-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ModuleErrorBoundary moduleName="Tendencia de CO₂">
              <Co2TrendChart
                total_co2_saved_tonnes={data.total_co2_saved_tonnes}
                events_verified={data.events_verified}
              />
            </ModuleErrorBoundary>
            <ModuleErrorBoundary moduleName="Radar ESG">
              <EsgRadarChart
                esg_score={data.esg_score}
                total_co2_saved_tonnes={data.total_co2_saved_tonnes}
                total_kwh_avoided={data.total_kwh_avoided}
                equivalent_trees={data.equivalent_trees}
                events_verified={data.events_verified}
              />
            </ModuleErrorBoundary>
          </div>

          <ModuleErrorBoundary moduleName="Verificación Merkle">
            <MerkleRootDisplay
              merkle_root={data.merkle_root}
              report_hash={data.report_hash}
              events_verified={data.events_verified}
              is_auditable={data.is_auditable && !isSimulated}
              onCopy={() =>
                toast({ title: '¡Copiado!', description: 'Merkle Root copiado al portapapeles.' })
              }
            />
          </ModuleErrorBoundary>

          <KeyAchievementsSection achievements={data.key_achievements} />

          <AuditabilityInfo reportHash={data.report_hash} generatedAt={data.generated_at} />
        </div>
      )}

      {/* ── Tab: Certificates ────────────────────────────────────────── */}
      {activeTab === 'certificates' && (
        <div id="esg-panel-certificates" role="tabpanel" aria-labelledby="esg-tab-certificates">
          <ModuleErrorBoundary moduleName="Certificados ESG">
            <EsgCertificatesTable certificates={certificates} />
          </ModuleErrorBoundary>
        </div>
      )}

      {/* ── Tab: Standards ───────────────────────────────────────────── */}
      {activeTab === 'standards' && (
        <div
          id="esg-panel-standards"
          role="tabpanel"
          aria-labelledby="esg-tab-standards"
          className="space-y-6"
        >
          <EsgStandardsBanner esg_rating={data.esg_rating} esg_score={data.esg_score} />
          <AuditabilityInfo reportHash={data.report_hash} generatedAt={data.generated_at} />
        </div>
      )}
      <div className="px-6 pb-6">
        <ComplianceDisclaimer
          vertical="ESG"
          note="Las métricas y el rating ESG son estimaciones de la plataforma y no una certificación emitida por un organismo acreditado."
        />
      </div>
    </div>
  );
}
