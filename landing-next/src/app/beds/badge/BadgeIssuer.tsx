'use client';

import { useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { badgeHtmlSnippet, bedsVerifyUrl, BADGE_VARIANTS } from './badgeData';
import { CopyButton } from './CopyButton';

interface BadgeIssueResult {
  kind: string;
  ref_id: string;
  verify_url: string;
  verify_absolute_url: string;
  badge_status: 'measured' | 'mixed' | 'estimated';
  methodology: { status: string; measured_sessions: number; estimated_sessions: number };
  stats: {
    devices_reporting: number;
    sessions: number;
    kwh_avoided: number;
    co2_g_avoided: number;
    period: { type: string; sessions_from: string | null; sessions_to: string | null };
  };
  attestation: { anchored: boolean; anchor_id: string | null; hash: string | null };
  accreditation: { accredited: boolean; verification_type: string; program_status: string };
}

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  measured: {
    label: 'Medido — watts reportados por el agente',
    className: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  },
  mixed: {
    label: 'Mixto — parte medido, parte estimado',
    className: 'border-emerald-500/30 bg-emerald-500/10 text-amber-300',
  },
  estimated: {
    label: 'Estimado — sin watts medidos del agente',
    className: 'border-sky-400/30 bg-sky-400/10 text-sky-300',
  },
};

/**
 * Emisor del badge BEDS-2026: llama POST /api/v1/smart-tv/beds/badge con el
 * orgId de una organización con sesiones BEDS y muestra el ref del snapshot
 * auto-atestiguado y su snippet HTML.
 */
export function BadgeIssuer({ publicBaseUrl }: { publicBaseUrl: string }) {
  const [orgId, setOrgId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [result, setResult] = useState<BadgeIssueResult | null>(null);

  const handleIssue = async () => {
    const id = orgId.trim();
    if (!id || loading) return;
    setLoading(true);
    setError(null);
    setNeedsAuth(false);
    setResult(null);
    try {
      const res = await authenticatedFetch('/api/smart-tv/beds/badge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orgId: id }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: BadgeIssueResult;
        error?: string;
        message?: string;
      };
      if (res.status === 401) {
        setNeedsAuth(true);
        return;
      }
      if (!res.ok || !json.data) {
        setError(json.message || json.error || `Error ${res.status}`);
        return;
      }
      setResult(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de conexión');
    } finally {
      setLoading(false);
    }
  };

  const darkSvg = BADGE_VARIANTS.find((v) => v.id === 'dark')?.svg ?? '';
  const embedUrl = result?.verify_absolute_url || bedsVerifyUrl('beds-ORG_ID', publicBaseUrl);
  const embedHtml = badgeHtmlSnippet(darkSvg, embedUrl);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-left">
      <h3 className="text-base font-semibold text-zinc-100">Emití un badge para un snapshot</h3>
      <p className="mt-1 text-xs leading-relaxed text-zinc-500">
        El badge se genera a partir de sesiones BEDS registradas para tu flota (agente TV / DOOH).
        La metodología puede ser medida, estimada o mixta; el registro no certifica los datos.
      </p>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input
          type="text"
          value={orgId}
          onChange={(e) => setOrgId(e.target.value)}
          placeholder="orgId de tu organización (UUID)"
          className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500/50 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleIssue}
          disabled={loading || !orgId.trim()}
          className="rounded-lg bg-emerald-500 px-5 py-2 text-sm font-semibold text-[#09090b] transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? 'Emitiendo…' : 'Emitir badge'}
        </button>
      </div>

      {needsAuth && (
        <p className="mt-3 text-sm text-amber-300">
          Necesitás iniciar sesión con una cuenta miembro de la organización.{' '}
          <button
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('byebut:open-auth', { detail: { mode: 'login' } })
              )
            }
            className="underline hover:text-amber-200 cursor-pointer"
          >
            Iniciar sesión
          </button>
        </p>
      )}
      {error && (
        <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-5 space-y-4 border-t border-white/10 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                STATUS_LABEL[result.badge_status]?.className ?? ''
              }`}
            >
              {STATUS_LABEL[result.badge_status]?.label ?? result.badge_status}
            </span>
            <span className="rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-400">
              {result.attestation.anchored
                ? `Anclado en L1 · ${result.attestation.hash?.slice(0, 12)}…`
                : 'Sin anclaje (servicio de anclaje no disponible)'}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-zinc-500">Dispositivos</dt>
              <dd className="font-semibold text-zinc-200">{result.stats.devices_reporting}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-zinc-500">Sesiones</dt>
              <dd className="font-semibold text-zinc-200">{result.stats.sessions}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-zinc-500">kWh calculados</dt>
              <dd className="font-semibold text-zinc-200">{result.stats.kwh_avoided}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-zinc-500">CO₂ calculado</dt>
              <dd className="font-semibold text-zinc-200">{result.stats.co2_g_avoided} g</dd>
            </div>
          </dl>

          <div>
            <p className="text-xs font-medium text-zinc-400">URL pública del snapshot</p>
            <a
              href={result.verify_url}
              className="mt-1 block break-all rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 font-mono text-xs text-cyan-300 hover:bg-emerald-500/10"
            >
              {result.verify_absolute_url}
            </a>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-400">Snippet HTML para tu sitio</p>
              <CopyButton text={embedHtml} label="Copiar HTML" />
            </div>
            <pre className="mt-2 max-h-40 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 text-[10px] leading-relaxed text-zinc-400">
              {embedHtml}
            </pre>
          </div>

          <p className="text-[11px] leading-relaxed text-zinc-600">
            Auto-atestación del piloto BEDS-2026 (beta): el hash permite identificar el snapshot
            registrado. No demuestra la exactitud de los datos ni es una certificación formal o
            auditoría acreditada.
          </p>
        </div>
      )}
    </div>
  );
}
