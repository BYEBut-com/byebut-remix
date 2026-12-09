'use client';

/**
 * ResponsibleGamingPanel — límites de juego responsable del jugador.
 *
 * Consume /api/v1/casino-limits (GET/PUT) — persistencia real en
 * `casino_responsible_limits` (user-scoped, RLS auth.uid()). El backend
 * además bloquea plays reales vía isResponsibleGamingBlocked() en
 * game_dev.ts cuando hay self-exclusion/cool-off activo.
 *
 * Requiere sesión: sin JWT el endpoint devuelve 401 y el panel muestra
 * el estado honesto "iniciá sesión".
 */

import { useCallback, useEffect, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { ShieldCheck, Loader2, AlertTriangle, CheckCircle2, Clock } from 'lucide-react';

interface CasinoLimits {
  deposit_limit_daily_uyu: number | null;
  deposit_limit_weekly_uyu: number | null;
  loss_limit_daily_uyu: number | null;
  session_limit_minutes: number | null;
  reality_check_minutes: number | null;
  self_excluded_until: string | null;
  cool_off_until: string | null;
  updated_at: string;
  self_excluded?: boolean;
  cooling_off?: boolean;
  blocked?: boolean;
  block_reason?: string | null;
}

const inputCls =
  'w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-amber-400/60 focus:outline-none';
const labelCls = 'block text-[11px] font-medium uppercase tracking-wider text-zinc-400 mb-1';

function fmtUYU(n: number | null): string {
  if (n === null || n === undefined) return '—';
  return `$${n.toLocaleString('es-UY')}`;
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-UY', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function ResponsibleGamingPanel() {
  const [limits, setLimits] = useState<CasinoLimits | null>(null);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [depDaily, setDepDaily] = useState('');
  const [depWeekly, setDepWeekly] = useState('');
  const [lossDaily, setLossDaily] = useState('');
  const [sessionMin, setSessionMin] = useState('');
  const [realityMin, setRealityMin] = useState('');

  const applyToForm = useCallback((l: CasinoLimits) => {
    setDepDaily(l.deposit_limit_daily_uyu?.toString() ?? '');
    setDepWeekly(l.deposit_limit_weekly_uyu?.toString() ?? '');
    setLossDaily(l.loss_limit_daily_uyu?.toString() ?? '');
    setSessionMin(l.session_limit_minutes?.toString() ?? '');
    setRealityMin(l.reality_check_minutes?.toString() ?? '');
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authenticatedFetch('/api/v1/casino-limits');
      if (res.status === 401 || res.status === 400) {
        setNeedsAuth(true);
        setLimits(null);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as CasinoLimits;
      setLimits(json);
      applyToForm(json);
    } catch {
      setMsg({ ok: false, text: 'No se pudieron cargar los límites.' });
    } finally {
      setLoading(false);
    }
  }, [applyToForm]);

  useEffect(() => {
    void load();
  }, [load]);

  const numOrNull = (s: string): number | null => {
    const t = s.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const saveLimits = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await authenticatedFetch('/api/v1/casino-limits', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deposit_limit_daily_uyu: numOrNull(depDaily),
          deposit_limit_weekly_uyu: numOrNull(depWeekly),
          loss_limit_daily_uyu: numOrNull(lossDaily),
          session_limit_minutes: numOrNull(sessionMin),
          reality_check_minutes: numOrNull(realityMin),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setMsg({ ok: false, text: json?.message ?? json?.error ?? `HTTP ${res.status}` });
        return;
      }
      setLimits(json as CasinoLimits);
      applyToForm(json as CasinoLimits);
      setMsg({ ok: true, text: 'Límites guardados.' });
    } catch {
      setMsg({ ok: false, text: 'Error de red al guardar.' });
    } finally {
      setSaving(false);
    }
  };

  const setPause = async (kind: 'cool_off' | 'self_exclude' | 'clear') => {
    setSaving(true);
    setMsg(null);
    try {
      const now = Date.now();
      const body =
        kind === 'cool_off'
          ? { cool_off_until: new Date(now + 24 * 3600 * 1000).toISOString() }
          : kind === 'self_exclude'
            ? { self_excluded_until: new Date(now + 30 * 24 * 3600 * 1000).toISOString() }
            : { self_excluded_until: null, cool_off_until: null };
      const res = await authenticatedFetch('/api/v1/casino-limits', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setMsg({ ok: false, text: json?.message ?? json?.error ?? `HTTP ${res.status}` });
        return;
      }
      setLimits(json as CasinoLimits);
      applyToForm(json as CasinoLimits);
      setMsg({
        ok: true,
        text:
          kind === 'cool_off'
            ? 'Pausa de 24 h activada — no vas a poder jugar hasta entonces.'
            : kind === 'self_exclude'
              ? 'Auto-exclusión de 30 días activada.'
              : 'Exclusión pausada levantada.',
      });
    } catch {
      setMsg({ ok: false, text: 'Error de red.' });
    } finally {
      setSaving(false);
    }
  };

  if (needsAuth) {
    return (
      <section className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-zinc-400">
          <ShieldCheck className="h-4 w-4 text-amber-400" /> Juego responsable
        </h2>
        <p className="mt-2 text-sm text-zinc-500">
          Iniciá sesión para configurar tus límites de depósito, sesión y auto-exclusión.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.2em] text-zinc-400">
          <ShieldCheck className="h-4 w-4 text-amber-400" /> Juego responsable
        </h2>
        {limits?.blocked && (
          <span className="flex items-center gap-1.5 rounded-full border border-red-400/50 bg-red-950/50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-red-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            {limits.block_reason === 'self_excluded' ? 'Auto-excluido' : 'En pausa'}
          </span>
        )}
      </div>

      {limits?.blocked && (
        <div className="mb-4 rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 text-sm text-red-200">
          {limits.block_reason === 'self_excluded'
            ? `Auto-exclusión activa hasta ${fmtDate(limits.self_excluded_until)}. El juego está bloqueado.`
            : `Pausa activa hasta ${fmtDate(limits.cool_off_until)}. El juego está bloqueado.`}
        </div>
      )}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando límites…
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className={labelCls} htmlFor="rg-dep-daily">
              Depósito diario (UYU)
            </label>
            <input
              id="rg-dep-daily"
              type="number"
              min={0}
              className={inputCls}
              value={depDaily}
              onChange={(e) => setDepDaily(e.target.value)}
              placeholder="Sin límite"
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="rg-dep-weekly">
              Depósito semanal (UYU)
            </label>
            <input
              id="rg-dep-weekly"
              type="number"
              min={0}
              className={inputCls}
              value={depWeekly}
              onChange={(e) => setDepWeekly(e.target.value)}
              placeholder="Sin límite"
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="rg-loss-daily">
              Pérdida diaria (UYU)
            </label>
            <input
              id="rg-loss-daily"
              type="number"
              min={0}
              className={inputCls}
              value={lossDaily}
              onChange={(e) => setLossDaily(e.target.value)}
              placeholder="Sin límite"
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="rg-session">
              Sesión máxima (min)
            </label>
            <input
              id="rg-session"
              type="number"
              min={1}
              className={inputCls}
              value={sessionMin}
              onChange={(e) => setSessionMin(e.target.value)}
              placeholder="Sin límite"
            />
          </div>
          <div>
            <label className={labelCls} htmlFor="rg-reality">
              Recordatorio realidad (min)
            </label>
            <input
              id="rg-reality"
              type="number"
              min={1}
              className={inputCls}
              value={realityMin}
              onChange={(e) => setRealityMin(e.target.value)}
              placeholder="Desactivado"
            />
          </div>
          <div className="flex items-end">
            <button
              onClick={() => void saveLimits()}
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Guardar límites
            </button>
          </div>
        </div>
      )}

      {/* Auto-exclusión / cool-off — acciones de un click, persistidas. */}
      <div className="mt-5 border-t border-zinc-800/80 pt-4">
        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
          <Clock className="h-3.5 w-3.5" /> Pausas y auto-exclusión
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => void setPause('cool_off')}
            disabled={saving}
            className="rounded-lg border border-sky-400/40 bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-900/50 disabled:opacity-50"
          >
            Pausa 24 h
          </button>
          <button
            onClick={() => void setPause('self_exclude')}
            disabled={saving}
            className="rounded-lg border border-red-400/40 bg-red-950/40 px-3 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-900/50 disabled:opacity-50"
          >
            Auto-excluirme 30 días
          </button>
          {(limits?.self_excluded || limits?.cooling_off) && (
            <button
              onClick={() => void setPause('clear')}
              disabled={saving}
              className="rounded-lg border border-zinc-600 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
            >
              Levantar pausa antes de tiempo
            </button>
          )}
        </div>
        {limits?.self_excluded_until && (
          <p className="mt-2 text-[11px] text-zinc-500">
            Auto-exclusión hasta: {fmtDate(limits.self_excluded_until)} · Cool-off hasta:{' '}
            {fmtDate(limits.cool_off_until)}
          </p>
        )}
      </div>

      {msg && (
        <p className={`mt-3 text-sm ${msg.ok ? 'text-emerald-400' : 'text-red-400'}`}>{msg.text}</p>
      )}

      <p className="mt-4 text-[11px] leading-relaxed text-zinc-600">
        Límites en pesos uruguayos (UYU). El servidor rechaza las jugadas mientras haya
        auto-exclusión o pausa activa. Recordá: el juego es play-money con fines de prueba del motor
        — si jugás con dinero real en otro lado, estos controles son una ayuda, no una garantía.
      </p>
    </section>
  );
}
