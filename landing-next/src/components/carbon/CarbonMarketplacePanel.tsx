'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Coins,
  ExternalLink,
  Plus,
  RefreshCw,
  ShieldCheck,
  Store,
  Tag,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';
import { supabase } from '@/lib/supabase';

// ─── Tipos ───────────────────────────────────────────────────────────────────

interface CarbonOrder {
  id: string;
  listing_id: string | null;
  credits_purchased: number;
  total_usd: number;
  status: string;
  created_at: string;
}

interface MarketplaceBalance {
  buyer_id: string;
  balance_credits: number;
  orders: CarbonOrder[];
}

interface CarbonListing {
  id: string;
  seller_id: string;
  credits_amount: number;
  price_usd_per_credit: number;
  co2_offset_tonnes: number;
  status: string;
  verification_status?: string;
  created_at: string;
}

interface RegistryCredit {
  id: string;
  registry: string;
  projectId: string;
  projectName: string;
  vintage: number;
  creditType: string;
  quantity: number;
  pricePerTon: number;
  currency: string;
  status: string;
  certificationUrl?: string;
  metadata?: { data_source?: string } & Record<string, unknown>;
}

interface OffsetResult {
  success: boolean;
  transaction_id?: string;
  eco_points_spent?: number;
  certificate_url?: string;
  carbon_credit_id?: string | null;
  chain?: string | null;
}

// ─── Constantes ──────────────────────────────────────────────────────────────

const REGISTRY_LABELS: Record<string, string> = {
  verra: 'Verra VCS',
  gold_standard: 'Gold Standard',
  climatetrade: 'ClimateTrade',
  puro_earth: 'Puro.earth',
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente',
  pending_payment: 'Pago pendiente',
  completed: 'Completada',
  failed: 'Fallida',
  cancelled: 'Cancelada',
  partial: 'Parcial',
};

const RARITY_LABELS: Record<string, string> = {
  legendary: 'Legendario',
  epic: 'Épico',
  rare: 'Raro',
  common: 'Común',
};

const inputCls =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500';
const labelCls = 'block text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-1.5';
const btnPrimary =
  'inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50';
const btnGhost =
  'inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

async function apiError(res: Response): Promise<string> {
  const payload: unknown = await res.json().catch(() => null);
  if (isRecord(payload)) {
    if (typeof payload.message === 'string') return payload.message;
    if (typeof payload.error === 'string') return payload.error;
  }
  return `HTTP ${res.status}`;
}

const fmtUsd = (n: number) => `USD ${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

/** Costo en eco-points de un offset (espejo de calculateEcoPointsCost: 100 pts/kg). */
const offsetCost = (co2Kg: number) => Math.ceil(co2Kg * 100);

function rarityFor(co2Kg: number): string {
  if (co2Kg >= 100) return 'legendary';
  if (co2Kg >= 50) return 'epic';
  if (co2Kg >= 10) return 'rare';
  return 'common';
}

// ─── Panel ───────────────────────────────────────────────────────────────────

export default function CarbonMarketplacePanel({ orgId }: { orgId: string }) {
  const [balance, setBalance] = useState<MarketplaceBalance | null>(null);
  const [listings, setListings] = useState<CarbonListing[] | null>(null);
  const [registryCredits, setRegistryCredits] = useState<RegistryCredit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Venta P2P
  const [sellOpen, setSellOpen] = useState(false);
  const [sellCredits, setSellCredits] = useState('');
  const [sellPrice, setSellPrice] = useState('');
  const [sellCo2, setSellCo2] = useState('');
  const [selling, setSelling] = useState(false);
  const [buyingId, setBuyingId] = useState<string | null>(null);

  // Registro externo (Verra/GS/ClimateTrade/Puro)
  const [registryOpen, setRegistryOpen] = useState(false);
  const [selectedCredits, setSelectedCredits] = useState<Set<string>>(new Set());
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseResult, setPurchaseResult] = useState<{
    status: string;
    totalTons: number;
    totalPrice: number;
  } | null>(null);

  // Offset con eco-points
  const [accountId, setAccountId] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [ecoBalance, setEcoBalance] = useState<number | null>(null);
  const [offsetKg, setOffsetKg] = useState('1');
  const [offsetting, setOffsetting] = useState(false);
  const [offsetResult, setOffsetResult] = useState<OffsetResult | null>(null);
  const [offsetError, setOffsetError] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  // ── Cargas ──

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const results = await Promise.allSettled([
      authenticatedFetch('/api/v1/carbon-marketplace/balance'),
      authenticatedFetch('/api/v1/carbon-marketplace/listings'),
    ]);
    const [balRes, listRes] = results;
    if (balRes.status === 'fulfilled' && balRes.value.ok) {
      setBalance((await balRes.value.json()) as MarketplaceBalance);
    } else {
      setBalance(null);
    }
    if (listRes.status === 'fulfilled' && listRes.value.ok) {
      const json: unknown = await listRes.value.json();
      const raw = Array.isArray(json)
        ? json
        : isRecord(json) && Array.isArray(json.listings)
          ? json.listings
          : [];
      setListings(raw as CarbonListing[]);
    } else {
      setListings([]);
    }
    if (results.every((r) => r.status === 'rejected')) {
      setError('No se pudo cargar el marketplace.');
    }
    setLoading(false);
  }, []);

  const loadRegistryCredits = useCallback(async () => {
    setError(null);
    try {
      const res = await authenticatedFetch(
        `/api/v1/carbon-credits/credits/search?organizationId=${encodeURIComponent(orgId)}`
      );
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      setRegistryCredits(Array.isArray(json?.credits) ? json.credits : []);
      setSelectedCredits(new Set());
      setPurchaseResult(null);
    } catch (e) {
      setRegistryCredits([]);
      setError(e instanceof Error ? e.message : 'No se pudo buscar en los registros');
    }
  }, [orgId]);

  // Resolución de cuenta familiar + member para el offset con eco-points.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch('/api/v1/dashboard/accounts');
        if (!res.ok) return;
        const json = await res.json();
        const first = Array.isArray(json?.accounts) ? json.accounts[0] : null;
        const accId: string | null = first?.id ?? first?.account?.id ?? null;
        if (!accId || cancelled) return;
        setAccountId(accId);

        // member_id = account_members.id del usuario actual en esa cuenta.
        const detail = await authenticatedFetch(`/api/v1/dashboard/accounts/${accId}`);
        if (!detail.ok) return;
        const accJson = await detail.json();
        const members = Array.isArray(accJson?.members) ? accJson.members : [];

        let uid: string | null = null;
        if (supabase) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          uid = user?.id ?? null;
        }
        const mine = members.find((m: { user_id?: string }) => m.user_id === uid) ?? members[0];
        const mid: string | null = mine?.id ?? null;
        if (cancelled) return;
        setMemberId(mid);

        if (mid) {
          const bal = await authenticatedFetch(
            `/api/v1/eco-points/balance?member_id=${mid}&account_id=${accId}`
          );
          if (bal.ok) {
            const bj = await bal.json();
            if (!cancelled) setEcoBalance(typeof bj?.balance === 'number' ? bj.balance : 0);
          }
        }
      } catch {
        // eco-points es complementario: si falla, la sección muestra nota honesta
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // ── Acciones ──

  const buyListing = async (listing: CarbonListing) => {
    if (!window.confirm(`¿Comprar ${listing.credits_amount} créditos por ${fmtUsd(listing.credits_amount * listing.price_usd_per_credit)}?`)) return;
    setBuyingId(listing.id);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/carbon-marketplace/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listing_id: listing.id }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      const checkoutUrl = typeof json?.checkout_url === 'string' ? json.checkout_url : null;
      if (checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }
      flash('Orden creada — revisá el estado en Mercado Pago');
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar la compra');
    } finally {
      setBuyingId(null);
    }
  };

  const submitSell = async (e: FormEvent) => {
    e.preventDefault();
    const credits = Number(sellCredits);
    const price = Number(sellPrice);
    const co2 = Number(sellCo2);
    if (!Number.isFinite(credits) || credits <= 0 || !Number.isFinite(price) || price <= 0 || !Number.isFinite(co2) || co2 <= 0) {
      setError('Completá cantidad de créditos, precio unitario y toneladas de CO₂ (todos > 0).');
      return;
    }
    setSelling(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/carbon-marketplace/list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credits_amount: credits,
          price_usd_per_credit: price,
          co2_offset_tonnes: co2,
        }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      setSellOpen(false);
      setSellCredits('');
      setSellPrice('');
      setSellCo2('');
      flash('Listado creado en el marketplace');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el listado');
    } finally {
      setSelling(false);
    }
  };

  const toggleCredit = (id: string) => {
    setSelectedCredits((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const purchaseSelected = async () => {
    if (!registryCredits) return;
    const chosen = registryCredits.filter((c) => selectedCredits.has(c.id));
    if (chosen.length === 0) return;
    setPurchasing(true);
    setError(null);
    try {
      const res = await authenticatedFetch('/api/v1/carbon-credits/credits/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId: orgId, credits: chosen }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      const p = json?.purchase;
      setPurchaseResult({
        status: p?.status ?? 'pending',
        totalTons: Number(p?.totalTons ?? 0),
        totalPrice: Number(p?.totalPrice ?? 0),
      });
      setSelectedCredits(new Set());
      flash('Compra registrada');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar la compra');
    } finally {
      setPurchasing(false);
    }
  };

  const buyOffset = async (e: FormEvent) => {
    e.preventDefault();
    const kg = Number(offsetKg);
    if (!Number.isFinite(kg) || kg <= 0) {
      setOffsetError('Ingresá una cantidad de kg CO₂ válida.');
      return;
    }
    if (!accountId || !memberId) {
      setOffsetError('No se pudo resolver tu cuenta familiar para cobrar eco-puntos.');
      return;
    }
    const cost = offsetCost(kg);
    if (ecoBalance !== null && ecoBalance < cost) {
      setOffsetError(`Eco-puntos insuficientes: necesitás ${cost} y tenés ${ecoBalance}.`);
      return;
    }
    setOffsetting(true);
    setOffsetError(null);
    setOffsetResult(null);
    try {
      const res = await authenticatedFetch('/api/v1/carbon/offset/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_id: accountId,
          member_id: memberId,
          co2_kg: kg,
          payment_method: 'eco_points',
        }),
      });
      if (!res.ok) {
        const payload: unknown = await res.json().catch(() => null);
        const details = isRecord(payload) && isRecord(payload.details) ? payload.details : null;
        const msg =
          details && typeof details.available === 'number'
            ? `Eco-puntos insuficientes: tenés ${details.available}, necesitás ${details.required}.`
            : await apiError(res);
        throw new Error(msg);
      }
      const json = (await res.json()) as OffsetResult;
      setOffsetResult(json);
      flash('Offset comprado — certificado emitido');
      // Refrescar balance de eco-points
      const bal = await authenticatedFetch(
        `/api/v1/eco-points/balance?member_id=${memberId}&account_id=${accountId}`
      );
      if (bal.ok) {
        const bj = await bal.json();
        setEcoBalance(typeof bj?.balance === 'number' ? bj.balance : null);
      }
    } catch (err) {
      setOffsetError(err instanceof Error ? err.message : 'No se pudo completar la compra');
    } finally {
      setOffsetting(false);
    }
  };

  const offsetKgNum = Number(offsetKg);
  const offsetKgValid = Number.isFinite(offsetKgNum) && offsetKgNum > 0;
  const offsetCostPts = offsetKgValid ? offsetCost(offsetKgNum) : 0;
  const selectedTotal = (registryCredits ?? [])
    .filter((c) => selectedCredits.has(c.id))
    .reduce((s, c) => s + c.quantity * c.pricePerTon, 0);
  const selectedTons = (registryCredits ?? [])
    .filter((c) => selectedCredits.has(c.id))
    .reduce((s, c) => s + c.quantity, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <Store className="h-5 w-5 text-emerald-400" />
            Mercado y monetización de carbono
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Comprá y vendé créditos, compensá con eco-puntos y accedé a registros externos.
          </p>
        </div>
        <button type="button" onClick={() => void loadAll()} className={btnGhost} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* ── Balance + órdenes ── */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Coins className="h-4 w-4 text-emerald-400" />
          Tus créditos
        </h3>
        {balance === null ? (
          <p className="mt-2 text-xs text-slate-500">Sin órdenes todavía.</p>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-2xl font-bold text-white">
              {balance.balance_credits}{' '}
              <span className="text-sm font-normal text-slate-400">créditos comprados</span>
            </p>
            {balance.orders.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3">Orden</th>
                      <th className="py-2 pr-3">Créditos</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Estado</th>
                      <th className="py-2">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {balance.orders.slice(0, 10).map((o) => (
                      <tr key={o.id} className="border-b border-slate-800/60 text-slate-300">
                        <td className="py-2 pr-3 font-mono text-[10px]">{o.id.slice(0, 8)}…</td>
                        <td className="py-2 pr-3">{o.credits_purchased}</td>
                        <td className="py-2 pr-3">{fmtUsd(o.total_usd)}</td>
                        <td className="py-2 pr-3">
                          {ORDER_STATUS_LABELS[o.status] ?? o.status}
                        </td>
                        <td className="py-2 text-slate-500">
                          {new Date(o.created_at).toLocaleDateString('es-AR')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── Marketplace P2P ── */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Tag className="h-4 w-4 text-emerald-400" />
            Listados entre usuarios
          </h3>
          <button
            type="button"
            onClick={() => setSellOpen((v) => !v)}
            className={btnGhost}
          >
            <Plus className="h-4 w-4" />
            Vender créditos
          </button>
        </div>

        {sellOpen && (
          <form
            onSubmit={submitSell}
            className="mb-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-3"
          >
            <div>
              <label className={labelCls}>Créditos a vender *</label>
              <input className={inputCls} value={sellCredits} onChange={(e) => setSellCredits(e.target.value)} inputMode="decimal" placeholder="100" required />
            </div>
            <div>
              <label className={labelCls}>Precio USD/crédito *</label>
              <input className={inputCls} value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} inputMode="decimal" placeholder="12.50" required />
            </div>
            <div>
              <label className={labelCls}>CO₂e compensado (toneladas) *</label>
              <input className={inputCls} value={sellCo2} onChange={(e) => setSellCo2(e.target.value)} inputMode="decimal" placeholder="0.1" required />
            </div>
            <div className="flex gap-2 sm:col-span-3">
              <button type="submit" disabled={selling} className={btnPrimary}>
                {selling ? 'Publicando…' : 'Publicar listado'}
              </button>
              <button type="button" onClick={() => setSellOpen(false)} className={btnGhost}>
                Cancelar
              </button>
            </div>
            <p className="text-[11px] leading-snug text-slate-500 sm:col-span-3">
              El listado queda visible para todos los usuarios. La compra se liquida por Mercado
              Pago y la entrega se ancla en ByeBut Chain L1.
            </p>
          </form>
        )}

        {listings === null ? (
          <div className="h-20 animate-pulse rounded-xl bg-slate-800/60" />
        ) : listings.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">
            No hay listados activos en este momento.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Vendedor</th>
                  <th className="py-2 pr-3">Créditos</th>
                  <th className="py-2 pr-3">Precio</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">CO₂e</th>
                  <th className="py-2 pr-3">Verificación</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {listings.map((l) => (
                  <tr key={l.id} className="border-b border-slate-800/60 text-slate-300">
                    <td className="py-2 pr-3 font-mono text-[10px]">{l.seller_id.slice(0, 8)}…</td>
                    <td className="py-2 pr-3 font-medium text-white">{l.credits_amount}</td>
                    <td className="py-2 pr-3">{fmtUsd(l.price_usd_per_credit)}</td>
                    <td className="py-2 pr-3">
                      {fmtUsd(l.credits_amount * l.price_usd_per_credit)}
                    </td>
                    <td className="py-2 pr-3">{l.co2_offset_tonnes} t</td>
                    <td className="py-2 pr-3">
                      {l.verification_status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <ShieldCheck className="h-3 w-3" /> Verificado
                        </span>
                      ) : (
                        <span className="text-amber-400/80">Sin verificar</span>
                      )}
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void buyListing(l)}
                        disabled={buyingId === l.id}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        {buyingId === l.id ? 'Procesando…' : 'Comprar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Registro externo (Verra / GS / ClimateTrade / Puro) ── */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Registros de carbono</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Verra VCS, Gold Standard, ClimateTrade y Puro.earth. Las credenciales de tu
              organización (pestaña API) habilitan datos live; sin ellas se muestra catálogo de
              referencia.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const opening = !registryOpen;
                setRegistryOpen(opening);
                if (opening && registryCredits === null) void loadRegistryCredits();
              }}
              className={btnGhost}
            >
              {registryOpen ? 'Ocultar' : 'Buscar créditos'}
            </button>
            {registryCredits && registryCredits.length > 0 && selectedCredits.size > 0 && (
              <button
                type="button"
                onClick={() => void purchaseSelected()}
                disabled={purchasing}
                className={btnPrimary}
              >
                {purchasing
                  ? 'Registrando…'
                  : `Registrar ${selectedCredits.size} crédito(s) · ${fmtUsd(selectedTotal)}`}
              </button>
            )}
          </div>
        </div>

        {purchaseResult && (
          <div className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            Compra registrada: {purchaseResult.totalTons.toLocaleString('es-AR')} t CO₂e por{' '}
            {fmtUsd(purchaseResult.totalPrice)} — estado:{' '}
            <strong>{ORDER_STATUS_LABELS[purchaseResult.status] ?? purchaseResult.status}</strong>.
            {purchaseResult.status !== 'completed' && (
              <span className="mt-1 block text-emerald-300/70">
                El retiro contra el registry queda pendiente hasta configurar credenciales del
                proveedor (pestaña API).
              </span>
            )}
          </div>
        )}

        {registryOpen && (
          <div className="space-y-2">
            {registryCredits === null ? (
              <div className="h-20 animate-pulse rounded-xl bg-slate-800/60" />
            ) : registryCredits.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">
                No se encontraron créditos disponibles con esos filtros.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3" />
                      <th className="py-2 pr-3">Proyecto</th>
                      <th className="py-2 pr-3">Registro</th>
                      <th className="py-2 pr-3">Vintage</th>
                      <th className="py-2 pr-3">Cantidad (t)</th>
                      <th className="py-2 pr-3">Precio/t</th>
                      <th className="py-2">Fuente</th>
                    </tr>
                  </thead>
                  <tbody>
                    {registryCredits.map((c) => (
                      <tr key={c.id} className="border-b border-slate-800/60 text-slate-300">
                        <td className="py-2 pr-3">
                          <input
                            type="checkbox"
                            checked={selectedCredits.has(c.id)}
                            onChange={() => toggleCredit(c.id)}
                            className="h-4 w-4 accent-emerald-500"
                          />
                        </td>
                        <td className="py-2 pr-3">
                          <p className="font-medium text-white">{c.projectName}</p>
                          <p className="text-[10px] text-slate-500">{c.creditType}</p>
                        </td>
                        <td className="py-2 pr-3">{REGISTRY_LABELS[c.registry] ?? c.registry}</td>
                        <td className="py-2 pr-3">{c.vintage}</td>
                        <td className="py-2 pr-3">{c.quantity.toLocaleString('es-AR')}</td>
                        <td className="py-2 pr-3">{fmtUsd(c.pricePerTon)}</td>
                        <td className="py-2 text-[10px]">
                          {c.metadata?.data_source === 'registry_api' ? (
                            <span className="text-emerald-400">Registry live</span>
                          ) : (
                            <span className="text-amber-400/80">Catálogo referencia</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {registryCredits === null && (
              <button type="button" onClick={() => void loadRegistryCredits()} className={btnPrimary}>
                Buscar créditos
              </button>
            )}
          </div>
        )}
      </section>

      {/* ── Offset con eco-points ── */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Compensar con eco-puntos
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Canjeá eco-puntos por un certificado de offset verificable (anclaje L1 + NFT de carbono).
          {ecoBalance !== null && (
            <>
              {' '}Tu balance:{' '}
              <strong className="text-emerald-300">{ecoBalance.toLocaleString('es-AR')}</strong>{' '}
              puntos.
            </>
          )}
        </p>

        <form onSubmit={buyOffset} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label className={labelCls} htmlFor="offset-kg">CO₂ a compensar (kg)</label>
            <input
              id="offset-kg"
              className={`${inputCls} w-40`}
              value={offsetKg}
              onChange={(e) => setOffsetKg(e.target.value)}
              inputMode="decimal"
              placeholder="1"
              required
            />
          </div>
          <div className="text-xs text-slate-400">
            <p>
              Costo:{' '}
              <strong className="text-white">
                {offsetKgValid ? offsetCostPts.toLocaleString('es-AR') : '—'}
              </strong>{' '}
              eco-puntos (100 pts/kg)
            </p>
            {offsetKgValid && (
              <p className="mt-0.5 text-slate-500">
                Rareza del certificado: {RARITY_LABELS[rarityFor(offsetKgNum)]}
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={offsetting || !accountId || !memberId || !offsetKgValid}
            className={btnPrimary}
          >
            {offsetting ? 'Procesando…' : 'Comprar offset'}
          </button>
        </form>

        {!accountId && (
          <p className="mt-2 text-xs text-amber-400/80">
            No se encontró una cuenta familiar activa — el canje con eco-puntos no está
            disponible.
          </p>
        )}
        {offsetError && (
          <p className="mt-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-xs text-red-300">
            {offsetError}
          </p>
        )}

        {offsetResult?.success && offsetResult.certificate_url && (
          <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            <p>
              Offset emitido:{' '}
              <strong>{offsetResult.eco_points_spent?.toLocaleString('es-AR')} eco-puntos</strong>{' '}
              gastados
              {offsetResult.chain ? ` · minteado en ${offsetResult.chain}` : ''}.
            </p>
            <a
              href={offsetResult.certificate_url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-semibold text-emerald-300 underline underline-offset-4"
            >
              Ver certificado verificable <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </section>
    </div>
  );
}
