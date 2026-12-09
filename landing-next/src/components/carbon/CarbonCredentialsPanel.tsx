'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CreditCard,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

// ─── Tipos (server/services/carbonProviderCredentials.ts) ────────────────────

interface ProviderCredential {
  id: string;
  provider: string;
  label: string;
  status: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

const PROVIDERS = [
  { value: 'verra', label: 'Verra VCS' },
  { value: 'gold_standard', label: 'Gold Standard' },
  { value: 'climatetrade', label: 'ClimateTrade' },
  { value: 'puro_earth', label: 'Puro.earth' },
  { value: 'other', label: 'Otro' },
];

const PROVIDER_LABELS: Record<string, string> = Object.fromEntries(
  PROVIDERS.map((p) => [p.value, p.label])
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

// ─── Panel ───────────────────────────────────────────────────────────────────

export default function CarbonCredentialsPanel({ orgId }: { orgId: string }) {
  const base = `/api/v1/carbon/org/${orgId}/provider-credentials`;

  const [credentials, setCredentials] = useState<ProviderCredential[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [provider, setProvider] = useState('verra');
  const [label, setLabel] = useState('default');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await authenticatedFetch(base);
      if (!res.ok) throw new Error(await apiError(res));
      const json = await res.json();
      setCredentials(Array.isArray(json?.credentials) ? json.credentials : []);
    } catch (e) {
      setCredentials([]);
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las credenciales');
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const res = await authenticatedFetch(base, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          label: label.trim() || 'default',
          api_key: apiKey.trim(),
          api_secret: apiSecret.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error(await apiError(res));
      setFormOpen(false);
      setApiKey('');
      setApiSecret('');
      flash('Credencial guardada (cifrada AES-256-GCM)');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la credencial');
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (cred: ProviderCredential) => {
    if (!window.confirm(`¿Revocar la credencial ${PROVIDER_LABELS[cred.provider] ?? cred.provider} (${cred.label})?`)) return;
    setRevokingId(cred.id);
    setError(null);
    try {
      const res = await authenticatedFetch(`${base}/${cred.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(await apiError(res));
      flash('Credencial revocada');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revocar');
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
            <KeyRound className="h-5 w-5 text-emerald-400" />
            API y credenciales
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Credenciales de registros de carbono y superficies de monetización B2B.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className={btnGhost}>
            <RefreshCw className="h-4 w-4" />
            Actualizar
          </button>
          <button type="button" onClick={() => setFormOpen((v) => !v)} className={btnPrimary}>
            <Plus className="h-4 w-4" />
            Nueva credencial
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

      {/* Credenciales de provider */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Credenciales de registros (Verra, GS, ClimateTrade, Puro.earth)
        </h3>
        <p className="mt-1 text-xs leading-snug text-slate-500">
          Se guardan cifradas con AES-256-GCM y nunca se devuelven por API. Con credenciales
          activas, la búsqueda de créditos del marketplace usa datos live del registry en vez del
          catálogo de referencia.
        </p>

        {formOpen && (
          <form
            onSubmit={save}
            className="mt-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2"
          >
            <div>
              <label className={labelCls} htmlFor="cred-provider">Registry *</label>
              <select
                id="cred-provider"
                className={inputCls}
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
              >
                {PROVIDERS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="cred-label">Etiqueta</label>
              <input
                id="cred-label"
                className={inputCls}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="default"
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="cred-key">API key *</label>
              <input
                id="cred-key"
                className={inputCls}
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                required
              />
            </div>
            <div>
              <label className={labelCls} htmlFor="cred-secret">API secret (opcional)</label>
              <input
                id="cred-secret"
                className={inputCls}
                type="password"
                autoComplete="off"
                value={apiSecret}
                onChange={(e) => setApiSecret(e.target.value)}
              />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <button type="submit" disabled={saving || !apiKey.trim()} className={btnPrimary}>
                {saving ? 'Guardando…' : 'Guardar credencial'}
              </button>
              <button type="button" onClick={() => setFormOpen(false)} className={btnGhost}>
                Cancelar
              </button>
            </div>
          </form>
        )}

        {credentials === null ? (
          <div className="mt-4 h-16 animate-pulse rounded-xl bg-slate-800/60" />
        ) : credentials.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">
            Sin credenciales cargadas — la búsqueda usa el catálogo de referencia.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Registry</th>
                  <th className="py-2 pr-3">Etiqueta</th>
                  <th className="py-2 pr-3">Estado</th>
                  <th className="py-2 pr-3">Actualizada</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {credentials.map((c) => (
                  <tr key={c.id} className="border-b border-slate-800/60 text-slate-300">
                    <td className="py-2 pr-3 font-medium text-white">
                      {PROVIDER_LABELS[c.provider] ?? c.provider}
                    </td>
                    <td className="py-2 pr-3">{c.label}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          c.status === 'active'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-slate-700/50 text-slate-400'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-slate-500">
                      {new Date(c.updated_at).toLocaleDateString('es-AR')}
                    </td>
                    <td className="py-2 text-right">
                      {c.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void revoke(c)}
                          disabled={revokingId === c.id}
                          className="rounded-lg border border-red-500/40 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                        >
                          {revokingId === c.id ? 'Revocando…' : 'Revocar'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Monetización B2B */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <CreditCard className="h-4 w-4 text-emerald-400" />
          Productos y monetización
        </h3>
        <p className="mt-1 text-xs leading-snug text-slate-500">
          La Carbon API expone el reporte Scope 1/2/3 de tu organización a sistemas externos
          (ERP, consultoras, reguladores) con API keys <code>bb_*</code>, metering mensual y
          facturación por uso.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Link
            href="/dashboard/api"
            className="group rounded-xl border border-slate-800 bg-slate-950/60 p-4 transition-colors hover:border-emerald-500/40"
          >
            <div className="flex items-center justify-between">
              <KeyRound className="h-5 w-5 text-emerald-400" />
              <ArrowRight className="h-4 w-4 text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-emerald-400" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white">API keys de la organización</p>
            <p className="mt-1 text-[11px] leading-snug text-slate-500">
              Emití y administrá claves bb_* con cuota mensual — panel completo de API keys.
            </p>
          </Link>
          <Link
            href="/dashboard/carbon/activities"
            className="group rounded-xl border border-slate-800 bg-slate-950/60 p-4 transition-colors hover:border-emerald-500/40"
          >
            <div className="flex items-center justify-between">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
              <ArrowRight className="h-4 w-4 text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-emerald-400" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white">Inventario y atestaciones</p>
            <p className="mt-1 text-[11px] leading-snug text-slate-500">
              Vista dedicada de actividades, EACs, ESRS E1 y atestación del inventario.
            </p>
          </Link>
          <Link
            href="/developers"
            className="group rounded-xl border border-slate-800 bg-slate-950/60 p-4 transition-colors hover:border-emerald-500/40"
          >
            <div className="flex items-center justify-between">
              <BookOpen className="h-5 w-5 text-emerald-400" />
              <ArrowRight className="h-4 w-4 text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-emerald-400" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white">Docs de la Carbon API</p>
            <p className="mt-1 text-[11px] leading-snug text-slate-500">
              Quickstart, referencia de endpoints y casos de uso B2B.
            </p>
          </Link>
          <Link
            href="/pricing"
            className="group rounded-xl border border-slate-800 bg-slate-950/60 p-4 transition-colors hover:border-emerald-500/40"
          >
            <div className="flex items-center justify-between">
              <CreditCard className="h-5 w-5 text-emerald-400" />
              <ArrowRight className="h-4 w-4 text-slate-600 transition-transform group-hover:translate-x-1 group-hover:text-emerald-400" />
            </div>
            <p className="mt-2 text-sm font-semibold text-white">Planes y precios</p>
            <p className="mt-1 text-[11px] leading-snug text-slate-500">
              Carbon API USD 200/mes con 10.000 calls incluidas y overage por uso.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
