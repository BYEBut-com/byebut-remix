'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { useToast } from '@/hooks/use-toast';
import { usePredictionData } from './hooks/usePredictionData';
import PredictionMetricsGrid from './components/PredictionMetricsGrid';
import DomainMetricsCard from './components/DomainMetricsCard';
import PredictionSkeletonLoader from './components/PredictionSkeletonLoader';
import { Brain, RefreshCw, AlertCircle, BarChart3, Target, TrendingUp } from 'lucide-react';

type Tab = 'overview' | 'domains' | 'tuning';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'domains', label: 'Por Dominio', icon: <Target className="w-4 h-4" /> },
  { id: 'tuning', label: 'Auto-Tuning', icon: <TrendingUp className="w-4 h-4" /> },
];

export default function PredictionsDashboardPage() {
  const { isAuthenticated } = useAuthStore();
  const { toast } = useToast();
  const { globalMetrics, domainMetrics, thresholds, loading, error, refetch, autoTune } =
    usePredictionData();
  const [isMounted, setIsMounted] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTuning, setIsTuning] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    void refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
    toast({
      title: 'Datos actualizados',
      description: 'Métricas de predicción recargadas correctamente.',
    });
  };

  const handleAutoTune = async () => {
    setIsTuning(true);
    try {
      await autoTune();
      toast({
        title: 'Auto-tuning completado',
        description: 'Thresholds ajustados según datos históricos.',
      });
      await refetch();
    } catch (err) {
      toast({
        title: 'Error en auto-tuning',
        description: err instanceof Error ? err.message : 'Error desconocido',
        variant: 'destructive',
      });
    } finally {
      setIsTuning(false);
    }
  };

  if (!isMounted || loading) return <PredictionSkeletonLoader />;

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">
            Debés iniciar sesión para ver métricas de predicción
          </p>
          <a href="/auth" className="text-emerald-600 hover:underline">
            Ir a autenticación
          </a>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="m-6 rounded-2xl p-8 border border-red-500/30 bg-red-500/10 flex flex-col items-center gap-4">
        <AlertCircle className="w-12 h-12 text-red-400" />
        <div className="text-center">
          <h2 className="text-red-300 font-bold text-lg">Error al cargar métricas de predicción</h2>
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

  return (
    <div className="space-y-8 pb-16">
      {/* ── Hero Header ────────────────────────────────────────────────── */}
      <div
        className="relative rounded-3xl overflow-hidden p-8 md:p-10"
        style={{
          background: 'linear-gradient(135deg, #1e3a5f 0%, #1e40af 40%, #7c3aed 100%)',
        }}
      >
        {/* Decorative orbs */}
        <div
          className="absolute top-0 right-0 w-80 h-80 rounded-full opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #818cf8, transparent)' }}
        />
        <div
          className="absolute bottom-0 left-0 w-64 h-64 rounded-full opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #c084fc, transparent)' }}
        />

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-4">
            <Brain className="w-10 h-10 text-white/90" />
            <h1 className="text-3xl md:text-4xl font-bold text-white">
              Motor de Predicción Multi-Dominio
            </h1>
          </div>
          <p className="text-white/80 text-lg max-w-2xl">
            Métricas de accuracy y aprendizaje continuo por dominio. Sistema auto-calibrado con
            feedback loop verificable.
          </p>

          <div className="flex items-center gap-4 mt-6">
            <a
              href="/dashboard/predictions/validation"
              className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors"
            >
              <Target className="w-4 h-4" />
              <span>Validation Layer</span>
            </a>
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              onClick={handleAutoTune}
              disabled={isTuning || !globalMetrics?.has_sufficient_data}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <TrendingUp className={`w-4 h-4 ${isTuning ? 'animate-pulse' : ''}`} />
              <span>{isTuning ? 'Tuning...' : 'Auto-Tune'}</span>
            </button>
          </div>

          {!globalMetrics?.has_sufficient_data && (
            <div className="mt-4 px-4 py-2 bg-amber-500/20 border border-amber-400/30 rounded-lg">
              <p className="text-amber-200 text-sm">
                ⚠️ Se requieren al menos 10 predicciones ejecutadas para habilitar auto-tuning
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── Tabs ───────────────────────────────────────────────────────── */}
      <div className="flex gap-2 border-b border-white/[0.08]">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-3 font-medium transition-colors border-b-2 ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ── Tab Content ────────────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <PredictionMetricsGrid
            metrics={globalMetrics?.accuracy_metrics}
            hasSufficientData={globalMetrics?.has_sufficient_data}
          />

          {thresholds && (
            <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Target className="w-5 h-5 text-blue-600" />
                Thresholds Aprendidos
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-[#0B0F19] rounded-xl">
                  <p className="text-sm text-slate-400 mb-1">Confianza</p>
                  <p className="text-2xl font-bold text-slate-100">
                    {thresholds.thresholds.confidence_adjustment_factor.toFixed(2)}x
                  </p>
                </div>
                <div className="p-4 bg-[#0B0F19] rounded-xl">
                  <p className="text-sm text-slate-400 mb-1">Impacto</p>
                  <p className="text-2xl font-bold text-slate-100">
                    {thresholds.thresholds.impact_weight_adjustment.toFixed(2)}x
                  </p>
                </div>
                <div className="p-4 bg-[#0B0F19] rounded-xl">
                  <p className="text-sm text-slate-400 mb-1">Riesgo</p>
                  <p className="text-2xl font-bold text-slate-100">
                    {thresholds.thresholds.risk_weight_adjustment.toFixed(2)}x
                  </p>
                </div>
                <div className="p-4 bg-[#0B0F19] rounded-xl">
                  <p className="text-sm text-slate-400 mb-1">Esfuerzo</p>
                  <p className="text-2xl font-bold text-slate-100">
                    {thresholds.thresholds.effort_weight_adjustment.toFixed(2)}x
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-4">
                Última actualización:{' '}
                {new Date(thresholds.thresholds.last_updated).toLocaleString()}
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'domains' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">Métricas por Dominio</h3>
            <span className="text-sm text-slate-400">
              {domainMetrics?.total_domains || 0} dominios con datos
            </span>
          </div>

          {domainMetrics?.domains && Object.keys(domainMetrics.domains).length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(domainMetrics.domains).map(([domain, metrics]) => (
                <DomainMetricsCard key={domain} domain={domain} metrics={metrics} />
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-[#0B0F19] rounded-2xl">
              <Brain className="w-12 h-12 text-slate-400 mx-auto mb-4" />
              <p className="text-slate-400">No hay datos de dominios disponibles aún</p>
              <p className="text-sm text-slate-500 mt-2">
                Las métricas aparecerán aquí después de registrar feedback de predicciones
              </p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'tuning' && (
        <div className="space-y-6">
          <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-600" />
              Auto-Tuning del Motor de Predicción
            </h3>
            <p className="text-slate-400 mb-6">
              El sistema ajusta automáticamente los thresholds de predicción basándose en datos
              históricos. Esto mejora la accuracy de predicciones futuras.
            </p>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-[#0B0F19] rounded-xl">
                <div>
                  <p className="font-medium">Datos suficientes</p>
                  <p className="text-sm text-slate-400">Mínimo 10 predicciones ejecutadas</p>
                </div>
                <div
                  className={`px-3 py-1 rounded-full text-sm font-medium ${
                    globalMetrics?.has_sufficient_data
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {globalMetrics?.has_sufficient_data ? '✓ Sí' : '✗ No'}
                </div>
              </div>

              <button
                onClick={handleAutoTune}
                disabled={isTuning || !globalMetrics?.has_sufficient_data}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white rounded-xl font-medium transition-colors disabled:cursor-not-allowed"
              >
                {isTuning ? 'Ejecutando auto-tuning...' : 'Ejecutar Auto-Tuning'}
              </button>
            </div>
          </div>

          {thresholds && (
            <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
              <h4 className="font-semibold mb-4">Thresholds Actuales</h4>
              <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl overflow-x-auto text-sm">
                {JSON.stringify(thresholds.thresholds, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
