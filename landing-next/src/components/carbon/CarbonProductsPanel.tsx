'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Factory, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

// ─── Tipos (contratos de server/services/carbonProductFootprint.ts) ──────────

interface ProductDefinition {
  id: string;
  name: string;
  sku: string | null;
  functional_unit: string | null;
  cbam_goods_category: string | null;
  country_of_production: string | null;
  declared_output_quantity: number | null;
  declared_output_unit: string | null;
  notes: string | null;
  created_at: string;
}

interface FootprintItem {
  id: string;
  item_type: string;
  scope_class: string;
  description: string;
  quantity_per_functional_unit: number;
  unit: string;
  emission_factor_kg_co2e_per_unit: number | null;
  factor_source: string | null;
  factor_methodology: string | null;
  notes: string | null;
}

interface FootprintItemRow extends FootprintItem {
  factor_location_kg_co2e_per_unit: number;
  factor_market_kg_co2e_per_unit: number;
  co2e_location_kg: number;
  co2e_market_kg: number;
  methodology: string;
}

interface ProductFootprint {
  product: {
    id: string;
    name: string;
    sku: string | null;
    functional_unit: string;
    cbam_goods_category: string | null;
    country_of_production: string | null;
    declared_output: { quantity: number; unit: string } | null;
  };
  grid_region: string;
  grid_factor_source: string;
  items_count: number;
  emissions_kg_co2e_per_functional_unit: {
    location_based: number;
    market_based: number;
    unit: string;
  };
  embedded_emissions_kg_co2e_per_tonne: {
    location_based: number;
    market_based: number;
  } | null;
  breakdown: {
    by_scope_class: Record<string, { location_kg: number; market_kg: number }>;
    by_item_type: Record<string, { location_kg: number; market_kg: number }>;
  };
  electricity: {
    kwh_per_functional_unit: number;
    items_with_contractual_factor: number;
    note?: string;
  };
  items: FootprintItemRow[];
  data_quality: { methodology: string; verified: boolean };
  generated_at: string;
}

interface AttestationResult {
  attestation_hash: string;
  verification_id: string;
  anchored_tx_hash: string | null;
  attested_at: string;
}

// ─── Constantes ──────────────────────────────────────────────────────────────

const CBAM_CATEGORIES = [
  { value: '', label: 'Sin categoría CBAM' },
  { value: 'cement', label: 'Cemento' },
  { value: 'steel', label: 'Acero' },
  { value: 'aluminium', label: 'Aluminio' },
  { value: 'fertilisers', label: 'Fertilizantes' },
  { value: 'electricity', label: 'Electricidad' },
  { value: 'hydrogen', label: 'Hidrógeno' },
  { value: 'other', label: 'Otro' },
];

const ITEM_TYPES = [
  { value: 'material', label: 'Material' },
  { value: 'electricity', label: 'Electricidad' },
  { value: 'process', label: 'Proceso' },
  { value: 'transport', label: 'Transporte' },
  { value: 'other', label: 'Otro' },
];

const SCOPE_CLASSES = [
  { value: 'direct', label: 'Directo (Scope 1)' },
  { value: 'indirect_electricity', label: 'Electricidad indirecta (Scope 2)' },
  { value: 'precursor', label: 'Precursor (Scope 3)' },
  { value: 'other', label: 'Otro' },
];

const ITEM_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  ITEM_TYPES.map((t) => [t.value, t.label])
);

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

const fmtKg = (kg: number) => `${kg.toLocaleString('es-AR', { maximumFractionDigits: 3 })} kg CO₂e`;

// ─── Panel ───────────────────────────────────────────────────────────────────

export default function CarbonProductsPanel({ orgId }: { orgId: string }) {
  const base = `/api/v1/carbon/org/${orgId}/products`;

  const [products, setProducts] = useState<ProductDefinition[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');

  // Form producto
  const [formOpen, setFormOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pFu, setPFu] = useState('unit');
  const [pCbam, setPCbam] = useState('');
  const [pCountry, setPCountry] = useState('');
  const [pOutQty, setPOutQty] = useState('');
  const [pOutUnit, setPOutUnit] = useState('');
  const [pNotes, setPNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Items + footprint del producto seleccionado
  const [items, setItems] = useState<FootprintItem[] | null>(null);
  const [footprint, setFootprint] = useState<ProductFootprint | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Form ítem
  const [itemOpen, setItemOpen] = useState(false);
  const [iType, setIType] = useState('material');
  const [iScope, setIScope] = useState('direct');
  const [iDesc, setIDesc] = useState('');
  const [iQty, setIQty] = useState('');
  const [iUnit, setIUnit] = useState('');
  const [iFactor, setIFactor] = useState('');
  const [iFactorSource, setIFactorSource] = useState('');
  const [iFactorMethod, setIFactorMethod] = useState('');
  const [itemSaving, setItemSaving] = useState(false);

  const [attesting, setAttesting] = useState(false);
  const [attestResult, setAttestResult] = useState<AttestationResult | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadProducts = useCallback(async () => {
    setError(null);
    try {
      const res = await authenticatedFetch(base);
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      const list: ProductDefinition[] = Array.isArray(json?.products) ? json.products : [];
      setProducts(list);
      setSelectedId((cur) => (list.some((p) => p.id === cur) ? cur : (list[0]?.id ?? '')));
    } catch (e) {
      setProducts([]);
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los productos');
    }
  }, [base]);

  const loadDetail = useCallback(
    async (productId: string) => {
      if (!productId) {
        setItems(null);
        setFootprint(null);
        return;
      }
      setDetailLoading(true);
      setError(null);
      try {
        const [itemsRes, fpRes] = await Promise.all([
          authenticatedFetch(`${base}/${productId}/items`),
          authenticatedFetch(`${base}/${productId}/footprint`),
        ]);
        if (itemsRes.ok) {
          const j = await itemsRes.json();
          setItems(Array.isArray(j?.items) ? j.items : []);
        } else {
          setItems([]);
        }
        if (fpRes.ok) {
          setFootprint((await fpRes.json()) as ProductFootprint);
        } else {
          setFootprint(null);
        }
      } catch {
        setItems([]);
        setFootprint(null);
      } finally {
        setDetailLoading(false);
      }
    },
    [base]
  );

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    void loadDetail(selectedId);
    setAttestResult(null);
  }, [selectedId, loadDetail]);

  const saveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await authenticatedFetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pName.trim(),
          sku: pSku.trim() || undefined,
          functional_unit: pFu.trim() || 'unit',
          cbam_goods_category: pCbam || undefined,
          country_of_production: pCountry.trim() || undefined,
          declared_output_quantity: pOutQty.trim() ? Number(pOutQty) : undefined,
          declared_output_unit: pOutUnit.trim() || undefined,
          notes: pNotes.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      const created = json?.product as ProductDefinition | undefined;
      setFormOpen(false);
      setPName('');
      setPSku('');
      setPFu('unit');
      setPCbam('');
      setPCountry('');
      setPOutQty('');
      setPOutUnit('');
      setPNotes('');
      flash('Producto creado');
      await loadProducts();
      if (created?.id) setSelectedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el producto');
    } finally {
      setSaving(false);
    }
  };

  const saveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId || !iDesc.trim() || !iQty.trim() || !iUnit.trim()) return;
    const isElectricity = iType === 'electricity';
    if (!isElectricity && (!iFactor.trim() || !iFactorSource.trim())) {
      setError('Los ítems no eléctricos exigen factor de emisión y su fuente.');
      return;
    }
    setItemSaving(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`${base}/${selectedId}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_type: iType,
          scope_class: iScope,
          description: iDesc.trim(),
          quantity_per_functional_unit: Number(iQty),
          unit: iUnit.trim(),
          emission_factor_kg_co2e_per_unit: iFactor.trim() ? Number(iFactor) : undefined,
          factor_source: iFactorSource.trim() || undefined,
          factor_methodology: iFactorMethod.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      setItemOpen(false);
      setIDesc('');
      setIQty('');
      setIUnit('');
      setIFactor('');
      setIFactorSource('');
      setIFactorMethod('');
      flash('Ítem de huella agregado');
      await loadDetail(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo agregar el ítem');
    } finally {
      setItemSaving(false);
    }
  };

  const attest = async () => {
    if (!selectedId) return;
    setAttesting(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`${base}/${selectedId}/attest`, { method: 'POST' });
      if (!res.ok) throw new Error(await apiError(res));
      setAttestResult((await res.json()) as AttestationResult);
      flash('Huella atestada');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo atestar la huella');
    } finally {
      setAttesting(false);
    }
  };

  const selected = products?.find((p) => p.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      {/* Header de sección */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <Factory className="h-5 w-5 text-emerald-400" />
            Huella de carbono por producto
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Inventario por unidad funcional (ISO 14067 lite) — base para readiness CBAM.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void loadProducts()} className={btnGhost}>
            <RefreshCw className="h-4 w-4" />
            Actualizar
          </button>
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className={btnPrimary}
            disabled={products === null}
          >
            <Plus className="h-4 w-4" />
            Nuevo producto
          </button>
        </div>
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

      {/* Form crear producto */}
      {formOpen && (
        <form
          onSubmit={saveProduct}
          className="grid gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label className={labelCls} htmlFor="p-name">
              Nombre *
            </label>
            <input
              id="p-name"
              className={inputCls}
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="p-sku">
              SKU
            </label>
            <input
              id="p-sku"
              className={inputCls}
              value={pSku}
              onChange={(e) => setPSku(e.target.value)}
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="p-fu">
              Unidad funcional
            </label>
            <input
              id="p-fu"
              className={inputCls}
              value={pFu}
              onChange={(e) => setPFu(e.target.value)}
              placeholder="unit, kg, t…"
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="p-cbam">
              Categoría CBAM
            </label>
            <select
              id="p-cbam"
              className={inputCls}
              value={pCbam}
              onChange={(e) => setPCbam(e.target.value)}
            >
              {CBAM_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls} htmlFor="p-country">
              País de producción
            </label>
            <input
              id="p-country"
              className={inputCls}
              value={pCountry}
              onChange={(e) => setPCountry(e.target.value)}
              placeholder="UY, DE, CN…"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls} htmlFor="p-outqty">
                Producción declarada
              </label>
              <input
                id="p-outqty"
                className={inputCls}
                value={pOutQty}
                onChange={(e) => setPOutQty(e.target.value)}
                inputMode="decimal"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="p-outunit">
                Unidad
              </label>
              <input
                id="p-outunit"
                className={inputCls}
                value={pOutUnit}
                onChange={(e) => setPOutUnit(e.target.value)}
                placeholder="t, units…"
              />
            </div>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <label className={labelCls} htmlFor="p-notes">
              Notas
            </label>
            <input
              id="p-notes"
              className={inputCls}
              value={pNotes}
              onChange={(e) => setPNotes(e.target.value)}
            />
          </div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
            <button type="submit" disabled={saving || !pName.trim()} className={btnPrimary}>
              {saving ? 'Guardando…' : 'Crear producto'}
            </button>
            <button type="button" onClick={() => setFormOpen(false)} className={btnGhost}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Lista de productos */}
      {products === null ? (
        <div className="h-24 animate-pulse rounded-2xl bg-slate-800/60" />
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
          Todavía no hay productos. Creá el primero para calcular su huella de carbono.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          {/* Selector */}
          <div className="space-y-2">
            {products.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`w-full rounded-xl border p-3 text-left transition-colors ${
                  p.id === selectedId
                    ? 'border-emerald-500/50 bg-emerald-500/10'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <p className="truncate text-sm font-semibold text-white">{p.name}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {p.sku ? `${p.sku} · ` : ''}
                  {p.cbam_goods_category ?? 'sin categoría CBAM'}
                </p>
              </button>
            ))}
          </div>

          {/* Detalle */}
          <div className="space-y-4">
            {selected && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-white">{selected.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Unidad funcional:{' '}
                      <strong className="text-slate-300">
                        {selected.functional_unit ?? 'unit'}
                      </strong>
                      {selected.country_of_production ? ` · ${selected.country_of_production}` : ''}
                      {selected.declared_output_quantity
                        ? ` · producción declarada: ${selected.declared_output_quantity} ${selected.declared_output_unit ?? ''}`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void attest()}
                    disabled={attesting || (items?.length ?? 0) === 0}
                    className={btnPrimary}
                    title={
                      (items?.length ?? 0) === 0
                        ? 'Agregá al menos un ítem de huella para atestar'
                        : 'Genera hash SHA-256 + anclaje L1 de la huella declarada'
                    }
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {attesting ? 'Atestando…' : 'Atestar huella'}
                  </button>
                </div>

                {attestResult && (
                  <div className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    <p>
                      Hash:{' '}
                      <code className="font-mono">
                        {attestResult.attestation_hash.slice(0, 16)}…
                      </code>
                      {attestResult.anchored_tx_hash && (
                        <>
                          {' '}
                          · anclado L1:{' '}
                          <code className="font-mono">
                            {attestResult.anchored_tx_hash.slice(0, 12)}…
                          </code>
                        </>
                      )}
                    </p>
                    <p className="mt-1 text-emerald-300/70">
                      Self-attestation criptográfica — no equivale a verificación acreditada ni a
                      declaración CBAM.
                    </p>
                  </div>
                )}

                {/* Footprint */}
                {detailLoading ? (
                  <div className="mt-4 h-20 animate-pulse rounded-xl bg-slate-800/60" />
                ) : footprint ? (
                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Por {footprint.product.functional_unit} (location)
                      </p>
                      <p className="mt-1 text-lg font-bold text-white">
                        {fmtKg(footprint.emissions_kg_co2e_per_functional_unit.location_based)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Por {footprint.product.functional_unit} (market)
                      </p>
                      <p className="mt-1 text-lg font-bold text-cyan-300">
                        {fmtKg(footprint.emissions_kg_co2e_per_functional_unit.market_based)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <p className="text-[10px] uppercase tracking-wider text-slate-500">
                        Embebidas por tonelada
                      </p>
                      <p className="mt-1 text-lg font-bold text-white">
                        {footprint.embedded_emissions_kg_co2e_per_tonne
                          ? `${footprint.embedded_emissions_kg_co2e_per_tonne.location_based.toLocaleString('es-AR', { maximumFractionDigits: 1 })} kg/t`
                          : '—'}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 sm:col-span-3">
                      Región de red: {footprint.grid_region} ({footprint.grid_factor_source}) ·{' '}
                      {footprint.electricity.kwh_per_functional_unit} kWh/
                      {footprint.product.functional_unit}
                      {footprint.electricity.note ? ` · ${footprint.electricity.note}` : ''}
                    </p>
                  </div>
                ) : null}
              </div>
            )}

            {/* Ítems */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Componentes de la huella ({items?.length ?? 0})
                </h3>
                <button
                  type="button"
                  onClick={() => setItemOpen((v) => !v)}
                  className={btnGhost}
                  disabled={!selectedId}
                >
                  <Plus className="h-4 w-4" />
                  Agregar componente
                </button>
              </div>

              {itemOpen && (
                <form
                  onSubmit={saveItem}
                  className="mb-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2 lg:grid-cols-3"
                >
                  <div>
                    <label className={labelCls}>Tipo *</label>
                    <select
                      className={inputCls}
                      value={iType}
                      onChange={(e) => setIType(e.target.value)}
                    >
                      {ITEM_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Clase de scope</label>
                    <select
                      className={inputCls}
                      value={iScope}
                      onChange={(e) => setIScope(e.target.value)}
                    >
                      {SCOPE_CLASSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Descripción *</label>
                    <input
                      className={inputCls}
                      value={iDesc}
                      onChange={(e) => setIDesc(e.target.value)}
                      placeholder="Acero reciclado, diésel de planta…"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelCls}>Cantidad / FU *</label>
                      <input
                        className={inputCls}
                        value={iQty}
                        onChange={(e) => setIQty(e.target.value)}
                        inputMode="decimal"
                        required
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Unidad *</label>
                      <input
                        className={inputCls}
                        value={iUnit}
                        onChange={(e) => setIUnit(e.target.value)}
                        placeholder="kg, kWh, l…"
                        required
                      />
                    </div>
                  </div>
                  {iType !== 'electricity' && (
                    <>
                      <div>
                        <label className={labelCls}>Factor kg CO₂e/unidad *</label>
                        <input
                          className={inputCls}
                          value={iFactor}
                          onChange={(e) => setIFactor(e.target.value)}
                          inputMode="decimal"
                          placeholder="0.002"
                          required
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Fuente del factor *</label>
                        <input
                          className={inputCls}
                          value={iFactorSource}
                          onChange={(e) => setIFactorSource(e.target.value)}
                          placeholder="DEFRA_2024, IPCC…"
                          required
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Metodología</label>
                        <input
                          className={inputCls}
                          value={iFactorMethod}
                          onChange={(e) => setIFactorMethod(e.target.value)}
                          placeholder="declared_factor"
                        />
                      </div>
                    </>
                  )}
                  {iType === 'electricity' && (
                    <p className="text-[11px] leading-snug text-slate-500 sm:col-span-2 lg:col-span-3">
                      La electricidad usa siempre el factor de red regional vigente
                      (location-based). Completá el factor solo si querés declarar un instrumento
                      contractual market-based (ej. 0 con RECs vigentes).
                    </p>
                  )}
                  <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
                    <button type="submit" disabled={itemSaving} className={btnPrimary}>
                      {itemSaving ? 'Guardando…' : 'Agregar'}
                    </button>
                    <button type="button" onClick={() => setItemOpen(false)} className={btnGhost}>
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              {footprint === null ? (
                <div className="h-16 animate-pulse rounded-xl bg-slate-800/60" />
              ) : footprint.items.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">
                  Sin componentes — agregá materiales, electricidad, proceso o transporte para
                  calcular la huella.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                        <th className="py-2 pr-3">Componente</th>
                        <th className="py-2 pr-3">Tipo</th>
                        <th className="py-2 pr-3">Cantidad</th>
                        <th className="py-2 pr-3">Factor loc.</th>
                        <th className="py-2 pr-3">CO₂e loc.</th>
                        <th className="py-2 pr-3">CO₂e mkt</th>
                        <th className="py-2">Fuente</th>
                      </tr>
                    </thead>
                    <tbody>
                      {footprint.items.map((it) => (
                        <tr key={it.id} className="border-b border-slate-800/60 text-slate-300">
                          <td className="py-2 pr-3 text-white">{it.description}</td>
                          <td className="py-2 pr-3">
                            {ITEM_TYPE_LABELS[it.item_type] ?? it.item_type}
                          </td>
                          <td className="py-2 pr-3">
                            {it.quantity_per_functional_unit} {it.unit}
                          </td>
                          <td className="py-2 pr-3">
                            {it.emission_factor_kg_co2e_per_unit ?? '—'}
                          </td>
                          <td className="py-2 pr-3 font-medium text-white">
                            {fmtKg(it.co2e_location_kg)}
                          </td>
                          <td className="py-2 pr-3 text-cyan-300">{fmtKg(it.co2e_market_kg)}</td>
                          <td className="py-2 text-[10px] text-slate-500">
                            {it.factor_source ?? 'red regional'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
