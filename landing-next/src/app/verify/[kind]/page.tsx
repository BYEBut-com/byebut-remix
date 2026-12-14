'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import QRCode from 'qrcode';
import { Header } from '@/components/sections/Header';
import { ShieldCheck, ShieldAlert, ShieldX, Loader2, ExternalLink, Landmark } from 'lucide-react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? '';

interface TrustInfo {
  tier?: number;
  reasons?: string[];
  [k: string]: unknown;
}

interface VerifyResponse {
  status: string;
  found: boolean;
  hash: string;
  canonical_hash?: string | null;
  anchor_hash?: string | null;
  verification?: {
    local_record?: boolean;
    anchor_valid?: boolean;
    certificate_status?: string;
    trust?: TrustInfo;
    finality?: string;
    note?: string;
  };
  certificate?: {
    certificate_id?: string;
    canonical_hash?: string;
    status?: string;
    status_detail?: { status?: string; reason?: string | null; changed_at?: string } | null;
    valid_from?: string | null;
    valid_until?: string | null;
    anchored?: boolean;
    created_at?: string;
    envelope?: {
      id?: string;
      issued_at?: string;
      valid_from?: string;
      valid_until?: string;
      subject?: Record<string, unknown>;
      measurement?: { verdict?: string; decision_rule?: string };
      issuer?: { did?: string; legal_name?: string; role?: string };
      domain_pack?: string;
      note?: string;
    };
  } | null;
}

const TIER_LABELS: Record<number, { label: string; cls: string }> = {
  3: {
    label: 'Nivel 3 — laboratorio acreditado MLA',
    cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  },
  2: {
    label: 'Nivel 2 — acreditación nacional válida',
    cls: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300',
  },
  1: {
    label: 'Nivel 1 — emisor registrado',
    cls: 'border-amber-500/30 bg-amber-500/5 text-amber-300',
  },
  0: {
    label: 'Nivel 0 — emisor no reconocido',
    cls: 'border-red-500/30 bg-red-500/5 text-red-300',
  },
};

const VERDICT_LABELS: Record<string, string> = {
  conforme: 'Conforme',
  conforme_con_observaciones: 'Conforme con observaciones',
  no_conforme: 'No conforme',
  no_evaluable: 'No evaluable',
};

const CERT_STATUS_LABELS: Record<string, string> = {
  issued: 'Emitido',
  active: 'Vigente',
  revoked: 'Revocado',
  superseded: 'Reemplazado',
  expired: 'Vencido',
};

export default function VerifyHashPage() {
  const params = useParams<{ kind: string }>();
  const hash = params?.kind ?? '';

  const [data, setData] = useState<VerifyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!hash) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/v1/metrology/verify/${encodeURIComponent(hash)}`, {
          cache: 'no-store',
        });
        const json = await res.json().catch(() => ({}));
        if (!cancelled) {
          setData(json);
          setError(res.ok ? null : json?.error || `HTTP ${res.status}`);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Error de conexión');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hash]);

  useEffect(() => {
    if (typeof window === 'undefined' || !data?.found) return;
    QRCode.toDataURL(window.location.href, { margin: 1, width: 180 })
      .then(setQrUrl)
      .catch(() => setQrUrl(null));
  }, [data?.found, hash]);

  const v = data?.verification;
  const cert = data?.certificate ?? null;
  const envelope = cert?.envelope ?? null;
  const found = data?.found === true;
  const anchorValid = v?.anchor_valid === true;
  const certStatus = v?.certificate_status ?? cert?.status ?? 'unknown';
  const statusBad = certStatus === 'revoked' || certStatus === 'superseded';
  const tier = typeof v?.trust?.tier === 'number' ? v.trust.tier : null;
  const tierInfo = tier !== null ? (TIER_LABELS[tier] ?? TIER_LABELS[0]) : null;
  const verdict = envelope?.measurement?.verdict;
  const subject = (envelope?.subject ?? {}) as Record<string, unknown>;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <Header />
      <div className="max-w-3xl mx-auto px-6 py-12">
        <header className="mb-10">
          <p className="text-xs uppercase tracking-widest text-emerald-400 mb-2">
            Verificación pública · Certificado de calibración
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Verificar certificado</h1>
          <p className="mt-2 font-mono text-sm break-all text-zinc-500">{hash}</p>
        </header>

        {loading && (
          <div className="flex items-center gap-3 text-zinc-400">
            <Loader2 className="animate-spin" size={18} /> Verificando…
          </div>
        )}

        {error && !loading && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            No se pudo verificar: {error}
          </div>
        )}

        {!loading && !error && data && !found && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
            <div className="flex items-center gap-3">
              <ShieldX className="text-zinc-500" size={22} />
              <span className="font-semibold">Certificado no encontrado</span>
            </div>
            <p className="mt-3 text-sm text-zinc-400">
              No existe ningún certificado de calibración con este hash en el registro ByeBut ni
              anclaje válido en la cadena. Verificá que el identificador esté completo — el hash
              tiene 64 caracteres hexadecimales.
            </p>
          </div>
        )}

        {!loading && !error && found && (
          <div className="space-y-6">
            {/* Veredicto principal */}
            <div
              className={`rounded-xl border p-5 ${
                statusBad
                  ? 'border-red-500/30 bg-red-500/10'
                  : anchorValid
                    ? 'border-emerald-500/30 bg-emerald-500/10'
                    : 'border-amber-500/30 bg-amber-500/10'
              }`}
            >
              <div className="flex items-center gap-3">
                {statusBad ? (
                  <ShieldX className="text-red-400" size={24} />
                ) : anchorValid ? (
                  <ShieldCheck className="text-emerald-400" size={24} />
                ) : (
                  <ShieldAlert className="text-amber-400" size={24} />
                )}
                <div>
                  <span className="font-semibold">
                    {statusBad
                      ? `Certificado ${CERT_STATUS_LABELS[certStatus] ?? certStatus}`
                      : anchorValid
                        ? 'Certificado verificado'
                        : 'Registro local encontrado — anclaje no confirmado'}
                  </span>
                  {verdict && (
                    <p className="text-sm text-zinc-300 mt-0.5">
                      Veredicto de calibración:{' '}
                      <strong>{VERDICT_LABELS[verdict] ?? verdict}</strong>
                    </p>
                  )}
                </div>
              </div>
              {cert?.status_detail?.reason && (
                <p className="mt-3 text-sm text-red-300/90">Motivo: {cert.status_detail.reason}</p>
              )}
            </div>

            {/* Emisor / confianza */}
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Landmark size={18} className="text-emerald-400" /> Emisor y nivel de confianza
              </h2>
              <dl className="space-y-3 text-sm">
                <div className="flex gap-2">
                  <dt className="w-44 shrink-0 text-zinc-500">Emisor</dt>
                  <dd className="text-zinc-200">
                    {envelope?.issuer?.legal_name ?? '—'}
                    {envelope?.issuer?.did && (
                      <span className="block font-mono text-xs text-zinc-500 break-all">
                        {envelope.issuer.did}
                      </span>
                    )}
                  </dd>
                </div>
                {tierInfo && (
                  <div className="flex gap-2">
                    <dt className="w-44 shrink-0 text-zinc-500">Confianza</dt>
                    <dd>
                      <span
                        className={`inline-block rounded-full border px-3 py-0.5 text-xs font-medium ${tierInfo.cls}`}
                      >
                        {tierInfo.label}
                      </span>
                      {v?.trust?.reasons && v.trust.reasons.length > 0 && (
                        <span className="ml-2 text-xs text-zinc-500">
                          {v.trust.reasons.join(', ')}
                        </span>
                      )}
                    </dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="w-44 shrink-0 text-zinc-500">Estado</dt>
                  <dd className="text-zinc-300">{CERT_STATUS_LABELS[certStatus] ?? certStatus}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-44 shrink-0 text-zinc-500">Vigencia</dt>
                  <dd className="text-zinc-300">
                    {cert?.valid_from ?? envelope?.valid_from ?? '—'} →{' '}
                    {cert?.valid_until ?? envelope?.valid_until ?? '—'}
                  </dd>
                </div>
              </dl>
            </section>

            {/* Instrumento */}
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
              <h2 className="text-lg font-semibold mb-4">Instrumento</h2>
              <dl className="space-y-3 text-sm">
                <div className="flex gap-2">
                  <dt className="w-44 shrink-0 text-zinc-500">Referencia</dt>
                  <dd className="font-mono text-xs text-cyan-300 break-all">
                    {String(subject.ref ?? '—')}
                  </dd>
                </div>
                {subject.serial != null && (
                  <div className="flex gap-2">
                    <dt className="w-44 shrink-0 text-zinc-500">Nº de serie</dt>
                    <dd className="text-zinc-300">{String(subject.serial)}</dd>
                  </div>
                )}
                {subject.description != null && (
                  <div className="flex gap-2">
                    <dt className="w-44 shrink-0 text-zinc-500">Descripción</dt>
                    <dd className="text-zinc-300">{String(subject.description)}</dd>
                  </div>
                )}
                {subject.instrument_class != null && (
                  <div className="flex gap-2">
                    <dt className="w-44 shrink-0 text-zinc-500">Clase</dt>
                    <dd className="text-zinc-300">{String(subject.instrument_class)}</dd>
                  </div>
                )}
              </dl>
            </section>

            {/* Prueba criptográfica + QR */}
            <section className="rounded-xl border border-white/10 bg-white/[0.02] p-6">
              <h2 className="text-lg font-semibold mb-3">Prueba de integridad</h2>
              <dl className="space-y-3 text-sm">
                <div className="flex gap-2">
                  <dt className="w-44 shrink-0 text-zinc-500">Hash canónico</dt>
                  <dd className="font-mono text-xs break-all text-cyan-300">
                    {data.canonical_hash ?? hash}
                  </dd>
                </div>
                {data.anchor_hash && (
                  <div className="flex gap-2">
                    <dt className="w-44 shrink-0 text-zinc-500">Hash de anclaje</dt>
                    <dd className="font-mono text-xs break-all text-cyan-300">
                      {data.anchor_hash}
                    </dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="w-44 shrink-0 text-zinc-500">Anclaje L1</dt>
                  <dd className="text-zinc-300">
                    {anchorValid
                      ? 'Válido'
                      : v?.anchor_valid === false
                        ? 'No encontrado'
                        : 'No verificado'}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-col sm:flex-row gap-5 items-start">
                {qrUrl && (
                  <div className="rounded-lg bg-white p-2 shrink-0">
                    <img src={qrUrl} alt="QR de verificación" width={140} height={140} />
                  </div>
                )}
                <div className="text-sm text-zinc-400 space-y-2">
                  <p>
                    El QR apunta a esta misma página de verificación. El hash es SHA-256 sobre el
                    contenido exacto del certificado: cualquier modificación produce un hash
                    distinto.
                  </p>
                  {data.canonical_hash && (
                    <a
                      href={`/verify/calibration_certificate/${encodeURIComponent(data.canonical_hash)}`}
                      className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 text-xs"
                    >
                      Ver anclaje bruto en la cadena <ExternalLink size={12} />
                    </a>
                  )}
                  <p className="text-xs text-zinc-500">
                    {v?.note ??
                      'La cadena ByeBut L1 es un ledger (libro contable) verificable de un solo nodo: prueba integridad e inmutabilidad de los datos anclados.'}
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
