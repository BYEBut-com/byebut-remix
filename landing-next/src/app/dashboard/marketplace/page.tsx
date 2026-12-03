'use client';

import { useEffect, useState } from 'react';
import { Star, Download, Search, Sparkles, AlertTriangle } from 'lucide-react';
import {
  StatusIndicator,
  type ServiceStatus,
} from '@/components/dashboard/widgets/StatusIndicator';
import { authenticatedFetch } from '@/lib/api';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';
import { TasadorPanel } from '@/components/dashboard/marketplace/TasadorPanel';

interface MarketplaceItem {
  id: string;
  name: string;
  description: string;
  category: 'apps' | 'extensions' | 'themes' | 'plugins';
  price: number;
  rating: number;
  downloads: number;
  author: string;
  featured: boolean;
}

interface CarbonListing {
  id: string;
  seller_id: string;
  credits_amount: number;
  price_usd_per_credit: number;
  co2_offset_tonnes: number;
  status: string;
  /** El sidecar emite 'unverified_demo' | 'verified' (enum snake_case en Rust). */
  verification_status: 'unverified_demo' | 'verified';
  created_at: string;
}

function isCarbonListing(value: unknown): value is CarbonListing {
  if (typeof value !== 'object' || value === null) return false;
  const listing = value as Record<string, unknown>;

  return (
    typeof listing.id === 'string' &&
    typeof listing.seller_id === 'string' &&
    typeof listing.credits_amount === 'number' &&
    Number.isFinite(listing.credits_amount) &&
    typeof listing.price_usd_per_credit === 'number' &&
    Number.isFinite(listing.price_usd_per_credit) &&
    typeof listing.co2_offset_tonnes === 'number' &&
    Number.isFinite(listing.co2_offset_tonnes) &&
    typeof listing.status === 'string' &&
    typeof listing.created_at === 'string' &&
    (listing.verification_status === 'unverified_demo' ||
      listing.verification_status === 'verified')
  );
}

export default function MarketplacePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | 'apps' | 'extensions' | 'themes' | 'plugins' | 'carbon_credits' | 'tasador'
  >('all');
  const [carbonListings, setCarbonListings] = useState<CarbonListing[]>([]);
  const [carbonListingsLoading, setCarbonListingsLoading] = useState(false);
  const [carbonListingsError, setCarbonListingsError] = useState<string | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<ServiceStatus>('connecting');
  const [creditsAmount, setCreditsAmount] = useState('');
  const [askingPrice, setAskingPrice] = useState('');
  const [claimedOffset, setClaimedOffset] = useState('');
  const [creatingListing, setCreatingListing] = useState(false);
  const [carbonBalance, setCarbonBalance] = useState<number | null>(null);
  const [carbonBalanceError, setCarbonBalanceError] = useState(false);
  const [buyingListingId, setBuyingListingId] = useState<string | null>(null);
  const [buyNotice, setBuyNotice] = useState<string | null>(null);

  useEffect(() => {
    if (categoryFilter !== 'carbon_credits') return;

    let active = true;
    const loadListings = async () => {
      setCarbonListingsLoading(true);
      setCarbonListingsError(null);
      try {
        const response = await fetch('/api/v1/carbon-marketplace/listings', {
          credentials: 'same-origin',
        });
        if (!response.ok) {
          throw new Error(`No se pudieron cargar las ofertas (HTTP ${response.status}).`);
        }

        const data: unknown = await response.json();
        if (!Array.isArray(data)) {
          throw new Error('El servicio devolvió ofertas con un formato inválido.');
        }
        const listings = data.filter(isCarbonListing);
        if (listings.length !== data.length) {
          throw new Error('El servicio devolvió ofertas con un formato inválido.');
        }
        if (active) setCarbonListings(listings);
      } catch (error) {
        if (active) {
          setCarbonListingsError(
            error instanceof Error ? error.message : 'Error al cargar las ofertas.'
          );
        }
      } finally {
        if (active) setCarbonListingsLoading(false);
      }
    };

    void loadListings();
    return () => {
      active = false;
    };
  }, [categoryFilter]);

  // Balance del comprador: suma de créditos en órdenes completed (carbon_orders).
  // Requiere auth → authenticatedFetch adjunta el Bearer token de Supabase.
  useEffect(() => {
    if (categoryFilter !== 'carbon_credits') return;

    let active = true;
    const loadBalance = async () => {
      try {
        const response = await authenticatedFetch('/api/v1/carbon-marketplace/balance');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: unknown = await response.json();
        const balance =
          typeof data === 'object' &&
          data !== null &&
          typeof (data as { balance_credits?: unknown }).balance_credits === 'number'
            ? (data as { balance_credits: number }).balance_credits
            : null;
        if (active) {
          setCarbonBalance(balance);
          setCarbonBalanceError(false);
        }
      } catch {
        if (active) {
          setCarbonBalance(null);
          setCarbonBalanceError(true);
        }
      }
    };

    void loadBalance();
    return () => {
      active = false;
    };
  }, [categoryFilter]);

  // Health real del gateway de marketplace: probe autenticado a /nfts.
  // Antes el StatusIndicator estaba hardcodeado status="online" (siempre
  // "Operativo" aunque la API estuviera caída).
  useEffect(() => {
    let active = true;
    const probe = async () => {
      try {
        const res = await authenticatedFetch('/api/v1/marketplace/nfts?limit=1');
        if (!active) return;
        setGatewayStatus(res.ok ? 'online' : res.status >= 500 ? 'offline' : 'degraded');
      } catch {
        if (active) setGatewayStatus('offline');
      }
    };
    void probe();
    const interval = setInterval(probe, 60_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const handleCreateListing = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreatingListing(true);
    setCarbonListingsError(null);

    try {
      // /list exige auth (extractJWT + authenticateUser) → Bearer de sesión.
      const response = await authenticatedFetch('/api/v1/carbon-marketplace/list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          credits_amount: Number(creditsAmount),
          price_usd_per_credit: Number(askingPrice),
          co2_offset_tonnes: Number(claimedOffset),
        }),
      });
      if (!response.ok) {
        throw new Error(`No se pudo registrar la oferta (HTTP ${response.status}).`);
      }

      const created: unknown = await response.json();
      if (!isCarbonListing(created)) {
        throw new Error('El servicio devolvió una oferta con formato inválido.');
      }

      setCarbonListings((listings) => [created, ...listings]);
      setCreditsAmount('');
      setAskingPrice('');
      setClaimedOffset('');
    } catch (error) {
      setCarbonListingsError(
        error instanceof Error ? error.message : 'Error al registrar la oferta.'
      );
    } finally {
      setCreatingListing(false);
    }
  };

  // POST /api/v1/carbon-marketplace/buy — crea carbon_orders(pending) y devuelve
  // checkout_url de Mercado Pago Checkout Pro. El webhook liquida la orden.
  const handleBuyListing = async (listing: CarbonListing) => {
    setBuyingListingId(listing.id);
    setBuyNotice(null);
    setCarbonListingsError(null);

    try {
      const response = await authenticatedFetch('/api/v1/carbon-marketplace/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listing_id: listing.id }),
      });
      const data: unknown = await response.json().catch(() => ({}));

      if (!response.ok) {
        const record =
          typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
        const detail =
          typeof record.message === 'string'
            ? record.message
            : typeof record.error === 'string'
              ? record.error
              : null;
        throw new Error(
          detail
            ? `No se pudo iniciar la compra: ${detail}`
            : `No se pudo iniciar la compra (HTTP ${response.status}).`
        );
      }

      const record =
        typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
      const checkoutUrl =
        (typeof record.checkout_url === 'string' && record.checkout_url) ||
        (typeof record.init_point === 'string' && record.init_point) ||
        (typeof record.initPoint === 'string' && record.initPoint) ||
        null;

      if (checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }

      setBuyNotice(
        'Orden creada — completá el pago. Los créditos se acreditan cuando Mercado Pago confirme el pago.'
      );
    } catch (error) {
      setCarbonListingsError(
        error instanceof Error ? error.message : 'Error al comprar la oferta.'
      );
    } finally {
      setBuyingListingId(null);
    }
  };

  // No existe endpoint de catálogo para apps/extensions/themes/plugins:
  // el marketplace de servidor expone NFTs (/api/marketplace/nfts) y ofertas
  // de carbono (/api/v1/carbon-marketplace), pero no un catálogo de módulos.
  // Se muestra estado vacío honesto en lugar de datos inventados.
  const items: MarketplaceItem[] = [];

  const filteredItems = items.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="space-y-8 pb-16">
      {/* ── Header ────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Ecosystem Marketplace</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Extensions & Apps
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Módulos verificados, plugins soberanos y complementos para el ecosistema ByeBut
          </p>
          <p className="text-xs text-slate-500 mt-1">
            ¿Buscás NFTs?{' '}
            <a href="/dashboard/marketplace/nft" className="text-cyan-400 hover:underline">
              Marketplace de NFTs con eco-points
            </a>{' '}
            ·{' '}
            <a href="/dashboard/nft" className="text-emerald-400 hover:underline">
              Carbon NFTs con yield
            </a>
          </p>
        </div>

        <div className="flex items-center gap-3">
          <StatusIndicator name="Market API" status={gatewayStatus} />
        </div>
      </div>

      {/* ── Overview ──────────────────────────────────────────── */}
      <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 mt-0.5 text-cyan-400 shrink-0" />
          <div>
            <h3 className="text-sm font-bold text-white">Catálogo en preparación</h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              El catálogo de módulos, extensiones y plugins todavía no está conectado a un servicio.
              No mostramos métricas de descargas ni calificaciones porque no existen datos reales.
              La sección de créditos de carbono (filtro «Carbon credits») sí consulta el servicio en
              vivo, aunque los créditos siguen sin verificar.
            </p>
          </div>
        </div>
      </div>

      {/* ── Filters & Search ──────────────────────────────────── */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar extensiones, plugins..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:ring-2 focus:ring-cyan-500 outline-none"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0">
          {(
            [
              'all',
              'apps',
              'extensions',
              'themes',
              'plugins',
              'carbon_credits',
              'tasador',
            ] as const
          ).map(
            (cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all ${
                  categoryFilter === cat
                    ? cat === 'carbon_credits'
                      ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20'
                      : 'bg-cyan-600 text-white shadow-lg shadow-cyan-500/20'
                    : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {cat === 'carbon_credits'
                  ? '🌱 Carbon credits'
                  : cat === 'tasador'
                    ? 'Tasador UY'
                    : cat === 'all'
                      ? 'Todos'
                      : cat}
              </button>
            )
          )}
        </div>
      </div>

      {/* ── Marketplace Grid ──────────────────────────────────── */}
      {categoryFilter === 'tasador' ? (
        <TasadorPanel />
      ) : categoryFilter === 'carbon_credits' ? (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-700/40">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 mt-0.5 text-amber-300 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-amber-200">
                  Libro de ofertas — créditos no verificados
                </h3>
                <p className="text-xs text-slate-300 mt-1">
                  Las ofertas persisten en base de datos, pero los créditos declarados son
                  <strong> declaraciones del vendedor sin verificación de registro</strong>{' '}
                  (verification_status: unverified_demo). No hay custodia de créditos, retiro
                  verificado ni liquidación de offsets reales. No uses estas ofertas como
                  compensaciones ambientales auditables.
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-cyan-950/20 border border-cyan-800/40 flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-cyan-300">Tus créditos comprados</h3>
              <p className="text-xs text-slate-400 mt-1">
                Créditos con pago confirmado (órdenes completed). El pago se procesa con Mercado
                Pago Checkout Pro; los créditos comprados siguen sin verificación on-chain.
              </p>
            </div>
            <span className="text-2xl font-bold text-white shrink-0">
              {carbonBalance === null ? '—' : carbonBalance}
            </span>
          </div>
          {carbonBalanceError && (
            <p className="text-xs text-slate-500">
              No se pudo cargar tu balance de créditos (requiere sesión activa).
            </p>
          )}
          {buyNotice && (
            <p
              role="status"
              className="rounded-xl border border-emerald-800/50 bg-emerald-950/30 p-3 text-sm text-emerald-300"
            >
              {buyNotice}
            </p>
          )}

          <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-800/40">
            <div>
              <h3 className="text-sm font-bold text-emerald-300">
                Registrar una oferta demostrativa
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                El servidor asigna la identidad del vendedor autenticado; no se aceptan
                identificadores de vendedor del navegador.
              </p>
            </div>
            <form
              onSubmit={handleCreateListing}
              className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3"
            >
              <label className="text-xs text-slate-400">
                Créditos declarados
                <input
                  type="number"
                  min="0.000001"
                  step="any"
                  required
                  value={creditsAmount}
                  onChange={(event) => setCreditsAmount(event.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
                <span className="mt-1 block text-[11px] text-slate-500">
                  Oferta ilustrativa únicamente; el servicio no comprueba propiedad ni
                  certificación.
                </span>
              </label>
              <label className="text-xs text-slate-400">
                Precio solicitado (USD)
                <input
                  type="number"
                  min="0.0001"
                  step="any"
                  required
                  value={askingPrice}
                  onChange={(event) => setAskingPrice(event.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="text-xs text-slate-400">
                CO2 declarado (t)
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={claimedOffset}
                  onChange={(event) => setClaimedOffset(event.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white"
                />
              </label>
              <button
                type="submit"
                disabled={creatingListing}
                className="self-end px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
              >
                {creatingListing ? 'Registrando…' : 'Registrar oferta'}
              </button>
            </form>
          </div>

          {carbonListingsError && (
            <p
              role="alert"
              className="rounded-xl border border-red-800/50 bg-red-950/30 p-3 text-sm text-red-300"
            >
              {carbonListingsError}
            </p>
          )}
          {carbonListingsLoading && (
            <p className="text-sm text-slate-400">Cargando ofertas del servicio…</p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {carbonListings.map((listing) => (
              <div
                key={listing.id}
                className={`p-6 rounded-2xl ${DASHBOARD_TOKENS.surfaces.card} border border-emerald-900/40 flex flex-col justify-between`}
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span
                      className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded border ${
                        listing.verification_status === 'verified'
                          ? 'bg-emerald-900/40 text-emerald-200 border-emerald-700/60'
                          : 'bg-amber-900/40 text-amber-200 border-amber-700/60'
                      }`}
                    >
                      {listing.verification_status === 'verified'
                        ? 'Verificada'
                        : 'No verificada · Demo'}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-white mb-1.5">
                    {listing.credits_amount} créditos declarados
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed mb-4">
                    Vendedor: <span className="font-mono text-slate-300">{listing.seller_id}</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    Compensación CO2 declarada: {listing.co2_offset_tonnes} t ·{' '}
                    {listing.verification_status === 'verified'
                      ? 'Verificada contra certificados ESG'
                      : 'No verificada'}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-800/60 flex items-center justify-between">
                  <div>
                    <span className="text-sm font-bold text-emerald-400">
                      ${listing.price_usd_per_credit} USD / crédito
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Pago con Mercado Pago
                      {listing.verification_status !== 'verified' && ' · créditos no verificados'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleBuyListing(listing)}
                    disabled={buyingListingId !== null || listing.status !== 'listed'}
                    title={
                      listing.status === 'listed'
                        ? 'Comprar con Mercado Pago Checkout Pro'
                        : 'Oferta no disponible'
                    }
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {buyingListingId === listing.id ? 'Iniciando…' : 'Comprar'}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {!carbonListingsLoading && !carbonListingsError && carbonListings.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
              No hay ofertas publicadas todavía. Sé el primero en registrar una.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.length === 0 && (
            <div className="col-span-full rounded-2xl border border-dashed border-slate-700 p-10 text-center">
              <p className="text-sm font-semibold text-slate-300">Sin módulos publicados</p>
              <p className="text-xs text-slate-500 mt-1">
                El catálogo de apps, extensiones y plugins está en preparación. Probá el filtro
                «Carbon credits» para ver las ofertas de créditos de carbono del servicio.
              </p>
            </div>
          )}
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className={`p-6 rounded-2xl ${DASHBOARD_TOKENS.surfaces.card} flex flex-col justify-between`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700/60">
                    {item.category}
                  </span>
                  <div className="flex items-center gap-1 text-xs font-semibold text-amber-400">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    {item.rating}
                  </div>
                </div>

                <h3 className="text-base font-bold text-white mb-1.5">{item.name}</h3>
                <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed mb-4">
                  {item.description}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-800/60 flex items-center justify-between">
                <div>
                  <span className="text-sm font-bold text-white">
                    {item.price === 0 ? 'Gratuito' : `$${item.price} USD`}
                  </span>
                  <span className="text-[11px] text-slate-500 block">por {item.author}</span>
                </div>

                <button
                  disabled
                  title="Próximamente"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-600/50 text-white text-xs font-semibold shadow-sm transition-all cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" />
                  Instalar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
