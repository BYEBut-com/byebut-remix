'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, ArrowUpRight } from 'lucide-react';

interface CryptoHealthScore {
  sha256_risk_score: number;
  ecdsa_quantum_exposure: number;
  blake3_readiness: number;
  market_panic_indicator: number;
  recommended_action: string;
  last_updated: string;
  sources: string[];
}

interface ValueAnchorIndex {
  vai_score: number;
  co2_saved_kg: number;
  compute_hours: number;
  data_sovereignty_score: number;
  token_backing_ratio: string;
  last_audit: string;
  audit_hash: string;
  algorithm_used: string;
}

export const AntiBurnsRadarCard: React.FC = () => {
  const [healthScore, setHealthScore] = useState<CryptoHealthScore | null>(null);
  const [vai, setVai] = useState<ValueAnchorIndex | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [healthRes, vaiRes] = await Promise.all([
        fetch('/api/v1/predictions/crypto/health-score', { cache: 'no-store' }).then((r) =>
          r.ok ? r.json() : null
        ),
        fetch('/api/v1/blockchain-l1/vai', { cache: 'no-store' }).then((r) =>
          r.ok ? r.json() : null
        ),
      ]);
      if (healthRes) setHealthScore(healthRes);
      if (vaiRes) setVai(vaiRes);
      setUnavailable(!healthRes && !vaiRes);
    } catch (err) {
      console.error('Failed to load Anti-Burns Radar data:', err);
      setUnavailable(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="bg-[#151B2E] border border-white/[0.08] rounded-2xl p-6 text-white shadow-xl shadow-emerald-950/20">
      <div className="flex items-center justify-between border-b border-white/[0.08] pb-4 mb-4">
        <div>
          <h3 className="text-xl font-bold bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
            Radar Criptográfico & Respaldo VAI
          </h3>
          <p className="text-xs text-slate-400">
            Inmunidad Algorítmica SHA-256 vs BLAKE3 • Proyecto Anti-Burns
          </p>
        </div>
        <span className="px-3 py-1 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 animate-pulse">
          Soberano & Post-Cuántica
        </span>
      </div>

      {loading ? (
        <div className="text-sm text-slate-400 py-6 text-center">
          Consultando telemetría criptográfica...
        </div>
      ) : unavailable ? (
        <div className="text-sm text-slate-400 py-6 text-center">
          Telemetría no disponible — los servicios de análisis están offline.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          {/* Métricas de Criptoanálisis */}
          <div className="bg-white/[0.04] p-4 rounded-xl border border-white/[0.08]">
            <h4 className="font-semibold text-emerald-400 text-xs uppercase tracking-wider mb-3">
              1. Salud Criptográfica Global
            </h4>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Riesgo Colisión SHA-256:</span>
                <span className="font-mono text-amber-400">
                  {healthScore ? `${healthScore.sha256_risk_score}%` : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Exposición Cuántica (Shor):</span>
                <span className="font-mono text-cyan-400">
                  {healthScore ? `${healthScore.ecdsa_quantum_exposure}%` : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Preparación BLAKE3 ByeBut:</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {healthScore ? `${healthScore.blake3_readiness}%` : '—'}
                </span>
              </div>
              <div className="flex justify-between border-t border-white/[0.08] pt-2 mt-2">
                <span className="text-slate-300 font-medium">Acción Recomendada:</span>
                <span className="uppercase text-xs font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-300">
                  {healthScore?.recommended_action ?? '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Value Anchor Index */}
          <div className="bg-white/[0.04] p-4 rounded-xl border border-white/[0.08]">
            <h4 className="font-semibold text-cyan-400 text-xs uppercase tracking-wider mb-3">
              2. Value Anchor Index ($BYE)
            </h4>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Índice VAI Compuesto:</span>
                <span className="font-mono text-emerald-300 font-bold">
                  {vai ? `${vai.vai_score} pts` : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Ahorro CO₂ Auditado:</span>
                <span className="font-mono text-slate-200">
                  {vai?.co2_saved_kg != null ? `${vai.co2_saved_kg.toLocaleString()} kg` : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cómputo Enjambre Verificado:</span>
                <span className="font-mono text-slate-200">
                  {vai?.compute_hours != null ? `${vai.compute_hours.toLocaleString()} hrs` : '—'}
                </span>
              </div>
              <div className="flex justify-between border-t border-white/[0.08] pt-2 mt-2">
                <span className="text-slate-300 font-medium">Algoritmo Activo:</span>
                <span className="font-mono text-xs uppercase font-bold text-emerald-400">
                  {vai?.algorithm_used ? `${vai.algorithm_used} (BLAKE3-Ready)` : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Respaldo Real: {vai?.token_backing_ratio ?? (vai ? '—' : 'datos no disponibles')}
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-1 text-slate-400 hover:text-emerald-400 transition-colors disabled:opacity-50"
            title="Actualizar telemetría"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <Link
            href="/dashboard/wallet"
            className="inline-flex items-center gap-1 text-slate-400 hover:text-cyan-400 transition-colors"
          >
            Wallet <ArrowUpRight className="h-3 w-3" />
          </Link>
          <Link
            href="/dashboard/esg"
            className="inline-flex items-center gap-1 text-slate-400 hover:text-emerald-400 transition-colors"
          >
            ESG <ArrowUpRight className="h-3 w-3" />
          </Link>
          <span className="font-mono truncate max-w-[200px]" title={vai?.audit_hash}>
            Hash: {vai?.audit_hash ? `${vai.audit_hash.slice(0, 16)}...` : 'verificando...'}
          </span>
        </div>
      </div>
    </div>
  );
};
export default AntiBurnsRadarCard;
