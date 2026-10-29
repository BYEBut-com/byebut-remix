'use client';

import { useState, useEffect } from 'react';
import { Gem, Leaf, Coins, ArrowUpRight, ShieldCheck, Zap, RefreshCw } from 'lucide-react';

interface NftSummaryPanelProps {
  tenantId?: string;
}

interface MinerSummary {
  totalMiners: number;
  totalCo2Kg: number;
  totalDailyYieldUSD: number;
  totalAccruedYieldUSD: number;
  totalValueUSD: number;
  topRarity: string;
  pendingClaimUSD: number;
}

export default function NftSummaryPanel({ tenantId }: NftSummaryPanelProps) {
  const [stats, setStats] = useState<any>(null);
  const [miners, setMiners] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, minersRes] = await Promise.all([
          fetch('/api/v1/nft/stats').catch(() => null),
          fetch('/api/v1/nft/my-miners').catch(() => null),
        ]);

        if (statsRes?.ok) {
          const d = await statsRes.json();
          setStats(d.data || d);
        }
        if (minersRes?.ok) {
          const d = await minersRes.json();
          setMiners(d.data || d.miners || []);
        }
      } catch {
        // Use hardcoded demo values if API unavailable
        setStats({
          totalCo2Avoided: 125,
          totalEnergyKWh: 277,
          activeMiners: 3,
          totalYieldUSD: 42.5,
        });
        setMiners([]);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [tenantId]);

  const totalDailyYield = miners.reduce((s, m) => s + (m.dailyYieldUSD || 0), 0);
  const totalAccrued = miners.reduce((s, m) => s + (m.accruedYieldUSD || 0), 0);
  const totalCo2 = miners.reduce((s, m) => s + (m.co2Kg || 0), 0);
  const topRarity =
    miners.find((m) => m.rarity === 'Genesis')?.rarity ||
    miners.find((m) => m.rarity === 'Premium')?.rarity ||
    miners[0]?.rarity ||
    'N/A';

  return (
    <div className="space-y-4">
      {/* Aggregate Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
          <p className="text-xs text-slate-400 font-semibold mb-1">MINERS ACTIVOS</p>
          <p className="text-3xl font-black text-white">
            {miners.length || stats?.activeMiners || 0}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-orange-500/30">
          <p className="text-xs text-orange-300 font-semibold mb-1">CO₂ TOTAL AUDITADO</p>
          <p className="text-3xl font-black text-orange-400">
            {(totalCo2 || stats?.totalCo2Avoided || 0).toFixed(1)} kg
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-amber-500/30">
          <p className="text-xs text-amber-300 font-semibold mb-1">YIELD DIARIO</p>
          <p className="text-3xl font-black text-amber-400">
            ${(totalDailyYield || stats?.totalYieldUSD / 30 || 0).toFixed(3)}
          </p>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-blue-500/30">
          <p className="text-xs text-blue-300 font-semibold mb-1">ACUMULADO (RECLAMAR)</p>
          <p className="text-3xl font-black text-blue-400">${(totalAccrued || 0).toFixed(2)}</p>
        </div>
      </div>

      {/* Miners Mini-List */}
      {loading ? (
        <div className="flex items-center justify-center py-10">
          <RefreshCw className="w-6 h-6 animate-spin text-orange-400" />
        </div>
      ) : miners.length > 0 ? (
        <div className="space-y-2">
          {miners.slice(0, 4).map((miner) => (
            <div
              key={miner.id}
              className="flex items-center justify-between p-4 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-all"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-lg">
                  {miner.rarity === 'Genesis'
                    ? '💎'
                    : miner.rarity === 'Premium'
                      ? '🥇'
                      : miner.rarity === 'Standard'
                        ? '🥈'
                        : '🌱'}
                </div>
                <div>
                  <p className="text-sm font-bold text-white">
                    {miner.name || `Miner #${miner.tokenId}`}
                  </p>
                  <p className="text-xs text-slate-400">
                    {miner.rarity} · {miner.certificationLevel} · {(miner.co2Kg || 0).toFixed(1)} kg
                    CO₂
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-black text-orange-400">
                  +${(miner.dailyYieldUSD || 0).toFixed(4)}/día
                </p>
                <p className="text-xs text-amber-400">
                  Acumulado: ${(miner.accruedYieldUSD || 0).toFixed(2)}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-8 text-center rounded-2xl bg-slate-900/60 border border-slate-800">
          <Gem className="w-12 h-12 mx-auto mb-3 text-orange-500/60" />
          <p className="text-slate-400 text-sm mb-4">
            No tenés Carbon NFT Miners aún. Minteá uno con tus sesiones de desconexión real.
          </p>
          <a
            href="/dashboard/nft"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm rounded-xl transition-all"
          >
            <Gem className="w-4 h-4" /> Ir al Panel de Miners
          </a>
        </div>
      )}

      {/* CTA Row */}
      <div className="flex gap-3">
        <a
          href="/dashboard/nft"
          className="flex-1 py-3 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-400 hover:to-orange-500 text-white text-sm font-black rounded-2xl text-center transition-all flex items-center justify-center gap-2"
        >
          <Gem className="w-4 h-4" /> Panel Completo NFT + Marketplace
        </a>
        <a
          href="/dashboard/enterprise"
          className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-sm font-bold rounded-2xl text-center transition-all flex items-center justify-center gap-2"
        >
          <ShieldCheck className="w-4 h-4 text-orange-400" /> Reporte ESG Empresarial
        </a>
      </div>
    </div>
  );
}
