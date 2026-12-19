'use client';

/**
 * Dogfood Ads — consola interna del motor de crecimiento programático.
 *
 * Consume /api/v1/growth/* (server/routes/growth.ts → rust-autonomous-sidecar
 * /api/v1/growth/* + Supabase growth_* tables). Muestra:
 * - estado del motor + conectores de marketing
 * - campañas con variantes y psych profiles
 * - funnel de atribución y reporte por campaña
 * - minteo de QR assets (sticker/stand/partner)
 */

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

interface PsychProfile {
  id: string;
  code: string;
  bias_type: string;
  cognitive_load: number;
  max_words: number;
}

interface Variant {
  id: string;
  channel: string;
  hook_text: string;
  cta_text: string;
  weight_score: number;
  active: boolean;
  growth_psych_profiles?: PsychProfile | null;
}

interface Campaign {
  id: string;
  name: string;
  origin: string;
  objective: string;
  status: string;
  holdout_pct: number;
  budget_cents: number;
  ltv_usd: number;
  growth_variants?: { count: number }[];
}

interface ConnectorStatus {
  platform: string;
  name: string;
  configured: boolean;
  required_env: string[];
}

const CHANNELS = [
  'internal',
  'x',
  'linkedin',
  'instagram',
  'youtube',
  'email',
  'whatsapp',
  'offline_qr',
];
const BIAS_LABELS: Record<string, string> = {
  framing_loss: 'Loss aversion',
  framing_gain: 'Ganancia',
  social_proof: 'Prueba social',
  anchoring: 'Anclaje',
  zeigarnik: 'Zeigarnik',
  scarcity: 'Escasez',
  authority: 'Autoridad',
  default_onboarding: 'Default',
};

export default function GrowthDashboard() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [profiles, setProfiles] = useState<PsychProfile[]>([]);
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [selected, setSelected] = useState<Campaign | null>(null);
  const [variants, setVariants] = useState<Variant[]>([]);
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showVariant, setShowVariant] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [newCampaign, setNewCampaign] = useState({
    name: '',
    origin: 'dogfooding',
    objective: 'signup',
  });
  const [newVariant, setNewVariant] = useState({
    channel: 'linkedin',
    hook_text: '',
    body_text: '',
    cta_text: '',
    psych_code: '',
  });
  const [newQr, setNewQr] = useState({
    asset_type: 'sticker',
    partner_name: '',
    barter_value_usd: '0',
    location_hint: '',
  });
  const [qrResult, setQrResult] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const api = useCallback(async (path: string, init?: RequestInit) => {
    const res = await authenticatedFetch(`/api/v1/growth${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.success === false) {
      throw new Error(json?.error || `HTTP ${res.status}`);
    }
    return json;
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [camps, profs, status] = await Promise.all([
        api('/campaigns'),
        api('/psych-profiles'),
        api('/status').catch(() => null),
      ]);
      setCampaigns(camps.data || []);
      setProfiles(profs.data || []);
      const plats = status?.connectors?.platforms;
      setConnectors(Array.isArray(plats) ? plats : []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  const openCampaign = useCallback(
    async (c: Campaign) => {
      setSelected(c);
      setReport(null);
      try {
        const [detail, rep] = await Promise.all([
          api(`/campaigns/${c.id}`),
          api(`/report/${c.id}`).catch(() => null),
        ]);
        setVariants(detail.data?.variants || []);
        setReport(rep?.data || null);
      } catch (e: any) {
        setError(e.message);
      }
    },
    [api]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const createCampaign = async () => {
    try {
      await api('/campaigns', { method: 'POST', body: JSON.stringify(newCampaign) });
      setShowCreate(false);
      setNewCampaign({ name: '', origin: 'dogfooding', objective: 'signup' });
      await loadAll();
      setMsg('Campaña creada');
    } catch (e: any) {
      setMsg(`Error: ${e.message}`);
    }
  };

  const createVariant = async () => {
    if (!selected) return;
    try {
      await api(`/campaigns/${selected.id}/variants`, {
        method: 'POST',
        body: JSON.stringify({
          ...newVariant,
          psych_code: newVariant.psych_code || undefined,
        }),
      });
      setShowVariant(false);
      setNewVariant({
        channel: 'linkedin',
        hook_text: '',
        body_text: '',
        cta_text: '',
        psych_code: '',
      });
      await openCampaign(selected);
      setMsg('Variante creada');
    } catch (e: any) {
      setMsg(`Error: ${e.message}`);
    }
  };

  const mintQr = async () => {
    if (!selected) return;
    try {
      const out = await api('/qr', {
        method: 'POST',
        body: JSON.stringify({
          campaign_id: selected.id,
          asset_type: newQr.asset_type,
          partner_name: newQr.partner_name || undefined,
          barter_value_usd: Number(newQr.barter_value_usd) || 0,
          location_hint: newQr.location_hint || undefined,
        }),
      });
      setQrResult(out.data);
      setMsg('QR minteado');
    } catch (e: any) {
      setMsg(`Error QR: ${e.message}`);
    }
  };

  const setStatus = async (status: string) => {
    if (!selected) return;
    try {
      await api(`/campaigns/${selected.id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await loadAll();
      await openCampaign({ ...selected, status });
    } catch (e: any) {
      setMsg(`Error: ${e.message}`);
    }
  };

  const inputCls =
    'w-full rounded-md border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-200 placeholder-slate-500 focus:border-emerald-500/50 focus:outline-none';
  const btnCls =
    'rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-40';

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Dogfood Ads</h1>
          <p className="text-sm text-slate-400">
            Motor de crecimiento programático — campañas, variantes psicológicas, atribución y QR
            offline.
          </p>
        </div>
        <button className={btnCls} onClick={() => setShowCreate((v) => !v)}>
          + Campaña
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}
      {msg && (
        <div className="mb-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          {msg}
        </div>
      )}

      {/* Conectores */}
      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-400">
          Conectores de marketing
        </h2>
        <div className="flex flex-wrap gap-2">
          {connectors.map((c) => (
            <span
              key={c.platform}
              title={c.configured ? 'Configurado' : `Falta: ${c.required_env.join(', ')}`}
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                c.configured ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-slate-500'
              }`}
            >
              {c.name} {c.configured ? '●' : '○'}
            </span>
          ))}
          {!connectors.length && (
            <span className="text-xs text-slate-500">Estado no disponible (sidecar?)</span>
          )}
        </div>
      </section>

      {showCreate && (
        <section className="mb-6 rounded-lg border border-white/10 bg-white/[0.03] p-4">
          <h3 className="mb-3 text-sm font-semibold text-white">Nueva campaña</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <input
              className={inputCls}
              placeholder="Nombre"
              value={newCampaign.name}
              onChange={(e) => setNewCampaign({ ...newCampaign, name: e.target.value })}
            />
            <select
              className={inputCls}
              value={newCampaign.origin}
              onChange={(e) => setNewCampaign({ ...newCampaign, origin: e.target.value })}
            >
              <option value="dogfooding">dogfooding</option>
              <option value="paid">paid</option>
              <option value="partner_barter">partner_barter</option>
              <option value="offline">offline</option>
            </select>
            <select
              className={inputCls}
              value={newCampaign.objective}
              onChange={(e) => setNewCampaign({ ...newCampaign, objective: e.target.value })}
            >
              <option value="signup">signup</option>
              <option value="activation">activation</option>
              <option value="retention">retention</option>
              <option value="referral">referral</option>
            </select>
          </div>
          <button className={`${btnCls} mt-3`} onClick={createCampaign}>
            Crear
          </button>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Lista de campañas */}
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-400">
            Campañas
          </h2>
          {loading ? (
            <p className="text-sm text-slate-500">Cargando…</p>
          ) : campaigns.length === 0 ? (
            <p className="text-sm text-slate-500">Sin campañas todavía.</p>
          ) : (
            <ul className="space-y-2">
              {campaigns.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => openCampaign(c)}
                    className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition ${
                      selected?.id === c.id
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-white/10 bg-white/[0.03] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-200">{c.name}</span>
                      <span className="text-xs text-slate-400">{c.status}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {c.origin} · {c.objective} · {c.growth_variants?.[0]?.count ?? 0} variantes ·
                      holdout {c.holdout_pct}%
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Detalle */}
        <section>
          {!selected ? (
            <p className="text-sm text-slate-500">
              Seleccioná una campaña para ver variantes y métricas.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">{selected.name}</h2>
                <div className="flex gap-1">
                  {['draft', 'active', 'paused'].map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatus(s)}
                      className={`rounded px-2 py-0.5 text-xs ${selected.status === s ? 'bg-emerald-600 text-white' : 'bg-white/5 text-slate-400 hover:bg-white/10'}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button className={btnCls} onClick={() => setShowVariant((v) => !v)}>
                  + Variante
                </button>
                <button className={btnCls} onClick={() => setShowQr((v) => !v)}>
                  + QR asset
                </button>
              </div>

              {showVariant && (
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="grid gap-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        className={inputCls}
                        value={newVariant.channel}
                        onChange={(e) => setNewVariant({ ...newVariant, channel: e.target.value })}
                      >
                        {CHANNELS.map((ch) => (
                          <option key={ch} value={ch}>
                            {ch}
                          </option>
                        ))}
                      </select>
                      <select
                        className={inputCls}
                        value={newVariant.psych_code}
                        onChange={(e) =>
                          setNewVariant({ ...newVariant, psych_code: e.target.value })
                        }
                      >
                        <option value="">sin psych profile</option>
                        {profiles.map((p) => (
                          <option key={p.id} value={p.code}>
                            {p.code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      className={inputCls}
                      placeholder="Hook ( titular )"
                      value={newVariant.hook_text}
                      onChange={(e) => setNewVariant({ ...newVariant, hook_text: e.target.value })}
                    />
                    <textarea
                      className={inputCls}
                      rows={2}
                      placeholder="Body"
                      value={newVariant.body_text}
                      onChange={(e) => setNewVariant({ ...newVariant, body_text: e.target.value })}
                    />
                    <input
                      className={inputCls}
                      placeholder="CTA"
                      value={newVariant.cta_text}
                      onChange={(e) => setNewVariant({ ...newVariant, cta_text: e.target.value })}
                    />
                  </div>
                  <button className={`${btnCls} mt-2`} onClick={createVariant}>
                    Guardar variante
                  </button>
                </div>
              )}

              {showQr && (
                <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      className={inputCls}
                      value={newQr.asset_type}
                      onChange={(e) => setNewQr({ ...newQr, asset_type: e.target.value })}
                    >
                      {['sticker', 'stand', 'flyer', 'partner_barter', 'nfc'].map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <input
                      className={inputCls}
                      placeholder="Partner (opcional)"
                      value={newQr.partner_name}
                      onChange={(e) => setNewQr({ ...newQr, partner_name: e.target.value })}
                    />
                    <input
                      className={inputCls}
                      placeholder="Valor canje USD"
                      value={newQr.barter_value_usd}
                      onChange={(e) => setNewQr({ ...newQr, barter_value_usd: e.target.value })}
                    />
                    <input
                      className={inputCls}
                      placeholder="Ubicación (opcional)"
                      value={newQr.location_hint}
                      onChange={(e) => setNewQr({ ...newQr, location_hint: e.target.value })}
                    />
                  </div>
                  <button className={`${btnCls} mt-2`} onClick={mintQr}>
                    Mintear QR
                  </button>
                  {qrResult && (
                    <div className="mt-2 break-all rounded bg-black/30 p-2 font-mono text-xs text-emerald-300">
                      {qrResult.short_code} → {qrResult.tracking_url}
                    </div>
                  )}
                </div>
              )}

              {/* Variantes */}
              <div>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Variantes
                </h3>
                {variants.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin variantes.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {variants.map((v) => (
                      <li
                        key={v.id}
                        className="rounded border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-300">{v.channel}</span>
                          <span className="text-slate-500">
                            {v.growth_psych_profiles
                              ? BIAS_LABELS[v.growth_psych_profiles.bias_type] ||
                                v.growth_psych_profiles.code
                              : 'sin perfil'}{' '}
                            · w={Number(v.weight_score).toFixed(2)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-400">{v.hook_text}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Reporte */}
              {report && (
                <div>
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Atribución
                  </h3>
                  <pre className="max-h-56 overflow-auto rounded bg-black/30 p-2 text-[11px] text-slate-400">
                    {JSON.stringify(report.funnel_by_variant, null, 1)}
                  </pre>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Holdout conv: {report.holdout?.conversions ?? 0} · Expuesto conv:{' '}
                    {report.holdout?.exposed?.conversions ?? 0} · Canje: ${report.barter_value_usd}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
