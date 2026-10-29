'use client';

import React, { useState } from 'react';
import {
  Wallet,
  Coins,
  Send,
  ArrowUpRight,
  ArrowDownLeft,
  Shield,
  Lock,
  Copy,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { StatusIndicator } from '@/components/dashboard/widgets/StatusIndicator';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

interface Transaction {
  id: string;
  type: 'transfer' | 'stake' | 'reward';
  amount: number;
  recipient?: string;
  timestamp: string;
  status: 'confirmed' | 'pending';
}

export default function WalletDashboardPage() {
  const [copied, setCopied] = useState(false);
  const [balance, setBalance] = useState({
    byeTokens: 1420.5,
    stakedTokens: 850.0,
    usdValue: 1420.5, // 1:1 inicial según migración de pricing
    rewardsEarned: 45.2,
  });

  const walletAddress = '0x71C...4982aF_ByeBut_L1_Native';

  const transactions: Transaction[] = [
    {
      id: 'tx_01',
      type: 'reward',
      amount: 15.5,
      timestamp: 'Hace 2 horas',
      status: 'confirmed',
    },
    {
      id: 'tx_02',
      type: 'stake',
      amount: 250.0,
      timestamp: 'Ayer',
      status: 'confirmed',
    },
    {
      id: 'tx_03',
      type: 'transfer',
      amount: 50.0,
      recipient: '0x94B...21C0',
      timestamp: 'Hace 3 días',
      status: 'confirmed',
    },
  ];

  const handleCopy = () => {
    navigator.clipboard.writeText(walletAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Sovereign Wallet</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              ByeBut Chain L1 • $BYE
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Gestión soberana de tokens $BYE, staking de impacto y recompensas por inactividad
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusIndicator name="L1 Token Engine" port={8080} status="online" />
        </div>
      </div>

      {/* ── Address Banner ────────────────────────────────────── */}
      <div
        className={`p-4 rounded-2xl ${DASHBOARD_TOKENS.surfaces.card} flex flex-col sm:flex-row items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[11px] text-slate-400 block font-medium">
              Dirección de Billetera Soberana
            </span>
            <span className="text-xs font-mono text-slate-200">{walletAddress}</span>
          </div>
        </div>

        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors"
        >
          {copied ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Copiada
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copiar Dirección
            </>
          )}
        </button>
      </div>

      {/* ── Metrics Grid ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Balance Disponible"
          value={balance.byeTokens.toLocaleString()}
          unit="$BYE"
          icon={Coins}
          status="healthy"
          change={{ value: 12.4, period: 'mes anterior' }}
          subtitle={`≈ $${balance.usdValue.toLocaleString()} USD`}
          sidecarSource="core"
        />

        <MetricCard
          title="Tokens en Staking"
          value={balance.stakedTokens.toLocaleString()}
          unit="$BYE"
          icon={Lock}
          status="healthy"
          subtitle="Proof-of-Impact Consensus"
          sidecarSource="core"
        />

        <MetricCard
          title="Recompensas Acumuladas"
          value={`+${balance.rewardsEarned}`}
          unit="$BYE"
          icon={Sparkles}
          status="healthy"
          subtitle="Generadas por inactividad"
          sidecarSource="core"
        />

        <MetricCard
          title="Seguridad de Envelope"
          value="Quantum-Ready"
          icon={Shield}
          status="healthy"
          subtitle="AES-256-GCM + Merkle Proof"
          sidecarSource="core"
        />
      </div>

      {/* ── Transfer & Recent Activity Grid ───────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quick Send */}
        <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-4`}>
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <Send className="w-4 h-4 text-cyan-400" />
            Transferencia Rápida
          </div>

          <div>
            <label className="text-xs text-slate-300 block mb-1.5 font-medium">
              Dirección Destino
            </label>
            <input
              type="text"
              placeholder="0x..."
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none font-mono"
            />
          </div>

          <div>
            <label className="text-xs text-slate-300 block mb-1.5 font-medium">Monto ($BYE)</label>
            <input
              type="number"
              placeholder="0.00"
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none"
            />
          </div>

          <button className="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-lg shadow-cyan-900/20">
            <Send className="w-3.5 h-3.5" />
            Transferir Tokens
          </button>
        </div>

        {/* Transaction History */}
        <div className={`lg:col-span-2 p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card}`}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-white">Actividad Reciente</h2>
            <span className="text-xs text-slate-400">Verificadas en cadena L1</span>
          </div>

          <div className="space-y-3">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2 rounded-lg ${
                      tx.type === 'reward'
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : tx.type === 'stake'
                          ? 'bg-cyan-500/10 text-cyan-400'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {tx.type === 'reward' ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : tx.type === 'stake' ? (
                      <Lock className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-white capitalize block">
                      {tx.type === 'reward'
                        ? 'Recompensa por Inactividad'
                        : tx.type === 'stake'
                          ? 'Staking de Impacto'
                          : 'Transferencia'}
                    </span>
                    <span className="text-[10px] text-slate-500 block">{tx.timestamp}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span
                    className={`text-xs font-bold block ${
                      tx.type === 'reward' ? 'text-emerald-400' : 'text-white'
                    }`}
                  >
                    {tx.type === 'reward' ? `+${tx.amount}` : `-${tx.amount}`} $BYE
                  </span>
                  <span className="text-[10px] text-emerald-400 font-mono">Confirmado</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
