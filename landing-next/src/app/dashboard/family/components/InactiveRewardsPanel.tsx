'use client';

import { useInactiveRewards } from '../hooks/useInactiveRewards';
import { Clock, DollarSign, TrendingUp, RefreshCw } from 'lucide-react';

export function InactiveRewardsPanel() {
  const { data, loading, error, refetch, period, setPeriod } = useInactiveRewards();

  const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  };

  return (
    <div className="bg-[#151B2E] rounded-lg shadow p-6 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center">
          <DollarSign className="w-5 h-5 mr-2 text-emerald-400" />
          Inactive Rewards
        </h2>
        <div className="flex items-center gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as 'daily' | 'weekly' | 'monthly')}
            className="text-sm border border-white/[0.15] bg-[#0F1422] text-slate-200 rounded-md px-2 py-1"
          >
            <option value="daily">Hoy</option>
            <option value="weekly">Esta semana</option>
            <option value="monthly">Este mes</option>
          </select>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={loading}
            className="text-slate-400 hover:text-slate-300 disabled:opacity-50"
            title="Actualizar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error ? (
        <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
          <p className="text-sm text-red-300">Error: {error}</p>
        </div>
      ) : loading ? (
        <div className="text-center py-8">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
          <p className="mt-2 text-sm text-slate-400">Cargando datos de rewards...</p>
        </div>
      ) : data ? (
        <div className="space-y-4">
          {/* Main Metrics */}
          <div className="grid md:grid-cols-3 gap-4">
            <div className="bg-emerald-500/10 rounded-lg p-4">
              <div className="text-sm text-emerald-300 mb-1 flex items-center">
                <DollarSign className="w-4 h-4 mr-1" />
                $BYE Ganados
              </div>
              <div className="text-2xl font-bold text-emerald-200">
                {(data.total_bye_earned ?? 0).toFixed(6)}
              </div>
              <div className="text-xs text-emerald-400/80 mt-1">
                {data.transaction_count ?? 0} transacciones
              </div>
            </div>

            <div className="bg-blue-500/10 rounded-lg p-4">
              <div className="text-sm text-blue-300 mb-1 flex items-center">
                <Clock className="w-4 h-4 mr-1" />
                Tiempo Inactivo
              </div>
              <div className="text-2xl font-bold text-blue-200">
                {formatTime(data.total_inactive_seconds ?? 0)}
              </div>
              <div className="text-xs text-blue-400/80 mt-1">
                {(data.total_inactive_hours ?? 0).toFixed(2)} horas totales
              </div>
            </div>

            <div className="bg-amber-500/10 rounded-lg p-4">
              <div className="text-sm text-amber-300 mb-1 flex items-center">
                <TrendingUp className="w-4 h-4 mr-1" />
                Descuento Estimado
              </div>
              <div className="text-2xl font-bold text-amber-200">
                ${(data.estimated_discount_usd ?? 0).toFixed(2)}
              </div>
              <div className="text-xs text-amber-400/80 mt-1">Crédito para próxima factura</div>
            </div>
          </div>

          {/* Info Message */}
          <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-lg p-4">
            <p className="text-sm text-indigo-200/90">
              <strong>¿Cómo funciona?</strong> Cada 30 segundos de inactividad de pantalla genera
              0.00001 $BYE. Estos créditos se aplican como descuento en tu próxima factura.
            </p>
          </div>

          {/* Recent Transactions */}
          {(data.recent_transactions?.length ?? 0) > 0 && (
            <div>
              <h3 className="text-sm font-medium text-slate-300 mb-2">Transacciones Recientes</h3>
              <div className="bg-[#0B0F19] rounded-lg p-3 space-y-2 max-h-48 overflow-y-auto">
                {(data.recent_transactions ?? []).map((tx) => (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between text-sm bg-[#151B2E] p-2 rounded border border-white/[0.08]"
                  >
                    <div className="text-slate-400">
                      {new Date(tx.created_at).toLocaleString('es-ES', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                    <div className="font-medium text-emerald-400">
                      +{(tx.amount_bye ?? 0).toFixed(6)} $BYE
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(data.transaction_count ?? 0) === 0 && (
            <div className="bg-[#0B0F19] border border-white/[0.08] rounded-lg p-4 text-center">
              <p className="text-sm text-slate-400">
                Aún no hay rewards registrados en este período. ¡Deja el dispositivo descansando
                para empezar a ganar!
              </p>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
