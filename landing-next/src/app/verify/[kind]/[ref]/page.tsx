'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

const API_BASE =
  typeof window !== 'undefined'
    ? process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002'
    : 'http://localhost:3002';

interface Attestation {
  anchor_id: string;
  kind: string;
  ref_id: string;
  hash: string;
  payload: Record<string, unknown> | null;
  created_at: number;
  finality: string;
  note: string;
}

interface AnchorResponse {
  kind: string;
  ref_id: string;
  count: number;
  attestations: Attestation[];
}

const KIND_LABELS: Record<string, string> = {
  esg_certificate: 'Certificado ESG',
  esg_report: 'Reporte ESG',
  factcheck_report: 'Reporte FactCheck',
  diploma: 'Diploma',
  carbon_nft: 'NFT de Carbono',
};

export default function VerifyPage() {
  const params = useParams<{ kind: string; ref: string }>();
  const kind = params?.kind ?? '';
  const ref = params?.ref ?? '';

  const [data, setData] = useState<AnchorResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!kind || !ref) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/v1/blockchain-l1/anchor/${encodeURIComponent(kind)}/${encodeURIComponent(ref)}`,
          { cache: 'no-store' }
        );
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body?.error || `HTTP ${res.status}`);
        }
        const json = await res.json();
        if (!cancelled) {
          setData(json);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Error de conexión');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [kind, ref]);

  const latest = data?.attestations?.[0] ?? null;
  const found = (data?.count ?? 0) > 0;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <header className="mb-10">
          <p className="text-xs uppercase tracking-widest text-cyan-400 mb-2">
            Verificación pública · ByeBut Chain L1
          </p>
          <h1 className="text-3xl font-bold tracking-tight">
            {KIND_LABELS[kind] ?? kind}
          </h1>
          <p className="mt-2 text-slate-400 font-mono text-sm break-all">{ref}</p>
        </header>

        {loading && <p className="text-slate-400">Verificando anclaje…</p>}

        {error && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            No se pudo verificar: {error}
          </div>
        )}

        {!loading && !error && data && (
          <>
            <div
              className={`mb-8 rounded-xl border p-5 ${
                found
                  ? 'border-emerald-500/30 bg-emerald-500/10'
                  : 'border-amber-500/30 bg-amber-500/10'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`h-3 w-3 rounded-full ${found ? 'bg-emerald-400' : 'bg-amber-400'}`}
                />
                <span className="font-semibold">
                  {found
                    ? `Anclaje encontrado — ${data.count} registro${data.count === 1 ? '' : 's'}`
                    : 'Sin anclaje registrado para esta referencia'}
                </span>
              </div>
              {!found && (
                <p className="mt-3 text-sm text-slate-400">
                  Este documento puede existir pero no haber sido anclado en la cadena, o la
                  referencia puede ser incorrecta. Verificá el identificador.
                </p>
              )}
            </div>

            {latest && (
              <section className="space-y-6">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
                  <h2 className="text-lg font-semibold mb-4">Anclaje más reciente</h2>
                  <dl className="space-y-3 text-sm">
                    <div className="flex gap-2">
                      <dt className="w-40 shrink-0 text-slate-500">Hash (SHA-256)</dt>
                      <dd className="font-mono text-xs break-all text-cyan-300">
                        {latest.hash}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-40 shrink-0 text-slate-500">Fecha</dt>
                      <dd className="text-slate-300">
                        {new Date(latest.created_at * 1000).toLocaleString('es-UY')}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-40 shrink-0 text-slate-500">Finalidad</dt>
                      <dd className="text-slate-300">{latest.finality}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-40 shrink-0 text-slate-500">Nota</dt>
                      <dd className="text-xs text-slate-400">{latest.note}</dd>
                    </div>
                  </dl>
                </div>

                {latest.payload && (
                  <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6">
                    <h2 className="text-lg font-semibold mb-3">Contenido anclado</h2>
                    <pre className="overflow-x-auto rounded-lg bg-black/40 p-4 text-xs text-slate-300">
                      {JSON.stringify(latest.payload, null, 2)}
                    </pre>
                    <p className="mt-3 text-xs text-slate-500">
                      El hash de arriba es SHA-256 sobre este contenido exacto. Cualquier
                      modificación del documento produciría un hash distinto.
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-6">
                  <h2 className="text-lg font-semibold mb-2">Verificación del hash</h2>
                  <p className="text-sm text-slate-400">
                    Para comprobar la integridad criptográfica, consultá el endpoint público:
                  </p>
                  <code className="mt-2 block break-all rounded bg-black/40 p-3 text-xs text-cyan-300">
                    GET /api/v1/blockchain-l1/anchor/verify/{latest.hash}
                  </code>
                  <p className="mt-3 text-xs text-slate-500">
                    La cadena ByeBut L1 es un ledger (libro contable) verificable de un solo
                    nodo. Esto prueba integridad e inmutabilidad de los datos anclados; la
                    descentralización multi-nodo es un roadmap (planificación futura), no una
                    capacidad actual.
                  </p>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
