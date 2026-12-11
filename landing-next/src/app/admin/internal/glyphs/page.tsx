'use client';

import { useState } from 'react';
import { request } from '@/lib/api';
import { QrCode, Copy, Check, ShieldCheck, RefreshCw, Flame } from 'lucide-react';
import QRCode from 'qrcode';

type GlyphKind = 'delegation' | 'credential' | 'attestation' | 'payment_auth' | 'presence';

const KINDS: { value: GlyphKind; label: string }[] = [
  { value: 'delegation', label: 'Delegación (swarm, single-use)' },
  { value: 'credential', label: 'Credencial (reusable)' },
  { value: 'attestation', label: 'Atestación' },
  { value: 'payment_auth', label: 'Autorización de pago' },
  { value: 'presence', label: 'Presencia física' },
];

interface IssuedGlyph {
  glyph: string;
  claims: { id: string; kind: string; scope: string; iat: number; exp: number; su: boolean };
}

export default function GlyphsAdminPage() {
  const [kind, setKind] = useState<GlyphKind>('delegation');
  const [scope, setScope] = useState('subagents:execute');
  const [summary, setSummary] = useState('');
  const [ttl, setTtl] = useState('900');
  const [singleUse, setSingleUse] = useState(true);
  const [payload, setPayload] = useState('');
  const [issued, setIssued] = useState<IssuedGlyph | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [rotating, setRotating] = useState<IssuedGlyph | null>(null);
  const [rotatingWindow, setRotatingWindow] = useState<{ start: number; end: number } | null>(null);
  const [rotScope, setRotScope] = useState('device:checkin');
  const [rotWindow, setRotWindow] = useState('30');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const renderQr = async (glyph: string) => {
    try {
      setQrUrl(await QRCode.toDataURL(glyph, { margin: 1, width: 220 }));
    } catch {
      setQrUrl(null);
    }
  };

  const issue = async () => {
    setBusy(true);
    setError(null);
    try {
      let parsedPayload: unknown = undefined;
      if (payload.trim()) {
        parsedPayload = JSON.parse(payload);
      }
      const res = await request<{ glyph: string; claims: IssuedGlyph['claims'] }>(
        'POST',
        '/api/v1/glyphs/issue',
        {
          kind,
          scope,
          summary: summary || undefined,
          ttl_seconds: Number(ttl) || undefined,
          single_use: singleUse,
          payload: parsedPayload,
        }
      );
      if (res.error || !res.data) {
        setError(res.error || 'Error al emitir');
        return;
      }
      setIssued(res.data as IssuedGlyph);
      await renderQr(res.data.glyph);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const fetchRotating = async () => {
    setBusy(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ scope: rotScope, window: rotWindow, kind: 'credential' });
      const res = await request<{
        glyph: string;
        claims: IssuedGlyph['claims'];
        window_start: number;
        window_end: number;
      }>('GET', `/api/v1/glyphs/rotating/current?${qs.toString()}`);
      if (res.error || !res.data) {
        setError(res.error || 'Error al emitir rotatorio');
        return;
      }
      setRotating(res.data as IssuedGlyph);
      setRotatingWindow({ start: res.data.window_start, end: res.data.window_end });
      await renderQr(res.data.glyph);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* noop */
    }
  };

  const activeGlyph = issued?.glyph ?? rotating?.glyph ?? null;
  const activeClaims = issued?.claims ?? rotating?.claims ?? null;

  return (
    <div className="min-h-screen bg-[#0B0F19] p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <QrCode className="w-6 h-6 text-emerald-400" />
          <div>
            <h1 className="text-xl font-bold text-white">BYEGlyph — Emisor interno</h1>
            <p className="text-xs text-slate-400">
              Credenciales visuales densas firmadas Ed25519 · spec en docs/GLYPH_PROTOCOL.md
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="grid md:grid-cols-2 gap-6">
          {/* Emisión manual */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-200">Emitir glifo</h2>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Tipo</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as GlyphKind)}
                className="w-full rounded-lg bg-[#111827] border border-white/10 px-3 py-2 text-sm text-white"
              >
                {KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Scope</label>
              <input
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className="w-full rounded-lg bg-[#111827] border border-white/10 px-3 py-2 text-sm text-white font-mono"
                placeholder="subagents:execute"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Resumen (capa 1)</label>
              <input
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full rounded-lg bg-[#111827] border border-white/10 px-3 py-2 text-sm text-white"
                placeholder="qué autoriza este glifo"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">TTL (seg, 0=∞)</label>
                <input
                  value={ttl}
                  onChange={(e) => setTtl(e.target.value)}
                  className="w-full rounded-lg bg-[#111827] border border-white/10 px-3 py-2 text-sm text-white font-mono"
                />
              </div>
              <label className="flex items-end gap-2 pb-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={singleUse}
                  onChange={(e) => setSingleUse(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span className="flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-orange-400" /> single-use
                </span>
              </label>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Payload JSON (opcional — inline ≤384B o remoto)
              </label>
              <textarea
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                rows={3}
                className="w-full rounded-lg bg-[#111827] border border-white/10 px-3 py-2 text-xs text-white font-mono"
                placeholder='{"task_id":"..."}'
              />
            </div>
            <button
              onClick={issue}
              disabled={busy}
              className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 py-2 text-sm font-semibold text-white transition"
            >
              {busy ? 'Emitiendo…' : 'Emitir glyph'}
            </button>
          </div>

          {/* Rotación */}
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-200">Glifo rotatorio (ventana)</h2>
            <p className="text-xs text-slate-500">
              Válido solo durante la ventana actual — TOTP asimétrico con cadena cp.
            </p>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Scope</label>
              <input
                value={rotScope}
                onChange={(e) => setRotScope(e.target.value)}
                className="w-full rounded-lg bg-[#111827] border border-white/10 px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Ventana (seg)</label>
              <input
                value={rotWindow}
                onChange={(e) => setRotWindow(e.target.value)}
                className="w-full rounded-lg bg-[#111827] border border-white/10 px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <button
              onClick={fetchRotating}
              disabled={busy}
              className="w-full rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-50 py-2 text-sm font-semibold text-white transition flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> {busy ? 'Emitiendo…' : 'Emitir ventana actual'}
            </button>
            {rotatingWindow && (
              <p className="text-xs text-slate-500 font-mono">
                ventana {new Date(rotatingWindow.start * 1000).toLocaleTimeString()} →{' '}
                {new Date(rotatingWindow.end * 1000).toLocaleTimeString()}
              </p>
            )}
          </div>
        </div>

        {/* Resultado */}
        {activeGlyph && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-200">Glyph emitido</h2>
            </div>
            {activeClaims && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">id</span>
                  <p className="font-mono text-slate-300 truncate">{activeClaims.id}</p>
                </div>
                <div>
                  <span className="text-slate-500">kind</span>
                  <p className="text-slate-300">{activeClaims.kind}</p>
                </div>
                <div>
                  <span className="text-slate-500">expira</span>
                  <p className="text-slate-300">
                    {activeClaims.exp === 0
                      ? '∞'
                      : new Date(activeClaims.exp * 1000).toLocaleTimeString()}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">single-use</span>
                  <p className="text-slate-300">{activeClaims.su ? 'sí' : 'no'}</p>
                </div>
              </div>
            )}
            <div className="flex flex-col md:flex-row gap-5 items-start">
              {qrUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrUrl} alt="QR del glyph" className="rounded-lg bg-white p-2" />
              )}
              <div className="flex-1 space-y-2 min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">
                  String compacto ({activeGlyph.length} chars)
                </p>
                <div className="flex gap-2">
                  <code className="flex-1 rounded-lg bg-black/40 border border-white/10 px-3 py-2 text-xs text-emerald-300 font-mono break-all">
                    {activeGlyph}
                  </code>
                  <button
                    onClick={() => copy(activeGlyph)}
                    className="rounded-lg border border-white/15 px-3 text-slate-300 hover:border-emerald-400/50 hover:text-emerald-300 transition"
                    title="Copiar"
                  >
                    {copied ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  Resolución pública:{' '}
                  <a
                    href={`/g/${encodeURIComponent(activeGlyph)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    /g/…
                  </a>
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
