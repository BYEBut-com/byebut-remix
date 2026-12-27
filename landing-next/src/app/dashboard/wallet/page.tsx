'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Wallet,
  Coins,
  Send,
  Lock,
  Copy,
  CheckCircle2,
  Sparkles,
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Loader2,
} from 'lucide-react';
import { MetricCard } from '@/components/dashboard/widgets/MetricCard';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';
import { authenticatedFetch } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { Spinner } from '@/components/ui/Spinner';
import { ComplianceDisclaimer } from '@/components/legal/ComplianceDisclaimer';
interface WalletData {
  address: string;
  balance: number;
  staked: number;
  available: number;
}

interface TokenBalance {
  balance_bye: number;
  staked_bye: number;
  available_bye: number;
  last_transaction_at: string | null;
}

interface TokenTransaction {
  id: string;
  amount_bye: number;
  reason: string;
  reference_id: string | null;
  tx_hash: string | null;
  created_at: string;
}

interface WalletTransfer {
  id: string;
  direction: 'sent' | 'received';
  counterparty_address: string;
  amount_bye: number;
  tx_id: string | null;
  status: string;
  created_at: string;
}

type ActivityItem =
  | { kind: 'reward'; id: string; label: string; amount: number; created_at: string }
  | {
      kind: 'transfer';
      id: string;
      direction: 'sent' | 'received';
      counterparty: string;
      amount: number;
      created_at: string;
    };

interface TopupPack {
  id: string;
  label: string;
  amount_usd: number;
  bonus_pct: number;
  amount_bye: number;
}

const REASON_LABELS: Record<string, string> = {
  data_opt_in: 'Recompensa por datos',
  wellness_achievement: 'Logro de bienestar',
  staking_reward: 'Recompensa de staking',
  referral: 'Referido',
  b2b_distribution: 'Distribución B2B',
  purchase: 'Compra de $BYE',
};

const ADDR_RE = /^[0-9a-f]{64}$/;

export default function WalletDashboardPage() {
  const { toast } = useToast();
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [tokenBalance, setTokenBalance] = useState<TokenBalance | null>(null);
  const [transactions, setTransactions] = useState<TokenTransaction[]>([]);
  const [transfers, setTransfers] = useState<WalletTransfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [toAddress, setToAddress] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [stakeAmount, setStakeAmount] = useState('');
  const [sending, setSending] = useState(false);
  const [staking, setStaking] = useState(false);
  const [packs, setPacks] = useState<TopupPack[]>([]);
  const [byePerUsd, setByePerUsd] = useState<number | null>(null);
  const [topupLoading, setTopupLoading] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let res = await authenticatedFetch('/api/v1/layer2/wallet', { method: 'GET' });
      if (res.status === 404) {
        // Provisionar billetera la primera vez
        await authenticatedFetch('/api/v1/layer2/wallet/create', { method: 'POST' });
        res = await authenticatedFetch('/api/v1/layer2/wallet', { method: 'GET' });
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as WalletData;
      setWallet(data);

      // Balance contable + historial de movimientos — best effort
      try {
        const tb = await authenticatedFetch('/api/v1/tokens/balance', { method: 'GET' });
        if (tb.ok) setTokenBalance((await tb.json()) as TokenBalance);
      } catch {
        // la billetera L2 ya tiene balance/staked/available
      }
      try {
        const tx = await authenticatedFetch('/api/v1/tokens/transactions?limit=20', {
          method: 'GET',
        });
        if (tx.ok) {
          const data = (await tx.json()) as { transactions?: TokenTransaction[] };
          setTransactions(data.transactions ?? []);
        }
      } catch {
        // historial no disponible — se muestra estado vacío
      }
      try {
        const tf = await authenticatedFetch('/api/v1/layer2/transfers?limit=20', {
          method: 'GET',
        });
        if (tf.ok) {
          const data = (await tf.json()) as { transfers?: WalletTransfer[] };
          setTransfers(data.transfers ?? []);
        }
      } catch {
        // transferencias no disponibles — se muestran solo recompensas
      }
    } catch (err) {
      console.error('Error loading wallet:', err);
      setError('No se pudo cargar la billetera. Intentá de nuevo en unos minutos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  // Packs de carga + feedback del redirect post-pago de Mercado Pago
  useEffect(() => {
    authenticatedFetch('/api/v1/tokens/topup/packs', { method: 'GET' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.packs) setPacks(data.packs as TopupPack[]);
        if (typeof data?.bye_per_usd === 'number') setByePerUsd(data.bye_per_usd);
      })
      .catch(() => {});

    const params = new URLSearchParams(window.location.search);
    const topup = params.get('topup');
    if (topup === 'success') {
      toast({
        title: 'Pago recibido',
        description: 'Tus $BYE se acreditan en unos segundos. Recargá la página si no aparecen.',
      });
    } else if (topup === 'failure') {
      toast({
        title: 'Pago no completado',
        description: 'El pago no se procesó. Podés intentar de nuevo.',
        variant: 'destructive',
      });
    } else if (topup === 'pending') {
      toast({
        title: 'Pago pendiente',
        description: 'Mercado Pago está procesando tu pago. Los $BYE se acreditan al confirmarse.',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopy = () => {
    if (!wallet?.address) return;
    navigator.clipboard.writeText(wallet.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleTransfer = async () => {
    const to = toAddress.trim().toLowerCase();
    const amount = Number(transferAmount);
    if (!ADDR_RE.test(to)) {
      toast({
        title: 'Dirección inválida',
        description: 'La dirección debe tener 64 caracteres hexadecimales.',
        variant: 'destructive',
      });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({
        title: 'Monto inválido',
        description: 'Ingresá un monto mayor a 0.',
        variant: 'destructive',
      });
      return;
    }
    setSending(true);
    try {
      const res = await authenticatedFetch('/api/v1/layer2/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to_address: to, amount }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || `HTTP ${res.status}`);
      }
      toast({
        title: 'Transferencia enviada',
        description: `TX ${String(data.tx_id ?? '').slice(0, 8)}…`,
      });
      setToAddress('');
      setTransferAmount('');
      await loadWallet();
    } catch (err) {
      toast({
        title: 'Error al transferir',
        description: err instanceof Error ? err.message : 'Intentá de nuevo.',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const handleStake = async () => {
    const amount = Number(stakeAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast({
        title: 'Monto inválido',
        description: 'Ingresá un monto mayor a 0.',
        variant: 'destructive',
      });
      return;
    }
    setStaking(true);
    try {
      const res = await authenticatedFetch('/api/v1/layer2/stake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || data?.error || `HTTP ${res.status}`);
      }
      toast({ title: 'Tokens en staking', description: `${amount} $BYE bloqueados.` });
      setStakeAmount('');
      await loadWallet();
    } catch (err) {
      toast({
        title: 'Error al hacer staking',
        description: err instanceof Error ? err.message : 'Intentá de nuevo.',
        variant: 'destructive',
      });
    } finally {
      setStaking(false);
    }
  };

  const handleTopup = async (packId: string) => {
    setTopupLoading(packId);
    try {
      const res = await authenticatedFetch('/api/v1/tokens/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pack_id: packId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data?.error === 'DAILY_CAP_EXCEEDED'
            ? 'Llegaste al límite diario de carga. Probá mañana.'
            : data?.message || data?.error || `HTTP ${res.status}`;
        throw new Error(msg);
      }
      if (data?.checkout_url) {
        window.location.href = data.checkout_url as string;
        return;
      }
      throw new Error('No se recibió URL de checkout');
    } catch (err) {
      toast({
        title: 'No se pudo iniciar la carga',
        description: err instanceof Error ? err.message : 'Intentá de nuevo.',
        variant: 'destructive',
      });
      setTopupLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-400 text-sm">
        <Spinner size="lg" />
        <span>Cargando…</span>
      </div>
    );
  }

  if (error || !wallet) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4 rounded-3xl border border-white/[0.08] bg-[#151B2E] p-8">
          <p className="text-slate-300 font-semibold">No pudimos cargar tu billetera</p>
          <p className="text-sm text-slate-400">{error}</p>
          <button
            onClick={() => void loadWallet()}
            className="px-5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-semibold transition-colors"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const displayBalance = tokenBalance?.balance_bye ?? wallet.balance;
  const displayStaked = tokenBalance?.staked_bye ?? wallet.staked;
  const displayAvailable = tokenBalance?.available_bye ?? wallet.available;
  const lastTxAt = tokenBalance?.last_transaction_at ?? null;

  // Actividad unificada: recompensas/staking + transferencias P2P, ordenadas desc
  const activityItems: ActivityItem[] = [
    ...transactions.map<ActivityItem>((tx) => ({
      kind: 'reward',
      id: `tx-${tx.id}`,
      label: REASON_LABELS[tx.reason] ?? tx.reason,
      amount: tx.amount_bye,
      created_at: tx.created_at,
    })),
    ...transfers.map<ActivityItem>((tf) => ({
      kind: 'transfer',
      id: `tf-${tf.id}`,
      direction: tf.direction,
      counterparty: `${tf.counterparty_address.slice(0, 8)}…${tf.counterparty_address.slice(-6)}`,
      amount: tf.amount_bye,
      created_at: tf.created_at,
    })),
  ]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 20);

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Billetera $BYE</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              ByeBut Chain
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Tus tokens $BYE: transferí, hacé staking y seguí tu actividad
          </p>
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
              Dirección de tu billetera
            </span>
            <span className="text-xs font-mono text-slate-200 break-all">{wallet.address}</span>
          </div>
        </div>

        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors flex-shrink-0"
        >
          {copied ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Copiada
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              Copiar dirección
            </>
          )}
        </button>
      </div>

      {/* ── Metrics Grid ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <MetricCard
          title="Balance total"
          value={displayBalance.toLocaleString()}
          unit="$BYE"
          icon={Coins}
          status="healthy"
          subtitle="Tokens en tu cuenta"
        />
        <MetricCard
          title="Disponible"
          value={displayAvailable.toLocaleString()}
          unit="$BYE"
          icon={ArrowUpRight}
          status="healthy"
          subtitle="Listo para transferir"
        />
        <MetricCard
          title="En staking"
          value={displayStaked.toLocaleString()}
          unit="$BYE"
          icon={Lock}
          status="healthy"
          subtitle="Bloqueados generando rendimiento"
        />
        <MetricCard
          title="Última actividad"
          value={lastTxAt ? new Date(lastTxAt).toLocaleDateString() : '—'}
          icon={Sparkles}
          status="neutral"
          subtitle={lastTxAt ? new Date(lastTxAt).toLocaleTimeString() : 'Sin movimientos todavía'}
        />
      </div>

      {/* ── Cargar $BYE ───────────────────────────────────────── */}
      {packs.length > 0 && (
        <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-4`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-white font-bold text-sm">
              <CreditCard className="w-4 h-4 text-cyan-400" />
              Cargar $BYE
            </div>
            {byePerUsd != null && (
              <span className="text-[11px] text-slate-400">
                1 USD = {byePerUsd.toLocaleString()} $BYE
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Pagás una vez con Mercado Pago y tus $BYE quedan disponibles para pagar tu plan sin
            comisiones recurrentes.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {packs.map((pack) => (
              <div
                key={pack.id}
                className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800/80 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">${pack.amount_usd} USD</span>
                  {pack.bonus_pct > 0 && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                      +{pack.bonus_pct}%
                    </span>
                  )}
                </div>
                <span className="text-xs text-cyan-300 font-mono">
                  {pack.amount_bye.toLocaleString()} $BYE
                </span>
                <button
                  onClick={() => void handleTopup(pack.id)}
                  disabled={topupLoading !== null}
                  className="mt-1 w-full py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-2"
                >
                  {topupLoading === pack.id ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Redirigiendo…
                    </>
                  ) : (
                    'Cargar'
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Actions ───────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Transfer */}
        <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-4`}>
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <Send className="w-4 h-4 text-cyan-400" />
            Transferir $BYE
          </div>

          <div>
            <label
              className="text-xs text-slate-300 block mb-1.5 font-medium"
              htmlFor="fld-direccion-destino-64-caractere"
            >
              Dirección destino
              <span className="ml-1.5 text-[10px] font-normal text-slate-500">
                64 caracteres hex
              </span>
            </label>
            <input
              id="fld-direccion-destino-64-caractere"
              type="text"
              value={toAddress}
              onChange={(e) => setToAddress(e.target.value)}
              placeholder="0x…"
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none font-mono"
            />
          </div>

          <div>
            <label
              className="text-xs text-slate-300 block mb-1.5 font-medium"
              htmlFor="fld-monto-bye"
            >
              Monto ($BYE)
            </label>
            <input
              id="fld-monto-bye"
              type="number"
              min="0"
              step="any"
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              placeholder="0.00"
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none"
            />
          </div>

          <button
            onClick={handleTransfer}
            disabled={sending || !toAddress || !transferAmount}
            className="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-lg shadow-cyan-900/20"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? 'Enviando…' : 'Transferir tokens'}
          </button>
        </div>

        {/* Stake */}
        <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card} space-y-4`}>
          <div className="flex items-center gap-2 text-white font-bold text-sm">
            <Lock className="w-4 h-4 text-cyan-400" />
            Hacer staking
          </div>
          <p className="text-xs text-slate-400">
            Bloqueá tokens $BYE para generar rendimiento. Disponible:{' '}
            <span className="font-mono text-slate-200">{displayAvailable.toLocaleString()}</span>{' '}
            $BYE
          </p>

          <div>
            <label
              className="text-xs text-slate-300 block mb-1.5 font-medium"
              htmlFor="fld-monto-bye-2"
            >
              Monto ($BYE)
            </label>
            <input
              id="fld-monto-bye-2"
              type="number"
              min="0"
              step="any"
              value={stakeAmount}
              onChange={(e) => setStakeAmount(e.target.value)}
              placeholder="0.00"
              className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none"
            />
          </div>

          <button
            onClick={handleStake}
            disabled={staking || !stakeAmount}
            className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/20"
          >
            <Lock className="w-3.5 h-3.5" />
            {staking ? 'Bloqueando…' : 'Bloquear en staking'}
          </button>
        </div>
      </div>

      {/* ── Activity ──────────────────────────────────────────── */}
      <div className={`p-6 rounded-3xl ${DASHBOARD_TOKENS.surfaces.card}`}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-white">Actividad</h2>
          <span className="text-xs text-slate-400">Movimientos $BYE</span>
        </div>

        {activityItems.length > 0 ? (
          <div className="space-y-2">
            {activityItems.map((item) => {
              const isOutgoing = item.kind === 'transfer' && item.direction === 'sent';
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-lg flex-shrink-0 ${
                        isOutgoing
                          ? 'bg-rose-500/10 text-rose-400'
                          : 'bg-emerald-500/10 text-emerald-400'
                      }`}
                    >
                      {isOutgoing ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <ArrowDownLeft className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-white block truncate">
                        {item.kind === 'reward'
                          ? item.label
                          : `${isOutgoing ? 'Enviada a' : 'Recibida de'} ${item.counterparty}`}
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-mono font-bold flex-shrink-0 ${
                      isOutgoing ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {isOutgoing ? '-' : '+'}
                    {item.amount.toLocaleString()} $BYE
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-8 text-slate-500 text-sm">
            Todavía no tenés movimientos. Cuando ganes recompensas o hagas staking van a aparecer
            acá.
          </div>
        )}
      </div>
      <ComplianceDisclaimer
        vertical="Wallet $BYE"
        note="Las transferencias P2P y el staking son funciones en desarrollo; revisá los términos y la política de refunds antes de mover fondos."
      />
    </div>
  );
}
