'use client';

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  ArrowLeftRight,
  CheckCircle,
  Coins,
  Loader2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

interface AccountMember {
  id: string;
  user_id?: string;
  display_name?: string;
  name?: string;
  email?: string;
  role?: string;
}

interface EcoTransaction {
  id: string;
  transaction_type: string;
  amount: number;
  balance_after: number;
  description?: string | null;
  created_at: string;
}

const TYPE_LABELS: Record<string, string> = {
  transfer_in: 'Transferencia recibida',
  transfer_out: 'Transferencia enviada',
  earn: 'Ganados',
  spend: 'Canjeados',
  purchase: 'Compra',
  offset: 'Compensación',
};

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500';
const labelCls = 'block text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5';

function memberLabel(m: AccountMember): string {
  return m.display_name || m.name || m.email || `Miembro ${m.id.slice(0, 8)}`;
}

export default function MarketplacePage() {
  const [accountId, setAccountId] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [members, setMembers] = useState<AccountMember[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<EcoTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [toMemberId, setToMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [transferMsg, setTransferMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/dashboard/accounts');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const first = Array.isArray(json?.accounts) ? json.accounts[0] : null;
      const accId: string | null = first?.id ?? first?.account?.id ?? null;
      if (!accId) {
        setError('No se encontró una cuenta familiar asociada.');
        setBalance(null);
        setTransactions([]);
        return;
      }
      setAccountId(accId);

      const detail = await authenticatedFetch(`/api/v1/dashboard/accounts/${accId}`);
      const accJson = detail.ok ? await detail.json() : null;
      const list: AccountMember[] = Array.isArray(accJson?.members) ? accJson.members : [];
      setMembers(list);

      let uid: string | null = null;
      if (supabase) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        uid = user?.id ?? null;
      }
      const mine = list.find((m) => m.user_id === uid) ?? list[0];
      const mid: string | null = mine?.id ?? null;
      setMemberId(mid);

      if (!mid) {
        setBalance(null);
        setTransactions([]);
        return;
      }

      const [balRes, txRes] = await Promise.all([
        authenticatedFetch(`/api/v1/eco-points/balance?member_id=${mid}&account_id=${accId}`),
        authenticatedFetch(
          `/api/v1/eco-points/transactions?member_id=${mid}&account_id=${accId}&limit=20`
        ),
      ]);
      setBalance(balRes.ok ? ((await balRes.json())?.balance ?? 0) : null);
      setTransactions(txRes.ok ? ((await txRes.json())?.transactions ?? []) : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los puntos');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const doTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId || !memberId || !toMemberId) return;
    const amt = parseInt(amount, 10);
    if (!Number.isFinite(amt) || amt <= 0) {
      setTransferMsg({ ok: false, text: 'Ingresá un monto válido mayor a cero.' });
      return;
    }
    setTransferring(true);
    setTransferMsg(null);
    try {
      const res = await authenticatedFetch('/api/v1/eco-points/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_id: accountId,
          from_member_id: memberId,
          to_member_id: toMemberId,
          amount: amt,
          description: description.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setTransferMsg({
          ok: false,
          text: typeof json?.message === 'string' ? json.message : `HTTP ${res.status}`,
        });
        return;
      }
      setTransferMsg({ ok: true, text: 'Transferencia realizada.' });
      setAmount('');
      setDescription('');
      void load();
    } catch {
      setTransferMsg({ ok: false, text: 'Error de red al transferir.' });
    } finally {
      setTransferring(false);
    }
  };

  const otherMembers = members.filter((m) => m.id !== memberId);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <div className="max-w-5xl mx-auto px-6 py-12">
        <div className="mb-10 flex items-start justify-between">
          <div>
            <div className="mb-3 flex items-center gap-3">
              <h1 className="text-4xl font-bold text-white">Puntos Eco</h1>
              <span className="self-center text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-400 border border-emerald-800/40">
                Sector: Eco
              </span>
            </div>
            <p className="text-slate-400 text-lg">
              Tu saldo de puntos ecológicos y transferencias entre la familia
            </p>
          </div>
          <button
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800"
          >
            <RefreshCw className="w-4 h-4" />
            Actualizar
          </button>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {error}
          </div>
        )}

        {/* Balance */}
        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold uppercase tracking-wider mb-2">
              <Coins className="w-4 h-4" />
              Saldo actual
            </div>
            <div className="text-4xl font-bold text-white">
              {loading ? '…' : balance === null ? '—' : balance.toLocaleString('es-UY')}
            </div>
            <p className="text-xs text-slate-400 mt-1">puntos ecológicos</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Movimientos recientes
            </div>
            <div className="text-4xl font-bold text-white">{transactions.length}</div>
            <p className="text-xs text-slate-400 mt-1">transacciones registradas</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Transferir */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h2 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-sky-400" />
              Transferir puntos
            </h2>
            {otherMembers.length === 0 ? (
              <p className="text-sm text-slate-400">
                No hay otros miembros en la cuenta familiar para transferir.
              </p>
            ) : (
              <form onSubmit={doTransfer} className="space-y-4">
                <div>
                  <label className={labelCls} htmlFor="to-member">
                    Destinatario
                  </label>
                  <select
                    id="to-member"
                    className={inputCls}
                    value={toMemberId}
                    onChange={(e) => setToMemberId(e.target.value)}
                    required
                  >
                    <option value="">Elegí un miembro…</option>
                    {otherMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {memberLabel(m)}
                        {m.role ? ` (${m.role})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls} htmlFor="amount">
                    Monto
                  </label>
                  <input
                    id="amount"
                    type="number"
                    min={1}
                    className={inputCls}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Ej: 50"
                    required
                  />
                </div>
                <div>
                  <label className={labelCls} htmlFor="desc">
                    Descripción (opcional)
                  </label>
                  <input
                    id="desc"
                    type="text"
                    className={inputCls}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Por qué transferís"
                  />
                </div>
                {transferMsg && (
                  <p
                    className={`text-sm flex items-center gap-1.5 ${
                      transferMsg.ok ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {transferMsg.ok && <CheckCircle className="w-4 h-4" />}
                    {transferMsg.text}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={transferring || !toMemberId || !amount}
                  className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {transferring && <Loader2 className="w-4 h-4 animate-spin" />}
                  Transferir
                </button>
              </form>
            )}
          </section>

          {/* Historial */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h2 className="text-lg font-semibold text-white mb-4">Historial</h2>
            {transactions.length === 0 ? (
              <p className="text-sm text-slate-400">
                Todavía no hay movimientos. Los puntos se ganan completando desafíos y hábitos de la
                familia.
              </p>
            ) : (
              <ul className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {transactions.map((t) => {
                  const positive = t.amount > 0;
                  return (
                    <li
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-white/5 bg-slate-900/60 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-sm text-white truncate">
                          {TYPE_LABELS[t.transaction_type] ?? t.transaction_type}
                          {t.description ? ` — ${t.description}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(t.created_at).toLocaleString('es-UY')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-sm font-semibold ${
                            positive ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {positive ? '+' : ''}
                          {t.amount.toLocaleString('es-UY')}
                        </span>
                        {positive ? (
                          <TrendingUp className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <TrendingDown className="w-4 h-4 text-red-400" />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
