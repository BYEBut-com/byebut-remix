'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, BadgeCheck, BadgeX, Loader2, ArrowLeft, ExternalLink } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

// ============================================================
// /bench/verify/[runId] — verificación pública de runs certificados
// Sin auth: GET /api/v1/bench/verify/:run_id devuelve el run completo
// (solo runs de POST /certified). Esta página recomputa los hashes
// en el browser (Web Crypto) — verificación real, no cosmética.
// ============================================================

const BENCH_VERIFY_URL = '/api/v1/bench/verify';

/** Réplica exacta de benchCanonicalJson (server/services/benchRunner.ts). */
function canonicalJson(value: unknown): string {
  const sortValue = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sortValue);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .filter(([, val]) => val !== undefined)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => [k, sortValue(val)])
      );
    }
    return v;
  };
  return JSON.stringify(sortValue(value));
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface VerifyResult {
  report_hash_ok: boolean | null;
  commitment_ok: boolean | null;
  recomputed_report_hash?: string;
  recomputed_commitment?: string;
}

export default function BenchVerifyPage() {
  const params = useParams<{ runId: string }>();
  const runId = params?.runId ?? '';
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [verif, setVerif] = useState<VerifyResult>({
    report_hash_ok: null,
    commitment_ok: null,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(buildApiUrl(`${BENCH_VERIFY_URL}/${runId}`));
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(json?.message ?? `Error ${res.status}`);
        } else {
          setData(json);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudo cargar el run');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [runId]);

  const run = data?.run;
  const cert = run?.certificate;

  useEffect(() => {
    if (!run || !cert) return;
    let cancelled = false;
    (async () => {
      const out: VerifyResult = { report_hash_ok: null, commitment_ok: null };
      try {
        const payload = {
          score: run.score ?? null,
          score_breakdown: run.score_breakdown ?? null,
          aggregates: run.aggregates,
          items: run.items,
        };
        out.recomputed_report_hash = await sha256Hex(canonicalJson(payload));
        out.report_hash_ok = cert.report_hash
          ? out.recomputed_report_hash === cert.report_hash
          : null;
      } catch {
        out.report_hash_ok = null;
      }
      try {
        if (cert.beacon_output) {
          const secret = `${run.run_id}:${cert.params_hash}`;
          const input = `${secret}|${cert.beacon_output}|bench-cert:${run.run_id}`;
          out.recomputed_commitment = await sha256Hex(input);
          out.commitment_ok = out.recomputed_commitment === cert.commitment;
        }
      } catch {
        out.commitment_ok = null;
      }
      if (!cancelled) setVerif(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [run, cert]);

  const allOk = useMemo(
    () => verif.report_hash_ok === true && verif.commitment_ok !== false,
    [verif]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B0F19] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-violet-400 animate-spin" />
      </div>
    );
  }

  if (error || !run) {
    return (
      <div className="min-h-screen bg-[#0B0F19] flex items-center justify-center px-6">
        <Card className="bg-white/5 border-white/10 max-w-lg w-full">
          <CardContent className="pt-8 text-center">
            <BadgeX className="w-10 h-10 text-red-400 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-white mb-2">Certificado no verificable</h1>
            <p className="text-white/60 text-sm mb-6">{error ?? 'Run no encontrado.'}</p>
            <p className="text-white/40 text-xs mb-6">
              Solo los runs emitidos con POST /api/v1/bench/certified son verificables públicamente.
              Los runs normales son privados de la organización.
            </p>
            <Link href="/bench">
              <Button className="bg-violet-500 hover:bg-violet-600 text-white">
                <ArrowLeft className="w-4 h-4 mr-2" /> Volver a Bench
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const score = run.score;
  const breakdown = run.score_breakdown ?? {};

  return (
    <div className="min-h-screen bg-[#0B0F19] py-12 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="mb-8">
          <Link
            href="/bench"
            className="text-white/50 hover:text-white text-sm inline-flex items-center gap-1 mb-4"
          >
            <ArrowLeft className="w-4 h-4" /> ByeBut Bench
          </Link>
          <div className="flex items-center gap-3 mb-2">
            <ShieldCheck className="w-8 h-8 text-violet-400" />
            <h1 className="text-3xl font-black text-white">Certificado de benchmark</h1>
          </div>
          <p className="text-white/60 text-sm">
            Run <code className="text-violet-300">{run.run_id}</code> · suite{' '}
            <code className="text-violet-300">{run.suite}</code> ({run.suite_version}) ·{' '}
            {run.status}
          </p>
        </div>

        {/* Veredicto */}
        <Card
          className={`mb-6 ${allOk ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-amber-500/10 border-amber-500/30'}`}
        >
          <CardContent className="pt-6 flex items-center gap-4">
            {allOk ? (
              <BadgeCheck className="w-10 h-10 text-emerald-400 shrink-0" />
            ) : (
              <BadgeX className="w-10 h-10 text-amber-400 shrink-0" />
            )}
            <div>
              <p className="text-white font-bold text-lg">
                {allOk
                  ? 'Certificado verificado — hashes recomputados en este browser'
                  : 'Verificación incompleta o fallida'}
              </p>
              <p className="text-white/60 text-sm">
                report_hash:{' '}
                <span className={verif.report_hash_ok ? 'text-emerald-400' : 'text-amber-400'}>
                  {verif.report_hash_ok === null
                    ? 'sin reporte'
                    : verif.report_hash_ok
                      ? 'OK'
                      : 'NO COINCIDE'}
                </span>
                {' · '}commitment:{' '}
                <span className={verif.commitment_ok ? 'text-emerald-400' : 'text-amber-400'}>
                  {verif.commitment_ok === null
                    ? 'sin beacon_output'
                    : verif.commitment_ok
                      ? 'OK'
                      : 'NO COINCIDE'}
                </span>
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Score */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <Card className="bg-white/5 border-white/10">
            <CardContent className="pt-6 text-center">
              <p className="text-5xl font-black text-white">{score ?? '—'}</p>
              <p className="text-white/50 text-sm mt-1">score / 100</p>
            </CardContent>
          </Card>
          <Card className="bg-white/5 border-white/10 md:col-span-2">
            <CardContent className="pt-6">
              <p className="text-white/50 text-xs uppercase tracking-wide mb-3">Score breakdown</p>
              <div className="space-y-2">
                {Object.entries(breakdown).map(([k, v]: [string, any]) => (
                  <div key={k} className="flex justify-between text-sm">
                    <span className="text-white/70">
                      {k} <span className="text-white/40">(peso {v.weight})</span>
                    </span>
                    <span className="text-violet-300 font-mono">
                      {v.score} — {v.detail}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Certificado */}
        <Card className="bg-white/5 border-white/10 mb-6">
          <CardHeader>
            <CardTitle className="text-white text-lg">
              Commit-reveal (esquema {cert.scheme})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <HashRow label="commitment_id" value={cert.commitment_id} />
            <HashRow label="commitment" value={cert.commitment} />
            <HashRow label="params_hash" value={cert.params_hash} />
            <HashRow
              label="report_hash"
              value={cert.report_hash ?? 'pendiente (run en curso o fallido)'}
            />
            <HashRow
              label="beacon"
              value={`${cert.beacon_source}${cert.beacon_pulse_id ? ` · pulse ${cert.beacon_pulse_id}` : ''}`}
            />
            <HashRow
              label="beacon_output"
              value={cert.beacon_output ?? 'no publicado (run anterior al campo)'}
            />
            <HashRow label="committed_at" value={cert.committed_at} />
            <p className="text-white/40 text-xs pt-2">
              El commitment se registró en el beacon de entropía ANTES de ejecutar el run (timestamp{' '}
              {cert.committed_at}). Cualquiera puede recomputar ambos hashes con la receta de GET
              /api/v1/bench/verify/:run_id — esta página ya lo hizo.
            </p>
          </CardContent>
        </Card>

        {/* Target + agregados */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <Card className="bg-white/5 border-white/10">
            <CardContent className="pt-6">
              <p className="text-white/50 text-xs uppercase tracking-wide mb-2">Target</p>
              <pre className="text-xs text-white/70 overflow-x-auto">
                {JSON.stringify(run.target, null, 2)}
              </pre>
            </CardContent>
          </Card>
          <Card className="bg-white/5 border-white/10">
            <CardContent className="pt-6">
              <p className="text-white/50 text-xs uppercase tracking-wide mb-2">Agregados</p>
              <pre className="text-xs text-white/70 overflow-x-auto">
                {JSON.stringify(run.aggregates, null, 2)}
              </pre>
            </CardContent>
          </Card>
        </div>

        <p className="text-white/40 text-xs text-center">
          Emitido por ByeBut Bench · esquema commit-reveal-v1 ·{' '}
          <Link
            href="/developers"
            className="text-violet-300 hover:underline inline-flex items-center gap-1"
          >
            Documentación de la API <ExternalLink className="w-3 h-3" />
          </Link>
        </p>
      </div>
    </div>
  );
}

function HashRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-1">
      <span className="text-white/50 font-mono text-xs w-32 shrink-0">{label}</span>
      <code className="text-violet-200 text-xs break-all">{value}</code>
    </div>
  );
}
