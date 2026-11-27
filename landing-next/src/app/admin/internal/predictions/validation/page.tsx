'use client';

import { useEffect, useState } from 'react';
import { useAuthStore } from '@/contexts/auth-store';
import { useToast } from '@/hooks/use-toast';
import { useValidationData, PredictorMetrics } from './hooks/useValidationData';
import {
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  Activity,
  Gauge,
  TrendingDown,
  Database,
  CheckCircle2,
  XCircle,
} from 'lucide-react';

function driftBadge(drift: string | undefined) {
  if (drift === 'severe')
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-red-500/15 text-red-300 border border-red-500/30">
        DRIFT SEVERO
      </span>
    );
  if (drift === 'moderate')
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
        DRIFT MODERADO
      </span>
    );
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
      OK
    </span>
  );
}

function calibrationBadge(calibrationError: number) {
  if (calibrationError > 0.15)
    return <span className="text-red-400 font-semibold">Sobreconfiado</span>;
  return <span className="text-emerald-400 font-semibold">Calibrado</span>;
}

function MetricCard({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="p-4 bg-[#0B0F19] rounded-xl">
      <p className="text-sm text-slate-400 mb-1">{label}</p>
      <p className="text-2xl font-bold text-slate-100">
        {value}
        {suffix && <span className="text-sm font-normal text-slate-500 ml-1">{suffix}</span>}
      </p>
    </div>
  );
}

function PredictorRow({
  name,
  metrics,
  drift,
  calibration,
  onCalibrate,
  calibrating,
}: {
  name: string;
  metrics: PredictorMetrics;
  drift?: string;
  calibration?: { confidence_factor: number; reason: string };
  onCalibrate: () => void;
  calibrating: boolean;
}) {
  return (
    <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-400" />
            {name}
          </h3>
          <p className="text-sm text-slate-500 mt-1">
            {metrics.total_actualized}/{metrics.total_predictions} actualizadas ·{' '}
            {new Date(metrics.last_updated).toLocaleString()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {driftBadge(drift)}
          {calibrationBadge(metrics.calibration_error)}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
        <MetricCard label="MAE" value={metrics.mae.toFixed(2)} />
        <MetricCard label="RMSE" value={metrics.rmse.toFixed(2)} />
        <MetricCard label="MAPE" value={metrics.mape.toFixed(2)} suffix="%" />
        <MetricCard label="Calib. Error" value={metrics.calibration_error.toFixed(3)} />
        <MetricCard label="Predicciones" value={String(metrics.total_predictions)} />
      </div>

      {calibration && (
        <div className="mb-4 px-4 py-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-sm">
          <span className="font-semibold text-blue-300">Última calibración: </span>
          <span className="text-blue-200/80">
            factor {calibration.confidence_factor}x — {calibration.reason}
          </span>
        </div>
      )}

      <button
        onClick={onCalibrate}
        disabled={calibrating || metrics.total_actualized === 0}
        className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 border border-white/[0.08] disabled:bg-white/5 text-white rounded-xl transition-colors text-sm font-medium disabled:cursor-not-allowed"
      >
        <Gauge className={`w-4 h-4 ${calibrating ? 'animate-pulse' : ''}`} />
        <span>{calibrating ? 'Calibrando...' : 'Auto-calibrar ahora'}</span>
      </button>
    </div>
  );
}

export default function PredictionValidationPage() {
  const { isAuthenticated } = useAuthStore();
  const { toast } = useToast();
  const {
    status,
    metrics,
    drift,
    calibrations,
    calibrationExamples,
    datasetTotal,
    loading,
    error,
    refetch,
    calibrate,
  } = useValidationData();
  const [isMounted, setIsMounted] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [calibratingName, setCalibratingName] = useState<string | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await refetch();
    setIsRefreshing(false);
  };

  const handleCalibrate = async (name: string) => {
    setCalibratingName(name);
    try {
      const adj = await calibrate(name);
      toast({
        title: 'Calibración aplicada',
        description: `${name}: factor ${adj.confidence_factor}x — ${adj.reason}`,
      });
    } catch (err) {
      toast({
        title: 'Error de calibración',
        description: err instanceof Error ? err.message : 'Error desconocido',
        variant: 'destructive',
      });
    } finally {
      setCalibratingName(null);
    }
  };

  if (!isMounted || loading) {
    return (
      <div className="space-y-6">
        <div className="h-40 bg-white/[0.08] rounded-3xl animate-pulse" />
        <div className="h-64 bg-white/[0.08] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">No autenticado</h1>
          <p className="text-slate-400 mb-4">
            Debés iniciar sesión para ver la validación de predicciones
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
          <h2 className="text-red-300 font-bold text-lg">
            Error al cargar validación de predicciones
          </h2>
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

  const predictorEntries = Object.entries(metrics);

  return (
    <div className="space-y-8 pb-16">
      {/* Hero */}
      <div
        className="relative rounded-3xl overflow-hidden p-8 md:p-10"
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 50%, #134e4a 100%)',
        }}
      >
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-4">
            <ShieldCheck className="w-10 h-10 text-emerald-300" />
            <h1 className="text-3xl md:text-4xl font-bold text-white">
              Validation Layer — Tracking & Calibración
            </h1>
          </div>
          <p className="text-white/80 text-lg max-w-2xl">
            Cada predicción emitida se trackea (impact/cost/time), se actualiza con resultados
            reales y alimenta drift detection y auto-calibración.
          </p>

          <div className="flex items-center gap-4 mt-6">
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <a
              href="/admin/internal/predictions"
              className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors"
            >
              <TrendingDown className="w-4 h-4" />
              <span>Volver a predicciones</span>
            </a>
          </div>
        </div>
      </div>

      {/* Status strip */}
      {status && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-5 flex items-center gap-4">
            {status.status === 'operational' ? (
              <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            ) : (
              <XCircle className="w-8 h-8 text-red-500" />
            )}
            <div>
              <p className="text-sm text-slate-400">Estado</p>
              <p className="font-bold text-slate-100">
                {status.status === 'operational' ? 'Operativo' : status.status}
              </p>
            </div>
          </div>
          <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-5 flex items-center gap-4">
            <Database className="w-8 h-8 text-blue-500" />
            <div>
              <p className="text-sm text-slate-400">Persistencia</p>
              <p className="font-bold text-slate-100">
                {status.persistence_enabled ? 'PostgreSQL' : 'Memoria'}
              </p>
            </div>
          </div>
          <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-5">
            <p className="text-sm text-slate-400 mb-1">Predictores trackeados</p>
            <p className="text-2xl font-bold text-slate-100">{status.predictors_tracked}</p>
          </div>
          <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-5">
            <p className="text-sm text-slate-400 mb-1">Pendientes de actualización</p>
            <p className="text-2xl font-bold text-slate-100">{status.pending_actualizations}</p>
          </div>
        </div>
      )}

      {/* Calibration Monitor — loop de evolución (sidecar autónomo) */}
      {datasetTotal !== null && (
        <div className="bg-[#151B2E] rounded-2xl border border-white/[0.08] p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <TrendingDown className="w-6 h-6 text-violet-600" />
              <div>
                <h2 className="text-lg font-semibold">Monitor de calibración</h2>
                <p className="text-sm text-slate-500">
                  Ejemplos de calibración ingestados al dataset canónico por el loop de evolución
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-slate-100">{calibrationExamples.length}</p>
              <p className="text-xs text-slate-500">dataset: {datasetTotal} ejemplos</p>
            </div>
          </div>
          {calibrationExamples.length === 0 ? (
            <p className="text-sm text-slate-500">
              Ningún predictor descalibrado detectado todavía — el monitor ingesta un ejemplo cuando
              calibration_error &gt; 0.15, MAPE &gt; 10% o hay drift.
            </p>
          ) : (
            <div className="space-y-2">
              {calibrationExamples.slice(0, 5).map((ex, i) => (
                <div
                  key={ex.task_id || i}
                  className="flex items-center justify-between px-4 py-3 bg-[#0B0F19] rounded-xl text-sm"
                >
                  <div>
                    <span className="font-medium text-slate-200">
                      {ex.expected_output?.predictor || 'predictor'}
                    </span>
                    <span className="text-slate-500 ml-2">
                      {ex.input?.query?.match(/cal_err=[^)]*/)?.[0] || ''}
                    </span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30">
                    {ex.expected_output?.recommended_action || 'monitor'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Predictors */}
      <div>
        <h2 className="text-lg font-semibold mb-4">Predictores ({predictorEntries.length})</h2>
        {predictorEntries.length === 0 ? (
          <div className="text-center py-12 bg-[#0B0F19] rounded-2xl">
            <Activity className="w-12 h-12 text-slate-400 mx-auto mb-4" />
            <p className="text-slate-400">No hay predicciones trackeadas todavía</p>
            <p className="text-sm text-slate-500 mt-2">
              Generá una predicción desde el motor y el tracking se registra solo
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {predictorEntries.map(([name, m]) => (
              <PredictorRow
                key={name}
                name={name}
                metrics={m}
                drift={drift[name]}
                calibration={calibrations[name]}
                calibrating={calibratingName === name}
                onCalibrate={() => handleCalibrate(name)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
