'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, ShieldX, Clock, Flame, QrCode, Copy, Check } from 'lucide-react';
import { buildApiUrl } from '@/lib/api';

interface GlyphClaims {
  v: number;
  id: string;
  kind: string;
  scope: string;
  issuer: string;
  iat: number;
  exp: number;
  su: boolean;
  sm?: string;
  ph?: string;
  p?: unknown;
  pr?: string;
  cp?: string;
}

interface VerifyResponse {
  valid: boolean;
  usable?: boolean;
  reason?: string;
  claims?: GlyphClaims;
  consumed?: boolean;
  expired?: boolean;
}

const KIND_LABELS: Record<string, string> = {
  delegation: 'Delegación',
  credential: 'Credencial',
  attestation: 'Atestación',
  payment_auth: 'Autorización de pago',
  presence: 'Presencia física',
};

function decodeGlyph(glyph: string): { ok: boolean; claims?: GlyphClaims; reason?: string } {
  try {
    if (!glyph.startsWith('BYG1.')) return { ok: false, reason: 'bad_prefix' };
    const parts = glyph.split('.');
    if (parts.length !== 3) return { ok: false, reason: 'bad_format' };
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    const json = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const claims = JSON.parse(json) as GlyphClaims;
    return { ok: true, claims };
  } catch {
    return { ok: false, reason: 'decode_error' };
  }
}

async function apiPost<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(buildApiUrl(`/api/v1/glyphs${path}`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export default function GlyphView({ glyph }: { glyph: string }) {
  const decoded = useMemo(() => decodeGlyph(glyph), [glyph]);
  const [verify, setVerify] = useState<VerifyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<unknown | null>(null);
  const [payloadLoading, setPayloadLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const result = await apiPost<VerifyResponse>('/verify', { glyph });
      if (!cancelled) {
        setVerify(result);
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [glyph]);

  const claims = verify?.claims ?? decoded.claims;
  const now = Math.floor(Date.now() / 1000);
  const expired = claims ? claims.exp !== 0 && claims.exp <= now : false;
  const valid = verify?.valid === true;
  const usable = verify?.usable === true;
  const consumed = verify?.consumed === true;

  const loadPayload = async () => {
    setPayloadLoading(true);
    const res = await apiPost<{ payload: unknown; inline: boolean }>('/payload', { glyph });
    setPayload(res?.payload ?? null);
    setPayloadLoading(false);
  };

  const copyGlyph = async () => {
    try {
      await navigator.clipboard.writeText(glyph);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard no disponible */
    }
  };

  const fmtDate = (ts: number) =>
    ts === 0 ? 'sin expiración' : new Date(ts * 1000).toLocaleString('es-UY');

  return (
    <div className="min-h-screen bg-[#070d18] text-white flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#0e2a47] via-[#070d18] to-black">
      <div className="max-w-md w-full bg-[#0d1c2d] border border-[#1b859d]/40 rounded-xl p-8 shadow-[#1b859d]/10">
        <div className="flex items-center gap-2 mb-6">
          <QrCode className="w-5 h-5 text-[#00e599]" />
          <span className="text-xs font-bold tracking-widest uppercase text-[#00e599]">
            BYEGlyph
          </span>
        </div>

        {!decoded.ok ? (
          <div className="text-center py-8">
            <ShieldX className="w-12 h-12 text-red-400 mx-auto mb-4" />
            <h1 className="text-xl font-bold mb-2">Glyph no válido</h1>
            <p className="text-sm text-[#94a3b8]">
              Este código no tiene el formato BYEGlyph esperado.
            </p>
          </div>
        ) : loading ? (
          <div className="text-center py-8 text-[#94a3b8] text-sm">Verificando credencial…</div>
        ) : (
          <>
            <div className="flex items-center gap-3 mb-5">
              {usable ? (
                <ShieldCheck className="w-10 h-10 text-[#00e599]" />
              ) : valid ? (
                <Flame className="w-10 h-10 text-amber-400" />
              ) : (
                <ShieldX className="w-10 h-10 text-red-400" />
              )}
              <div>
                <h1 className="text-xl font-bold">
                  {usable
                    ? 'Credencial válida'
                    : valid
                      ? 'Credencial ya utilizada'
                      : 'Credencial no válida'}
                </h1>
                <p className="text-xs text-[#94a3b8]">
                  {verify?.reason
                    ? `Motivo: ${verify.reason}`
                    : usable
                      ? 'Firma y ventana verificadas'
                      : 'No se pudo verificar'}
                </p>
              </div>
            </div>

            {claims && (
              <div className="bg-[#081524] rounded-2xl p-5 border border-zinc-800 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Tipo</span>
                  <span className="font-semibold">{KIND_LABELS[claims.kind] ?? claims.kind}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-zinc-400">Alcance</span>
                  <span className="font-mono text-xs text-right">{claims.scope}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-zinc-400">Emisor</span>
                  <span className="font-mono text-xs">{claims.issuer}</span>
                </div>
                {claims.sm && (
                  <div className="pt-2 border-t border-zinc-800">
                    <p className="text-zinc-400 text-xs mb-1">Resumen</p>
                    <p className="text-zinc-200">{claims.sm}</p>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-zinc-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Emitido
                  </span>
                  <span className="text-xs">{fmtDate(claims.iat)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Expira</span>
                  <span className={`text-xs ${expired ? 'text-red-400' : ''}`}>
                    {fmtDate(claims.exp)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400 flex items-center gap-1">
                    <Flame className="w-3 h-3" /> Uso único
                  </span>
                  <span className="text-xs">
                    {claims.su ? (consumed ? 'consumido' : 'vigente') : 'reutilizable'}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-zinc-400">ID</span>
                  <span className="font-mono text-xs truncate">{claims.id}</span>
                </div>
              </div>
            )}

            {(claims?.p !== undefined || claims?.pr === 'store') && (
              <button
                onClick={loadPayload}
                disabled={payloadLoading}
                className="mt-4 w-full py-2.5 rounded-lg bg-[#1b859d]/20 border border-[#1b859d]/50 text-[#7dd3fc] text-sm font-semibold hover:bg-[#1b859d]/30 transition disabled:opacity-50"
              >
                {payloadLoading ? 'Cargando…' : 'Ver contenido completo'}
              </button>
            )}
            {payload !== null && (
              <pre className="mt-3 bg-[#081524] border border-zinc-800 rounded-lg p-3 text-xs text-zinc-300 overflow-auto max-h-48">
                {JSON.stringify(payload, null, 2)}
              </pre>
            )}

            <button
              onClick={copyGlyph}
              className="mt-4 w-full py-2 rounded-lg border border-zinc-700 text-zinc-300 text-xs flex items-center justify-center gap-2 hover:border-zinc-500 transition"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#00e599]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'Copiado' : 'Copiar código'}
            </button>
          </>
        )}

        <p className="mt-6 text-center text-[10px] text-zinc-600">
          BYEGlyph · credencial verificable densa · ByeBut
        </p>
      </div>
    </div>
  );
}
