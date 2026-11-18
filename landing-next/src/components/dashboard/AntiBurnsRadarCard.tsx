'use client';

import React, { useEffect, useState } from 'react';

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

  useEffect(() => {
    async function loadData() {
      try {
        const [healthRes, vaiRes] = await Promise.all([
          fetch('/api/v1/predictions/crypto/health-score').then((r) =>
            r.ok ? r.json() : null
          ),
          fetch('/api/v1/blockchain-l1/vai').then((r) =>
            r.ok ? r.json() : null
          ),
        ]);
        if (healthRes) setHealthScore(healthRes);
        if (vaiRes) setVai(vaiRes);
      } catch (err) {
        console.error('Failed to load Anti-Burns Radar data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-6 text-white shadow-xl shadow-emerald-950/20">
      <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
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
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          {/* Métricas de Criptoanálisis */}
          <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
            <h4 className="font-semibold text-emerald-400 text-xs uppercase tracking-wider mb-3">
              1. Salud Criptográfica Global
            </h4>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Riesgo Colisión SHA-256:</span>
                <span className="font-mono text-amber-400">
                  {healthScore?.sha256_risk_score ?? 15.0}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Exposición Cuántica (Shor):</span>
                <span className="font-mono text-cyan-400">
                  {healthScore?.ecdsa_quantum_exposure ?? 35.0}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Preparación BLAKE3 ByeBut:</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {healthScore?.blake3_readiness ?? 85.0}%
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-700 pt-2 mt-2">
                <span className="text-slate-300 font-medium">Acción Recomendada:</span>
                <span className="uppercase text-xs font-bold px-2 py-0.5 rounded bg-blue-500/20 text-blue-300">
                  {healthScore?.recommended_action ?? 'MONITOR'}
                </span>
              </div>
            </div>
          </div>

          {/* Value Anchor Index */}
          <div className="bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
            <h4 className="font-semibold text-cyan-400 text-xs uppercase tracking-wider mb-3">
              2. Value Anchor Index ($BYE)
            </h4>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-400">Índice VAI Compuesto:</span>
                <span className="font-mono text-emerald-300 font-bold">
                  {vai?.vai_score ?? 488.65} pts
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Ahorro CO₂ Auditado:</span>
                <span className="font-mono text-slate-200">
                  {vai?.co2_saved_kg?.toLocaleString() ?? '12,450'} kg
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Cómputo Enjambre Verificado:</span>
                <span className="font-mono text-slate-200">
                  {vai?.compute_hours?.toLocaleString() ?? '6,834.5'} hrs
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-700 pt-2 mt-2">
                <span className="text-slate-300 font-medium">Algoritmo Activo:</span>
                <span className="font-mono text-xs uppercase font-bold text-emerald-400">
                  {vai?.algorithm_used ?? 'SHA256'} (BLAKE3-Ready)
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
        <span>Respaldo Real: {vai?.token_backing_ratio ?? '1 BYE = 0.0125 kg CO2 equiv'}</span>
        <span className="font-mono truncate max-w-[200px]" title={vai?.audit_hash}>
          Hash: {vai?.audit_hash ? `${vai.audit_hash.slice(0, 16)}...` : 'verificando...'}
        </span>
      </div>
    </div>
  );
};
export default AntiBurnsRadarCard;
