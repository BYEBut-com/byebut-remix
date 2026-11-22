'use client';

/**
 * MinesGame — "buscaminas" provably-fair estilo Stake.
 *
 * Juego MULTI-PASO (a diferencia de slots/ruleta): cada destape o
 * cashout es un POST /play propio. La gracia del diseño del engine:
 * el campo de minas se deriva del NONCE — el primer play usa nonce
 * automático, la respuesta lo devuelve y todas las acciones siguientes
 * de la ronda reenvían ese mismo nonce explícito. Mismo nonce → mismo
 * campo → cada destape es verificable contra el commit público.
 *
 * El componente maneja su propio estado de ronda y créditos vía
 * callbacks (onStake/onWin/onBust) — el padre (CasinoPanel) es dueño
 * del balance, acá solo vive la coreografía del juego.
 */

import { useCallback, useRef, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { casinoAudio } from '@/lib/casinoAudio';
import type { CasinoSkin } from './skins';

export interface MinesRoundResult {
  mines: number;
  grid: number;
  action: string;
  tile: number | null;
  is_mine: boolean;
  safe_count: number;
  multiplier_centimult: number;
  bust: boolean;
  cashed_out: boolean;
  valid: boolean;
  bet: number;
  win: number;
}

interface PlayResponse {
  nonce: number;
  client_seed: string;
  result: MinesRoundResult;
}

interface Props {
  gameId: string;
  bet: number;
  clientSeed: string;
  skin: CasinoSkin;
  disabled?: boolean;
  /** Se llama UNA vez al confirmar la primera casilla (descuenta stake). */
  onStake: (stake: number) => void;
  /** Cashout exitoso: payout total (incluye stake) + stake de la ronda. */
  onWin: (payout: number, stake: number) => void;
  /** Mina pisada: fin de ronda sin payout (stake ya descontada). */
  onBust: (stake: number) => void;
  onError: (msg: string) => void;
  onAnimatingChange?: (v: boolean) => void;
}

const MINE_PRESETS = [1, 3, 5, 10, 15, 20];

type Phase = 'idle' | 'playing' | 'busted' | 'cashed';

async function api<T>(path: string, body: unknown): Promise<T> {
  const res = await authenticatedFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

export function MinesGame({
  gameId,
  bet,
  clientSeed,
  skin,
  disabled,
  onStake,
  onWin,
  onBust,
  onError,
  onAnimatingChange,
}: Props) {
  const [minesCount, setMinesCount] = useState(3);
  const [phase, setPhase] = useState<Phase>('idle');
  const [revealed, setRevealed] = useState<number[]>([]);
  const [bustedTile, setBustedTile] = useState<number | null>(null);
  const [multCentimult, setMultCentimult] = useState(100);
  const [busy, setBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [lastCheck, setLastCheck] = useState<{
    nonce: number;
    body: Record<string, unknown>;
    result: MinesRoundResult;
  } | null>(null);

  const roundNonce = useRef<number | null>(null);
  const roundBet = useRef(bet);

  const reset = useCallback(() => {
    setPhase('idle');
    setRevealed([]);
    setBustedTile(null);
    setMultCentimult(100);
    setVerifyMsg(null);
    setLastCheck(null);
    roundNonce.current = null;
    casinoAudio.click();
  }, []);

  const post = useCallback(
    async (pick: Record<string, unknown>, useNonce: boolean) => {
      setBusy(true);
      onAnimatingChange?.(true);
      try {
        const body: Record<string, unknown> = {
          bet: roundBet.current,
          client_seed: clientSeed,
          mines: pick,
        };
        if (useNonce && roundNonce.current != null) body.nonce = roundNonce.current;
        const resp = await api<PlayResponse>(
          `/api/v1/game-dev/casino/games/${gameId}/play`,
          body
        );
        roundNonce.current = resp.nonce;
        const r = resp.result;
        setLastCheck({ nonce: resp.nonce, body, result: r });
        setMultCentimult(r.multiplier_centimult);
        return r;
      } finally {
        setBusy(false);
        onAnimatingChange?.(false);
      }
    },
    [gameId, clientSeed, onAnimatingChange]
  );

  const reveal = useCallback(
    async (tile: number) => {
      if (busy || disabled || phase === 'busted' || phase === 'cashed') return;
      if (phase === 'idle' && bet <= 0) {
        onError('Apuesta inválida para mines.');
        return;
      }
      casinoAudio.resume();
      casinoAudio.reelTick();
      const isFirst = phase === 'idle';
      try {
        const r = await post(
          {
            mines: minesCount,
            revealed: isFirst ? [] : revealed,
            action: 'reveal',
            tile,
          },
          !isFirst
        );
        if (!r.valid) {
          onError('Jugada inválida — revisá parámetros.');
          return;
        }
        // Stake se descuenta recién cuando el motor confirmó la ronda.
        if (isFirst) {
          roundBet.current = bet;
          onStake(bet);
        }
        if (r.is_mine) {
          setBustedTile(tile);
          setPhase('busted');
          casinoAudio.tileMine();
          onBust(roundBet.current);
        } else {
          const next = [...revealed, tile];
          setRevealed(next);
          setPhase('playing');
          casinoAudio.tileSafe(next.length - 1);
        }
      } catch (e) {
        onError(e instanceof Error ? e.message : String(e));
      }
    },
    [busy, disabled, phase, bet, minesCount, revealed, post, onStake, onBust, onError]
  );

  const cashout = useCallback(async () => {
    if (busy || phase !== 'playing' || revealed.length === 0) return;
    casinoAudio.resume();
    casinoAudio.cashout();
    try {
      const r = await post(
        {
          mines: minesCount,
          revealed,
          action: 'cashout',
          tile: null,
        },
        true
      );
      if (r.cashed_out) {
        setPhase('cashed');
        casinoAudio.winTier(r.win / Math.max(1, roundBet.current));
        onWin(r.win, roundBet.current);
      } else {
        onError('Cashout rechazado por el motor.');
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    }
  }, [busy, phase, revealed, minesCount, post, onWin, onError]);

  const verify = useCallback(async () => {
    if (!lastCheck) return;
    setVerifyMsg(null);
    try {
      const res = await authenticatedFetch(
        `/api/v1/game-dev/casino/games/${gameId}/verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nonce: lastCheck.nonce,
            bet: roundBet.current,
            client_seed: clientSeed,
            mines: lastCheck.body.mines,
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        recomputed?: MinesRoundResult;
      };
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      const same =
        data.recomputed &&
        JSON.stringify(data.recomputed) === JSON.stringify(lastCheck.result);
      setVerifyMsg(
        same
          ? '✓ Round verificado — resultado reproducido'
          : '✗ Discrepancia en verify'
      );
    } catch (e) {
      setVerifyMsg(e instanceof Error ? e.message : String(e));
    }
  }, [lastCheck, gameId, clientSeed]);

  const mult = multCentimult / 100;
  const canCashout = phase === 'playing' && revealed.length > 0 && !busy;
  const inRound = phase !== 'idle';

  return (
    <div className="space-y-4">
      {/* Config + multiplicador */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold uppercase tracking-wider text-zinc-400">Minas</span>
          <div className="flex overflow-hidden rounded-lg border border-zinc-700">
            {MINE_PRESETS.map((m) => (
              <button
                key={m}
                onClick={() => {
                  if (!inRound) {
                    setMinesCount(m);
                    casinoAudio.click();
                  }
                }}
                disabled={inRound || busy}
                className={`px-3 py-1.5 font-mono font-bold transition-colors ${
                  minesCount === m
                    ? 'bg-sky-500/80 text-sky-950'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                } disabled:opacity-40`}
              >
                {m}
              </button>
            ))}
          </div>
          <span className="text-zinc-500">
            {25 - minesCount} casillas seguras de 25
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`rounded-xl border px-4 py-2 text-center ${mult >= 2 ? 'casino-mult-hot' : ''}`}
            style={{
              borderColor: `${skin.colors.primary}66`,
              boxShadow:
                mult >= 2
                  ? `0 0 26px ${skin.colors.primary}55, inset 0 1px 0 rgba(255,255,255,0.12)`
                  : `0 0 18px ${skin.colors.primary}22`,
            }}
          >
            <div className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              Multiplicador
            </div>
            <div
              className="font-mono text-2xl font-black tabular"
              style={{
                color: mult >= 2 ? '#fbbf24' : skin.colors.primary,
                textShadow: mult >= 2 ? '0 0 14px rgba(251,191,36,0.7)' : undefined,
              }}
            >
              {mult.toFixed(2)}×
            </div>
          </div>
          {canCashout && (
            <button
              onClick={cashout}
              className="casino-chip-pop rounded-xl border-2 px-6 py-3 text-sm font-black uppercase tracking-widest text-emerald-300 transition hover:brightness-125 active:scale-95"
              style={{
                borderColor: '#34d39988',
                background: 'linear-gradient(180deg, rgba(16,185,129,0.25), rgba(16,185,129,0.08))',
                boxShadow: '0 0 24px rgba(52,211,153,0.35)',
              }}
            >
              Cobrar {(roundBet.current * mult).toFixed(0)}
            </button>
          )}
          {inRound && !canCashout && phase === 'playing' && (
            <span className="text-xs text-zinc-500">destapá otra casilla…</span>
          )}
        </div>
      </div>

      {/* Grid 5×5 con viñeta ambiental */}
      <div className="relative mx-auto max-w-md">
        <div className="pointer-events-none absolute -inset-4 rounded-3xl bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.5))]" />
        <div
          className="casino-glass relative grid grid-cols-5 gap-2 rounded-2xl p-3"
          style={{ perspective: '600px' }}
        >
        {Array.from({ length: 25 }, (_, i) => {
          const isRevealed = revealed.includes(i);
          const isBusted = bustedTile === i;
          const isMineShown = phase === 'busted' && isBusted;
          return (
            <button
              key={i}
              onClick={() => reveal(i)}
              disabled={
                busy || disabled || isRevealed || phase === 'busted' || phase === 'cashed'
              }
              className={`casino-tile relative flex aspect-square items-center justify-center rounded-xl border-2 text-xl font-black transition-all duration-200 ${
                isMineShown
                  ? 'casino-tile-mine border-red-500 bg-red-950/80 text-red-300'
                  : isRevealed
                    ? 'casino-tile-flip border-emerald-500/70 bg-emerald-500/15 text-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.3)]'
                    : 'border-zinc-700 bg-zinc-900/80 text-zinc-600 hover:border-zinc-500 hover:bg-zinc-800 hover:text-zinc-400 active:scale-95'
              } ${busy ? 'opacity-70' : ''}`}
              style={!isRevealed && !isMineShown ? { borderColor: `${skin.colors.primary}44` } : undefined}
              aria-label={isRevealed ? `casilla ${i + 1} segura` : `casilla ${i + 1}`}
            >
              {isMineShown ? '✸' : isRevealed ? '✓' : '◆'}
            </button>
          );
        })}
        </div>
      </div>

      {/* Estado + acciones de ronda */}
      <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
        {phase === 'idle' && (
          <p className="text-zinc-500">
            Apostá <span className="font-mono font-bold text-amber-300">{bet}</span> créditos ·
            destapá casillas sin pisar una mina y cobrá antes de perderlo todo.
          </p>
        )}
        {phase === 'playing' && (
          <p className="font-mono text-zinc-400">
            {revealed.length} seguras · multiplicador{' '}
            <span className="font-bold" style={{ color: skin.colors.primary }}>
              {mult.toFixed(2)}×
            </span>
          </p>
        )}
        {phase === 'busted' && (
          <p className="font-bold text-red-400">
            ✸ Mina en la casilla {bustedTile != null ? bustedTile + 1 : '?'} — perdiste{' '}
            {roundBet.current} créditos.
          </p>
        )}
        {phase === 'cashed' && (
          <p className="font-bold text-emerald-400">
            ✓ Cashout exitoso — multiplicador {mult.toFixed(2)}×
          </p>
        )}
        {inRound && (
          <button
            onClick={reset}
            className="rounded-lg border border-zinc-600 px-3 py-1.5 font-bold uppercase tracking-wider text-zinc-300 hover:bg-zinc-800"
          >
            Nueva ronda
          </button>
        )}
        {lastCheck && (
          <button
            onClick={verify}
            className="rounded-lg border border-zinc-700 px-3 py-1.5 text-zinc-400 hover:bg-zinc-800"
            title={`nonce ${lastCheck.nonce}`}
          >
            Verificar nonce {lastCheck.nonce}
          </button>
        )}
        {verifyMsg && (
          <span className={verifyMsg.startsWith('✓') ? 'text-emerald-400' : 'text-amber-400'}>
            {verifyMsg}
          </span>
        )}
      </div>
    </div>
  );
}
