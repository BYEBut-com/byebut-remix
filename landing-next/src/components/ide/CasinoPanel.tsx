'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';

// ─── Tipos del API casino (rust-game-dev-sidecar) ──────────────────────

interface GameSummary {
  game_id: string;
  name: string;
  type: 'slots' | 'roulette' | 'crash' | string;
  rtp_target: number;
  volatility: string;
  provably_fair: boolean;
  commit: string;
  source: string;
}

interface GameDetail {
  manifest: {
    game_id: string;
    name: string;
    type: string;
    math?: { rtp_target?: number; min_bet?: number; max_bet?: number };
  };
  server_seed_commit: string;
  next_nonce: number;
}

type RouletteBetKind =
  | { kind: 'straight'; number: number }
  | { kind: 'red' | 'black' | 'even' | 'odd' | 'low' | 'high' }
  | { kind: 'dozen'; dozen: number }
  | { kind: 'column'; column: number };

interface PlacedBet {
  bet: RouletteBetKind;
  amount: number;
}

interface LineWin {
  line: number;
  symbol: string;
  count: number;
  multiplier: number;
  amount: number;
}

interface SlotsResult {
  grid: string[][];
  line_wins: LineWin[];
  scatter_mult: number;
  total_win: number;
  bet: number;
  line_bet: number;
}

interface RouletteResult {
  pocket: number;
  wheel_position: number;
  color: string;
  results: { bet_index: number; matched: boolean; payout: number }[];
  total_return: number;
  total_bet: number;
}

type CrashOutcome =
  | { result: 'cashed_out'; cashout: number; win: number }
  | { result: 'busted'; crash_point: number };

interface CrashResult {
  crash_point: number;
  outcome: CrashOutcome;
  bet: number;
}

interface PlayResponse {
  game_type: string;
  nonce: number;
  client_seed: string;
  result: SlotsResult | RouletteResult | CrashResult;
}

interface LastRound {
  nonce: number;
  bet: number;
  client_seed: string;
  bets?: PlacedBet[];
  cashout?: number;
  result: PlayResponse['result'];
}

const START_CREDITS = 10_000;
const DEFAULT_BET = 100;

const SYMBOL_LABELS: Record<string, string> = {
  zeus: '⚡', hermes: '👟', aphrodite: '💋', artemis: '🏹', poseidon: '🔱',
  ares: '⚔️', hades: '👑', apollo: '☀️', tridente: '🌀', wild: '🃏',
  scatter: '✨', rayo: '⚡', seven: '7️⃣', bar: '🍒', cherry: '🍒',
  lemon: '🍋', orange: '🍊', grape: '🍇', diamond: '💎', crown: '👑',
};

function symbolLabel(id: string): string {
  return SYMBOL_LABELS[id] ?? id.slice(0, 2).toUpperCase();
}

function fmtMult(centis: number): string {
  return (centis / 100).toFixed(2) + 'x';
}

// Formato es-UY determinista (punto de miles) — toLocaleString() sin locale
// usa el del runtime y rompe la hidratación SSR (server ≠ browser).
function fmtCredits(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authenticatedFetch(path, init);
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `HTTP ${res.status}`);
  }
  return data as T;
}

export default function CasinoPanel() {
  const [games, setGames] = useState<GameSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GameDetail | null>(null);
  const [credits, setCredits] = useState(START_CREDITS);
  const [bet, setBet] = useState(DEFAULT_BET);
  const [clientSeed, setClientSeed] = useState('ui-player');
  const [rouletteBets, setRouletteBets] = useState<PlacedBet[]>([]);
  const [straightNum, setStraightNum] = useState(17);
  const [cashoutMult, setCashoutMult] = useState('');
  const [lastRound, setLastRound] = useState<LastRound | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    api<{ games: GameSummary[] }>('/api/v1/game-dev/casino/games')
      .then((d) => {
        setGames(d.games);
        if (d.games.length > 0) setSelectedId(d.games[0].game_id);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setDetail(null);
    setLastRound(null);
    setVerifyMsg(null);
    setRouletteBets([]);
    api<GameDetail>(`/api/v1/game-dev/casino/games/${selectedId}`)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [selectedId]);

  const selected = useMemo(
    () => games.find((g) => g.game_id === selectedId) ?? null,
    [games, selectedId]
  );

  const canPlay = bet > 0 && bet <= credits && !busy;

  const play = useCallback(async () => {
    if (!selectedId || !canPlay) return;
    setBusy(true);
    setError(null);
    setVerifyMsg(null);
    try {
      const body: Record<string, unknown> = { bet, client_seed: clientSeed };
      let wager = bet;
      if (selected?.type === 'roulette') {
        const bets = rouletteBets.length > 0
          ? rouletteBets
          : [{ bet: { kind: 'red' } as RouletteBetKind, amount: bet }];
        body.bets = bets;
        wager = bets.reduce((s, b) => s + b.amount, 0);
      }
      if (selected?.type === 'crash' && cashoutMult.trim() !== '') {
        const mult = parseFloat(cashoutMult);
        if (Number.isFinite(mult) && mult >= 1.0) {
          body.cashout = Math.round(mult * 100);
        }
      }
      if (wager > credits) {
        setError('Las apuestas superan los créditos disponibles.');
        setBusy(false);
        return;
      }
      const resp = await api<PlayResponse>(
        `/api/v1/game-dev/casino/games/${selectedId}/play`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      );
      const r = resp.result;
      // payout = todo lo que vuelve al jugador (stake incluido cuando el
      // engine lo devuelve así). credits += payout - wager.
      let payout = 0;
      if (selected?.type === 'slots') {
        payout = wager + (r as SlotsResult).total_win;
      } else if (selected?.type === 'roulette') {
        payout = (r as RouletteResult).total_return;
      } else {
        const o = (r as CrashResult).outcome;
        payout = o.result === 'cashed_out' ? o.win : 0;
      }
      setCredits((c) => Math.max(0, c - wager + payout));
      setLastRound({
        nonce: resp.nonce,
        bet: wager,
        client_seed: resp.client_seed,
        bets: body.bets as PlacedBet[] | undefined,
        cashout: body.cashout as number | undefined,
        result: r,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [selectedId, selected, canPlay, bet, credits, clientSeed, rouletteBets, cashoutMult]);

  const verify = useCallback(async () => {
    if (!selectedId || !lastRound) return;
    setBusy(true);
    setVerifyMsg(null);
    try {
      const body: Record<string, unknown> = {
        nonce: lastRound.nonce,
        bet: lastRound.bet,
        client_seed: lastRound.client_seed,
      };
      if (lastRound.bets) body.bets = lastRound.bets;
      if (lastRound.cashout !== undefined) body.cashout = lastRound.cashout;
      const resp = await api<PlayResponse>(
        `/api/v1/game-dev/casino/games/${selectedId}/verify`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      );
      const same = JSON.stringify(resp.result) === JSON.stringify(lastRound.result);
      setVerifyMsg(
        same
          ? 'Round verificado: el resultado se reproduce exactamente.'
          : 'Atención: el resultado verificado difiere del original.'
      );
    } catch (e) {
      setVerifyMsg('Error verificando: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  }, [selectedId, lastRound]);

  const addRouletteBet = (betKind: RouletteBetKind) => {
    setRouletteBets((prev) => [...prev, { bet: betKind, amount: bet }]);
  };

  const resetCredits = () => {
    setCredits(START_CREDITS);
    setError(null);
  };

  if (loadError) {
    return <div className="p-6 text-red-400">Error cargando juegos: {loadError}</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 text-zinc-100">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">ByeBut Games</h1>
          <p className="text-sm text-zinc-400">Motor de juegos de casino — paquetes con marca propia</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-md border border-amber-400/60 bg-amber-400/10 px-3 py-1 text-sm font-semibold text-amber-300">
            Play-money — sin apuestas reales
          </span>
          <span className="rounded-md bg-zinc-800 px-3 py-1 text-sm">
            Créditos: <strong>{fmtCredits(credits)}</strong>
          </span>
          <button
            onClick={resetCredits}
            className="rounded-md bg-zinc-800 px-3 py-1 text-xs text-zinc-300 hover:bg-zinc-700"
          >
            Recargar
          </button>
        </div>
      </header>

      <section>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-400">Catálogo</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {games.map((g) => (
            <button
              key={g.game_id}
              onClick={() => setSelectedId(g.game_id)}
              className={`rounded-lg border p-4 text-left transition ${
                g.game_id === selectedId
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-zinc-700 bg-zinc-900 hover:border-zinc-500'
              }`}
            >
              <div className="font-semibold">{g.name}</div>
              <div className="mt-1 flex gap-2 text-xs text-zinc-400">
                <span className="uppercase">{g.type}</span>
                <span>RTP {(g.rtp_target * 100).toFixed(1)}%</span>
                <span>{g.volatility}</span>
              </div>
              <div className="mt-2 truncate font-mono text-[10px] text-zinc-500" title={g.commit}>
                commit {g.commit.slice(0, 16)}…
              </div>
            </button>
          ))}
          {games.length === 0 && <p className="text-zinc-500">Cargando catálogo…</p>}
        </div>
      </section>

      {selected && (
        <section className="rounded-lg border border-zinc-700 bg-zinc-900 p-5">
          <div className="mb-4 flex flex-wrap items-center gap-4">
            <h2 className="text-lg font-semibold">{selected.name}</h2>
            <label className="flex items-center gap-2 text-sm">
              Apuesta
              <input
                type="number"
                min={1}
                value={bet}
                onChange={(e) => setBet(Math.max(0, parseInt(e.target.value || '0', 10)))}
                className="w-24 rounded border border-zinc-600 bg-zinc-800 px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              Client seed
              <input
                type="text"
                value={clientSeed}
                onChange={(e) => setClientSeed(e.target.value)}
                className="w-36 rounded border border-zinc-600 bg-zinc-800 px-2 py-1 font-mono text-xs"
              />
            </label>
            <button
              onClick={play}
              disabled={!canPlay}
              className="rounded-md bg-amber-500 px-5 py-2 font-semibold text-zinc-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? 'Jugando…' : 'Jugar'}
            </button>
            {bet > credits && (
              <span className="text-sm text-red-400">Sin créditos — recargá para seguir jugando.</span>
            )}
          </div>
          {error && <p className="mb-3 text-sm text-red-400">{error}</p>}

          {selected.type === 'roulette' && (
            <div className="mb-4">
              <p className="mb-2 text-xs text-zinc-400">Apuestas rápidas (monto = apuesta):</p>
              <div className="flex flex-wrap gap-2">
                {(['red', 'black', 'even', 'odd', 'low', 'high'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => addRouletteBet({ kind: k })}
                    className="rounded border border-zinc-600 bg-zinc-800 px-3 py-1 text-sm hover:bg-zinc-700"
                  >
                    {k}
                  </button>
                ))}
                {[1, 2, 3].map((d) => (
                  <button
                    key={'d' + d}
                    onClick={() => addRouletteBet({ kind: 'dozen', dozen: d })}
                    className="rounded border border-zinc-600 bg-zinc-800 px-3 py-1 text-sm hover:bg-zinc-700"
                  >
                    docena {d}
                  </button>
                ))}
                <button
                  onClick={() => addRouletteBet({ kind: 'straight', number: straightNum })}
                  className="rounded border border-zinc-600 bg-zinc-800 px-3 py-1 text-sm hover:bg-zinc-700"
                >
                  directo {straightNum}
                </button>
                <input
                  type="number"
                  min={0}
                  max={36}
                  value={straightNum}
                  onChange={(e) =>
                    setStraightNum(Math.min(36, Math.max(0, parseInt(e.target.value || '0', 10))))
                  }
                  className="w-16 rounded border border-zinc-600 bg-zinc-800 px-2 py-1 text-sm"
                />
              </div>
              {rouletteBets.length > 0 && (
                <p className="mt-2 text-xs text-zinc-400">
                  {rouletteBets.length} apuesta(s) — stake total{' '}
                  {rouletteBets.reduce((s, b) => s + b.amount, 0)}
                </p>
              )}
            </div>
          )}

          {selected.type === 'crash' && (
            <div className="mb-4 flex items-center gap-2 text-sm">
              <label>
                Cashout en (opcional, ej. 2.00):
                <input
                  type="text"
                  value={cashoutMult}
                  placeholder="vacío = sin retiro"
                  onChange={(e) => setCashoutMult(e.target.value)}
                  className="ml-2 w-32 rounded border border-zinc-600 bg-zinc-800 px-2 py-1"
                />
              </label>
            </div>
          )}

          {lastRound && <RoundResult round={lastRound} gameType={selected.type} />}

          <div className="mt-4 rounded-md border border-zinc-700 bg-zinc-950 p-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-zinc-300">Fairness verificable</span>
              {detail && (
                <span className="font-mono text-zinc-500" title={detail.server_seed_commit}>
                  commit {detail.server_seed_commit.slice(0, 24)}…
                </span>
              )}
              {lastRound && (
                <button
                  onClick={verify}
                  disabled={busy}
                  className="rounded border border-zinc-600 px-2 py-1 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
                >
                  Verificar último round (nonce {lastRound.nonce})
                </button>
              )}
              {verifyMsg && (
                <span className={verifyMsg.startsWith('Round verificado') ? 'text-emerald-400' : 'text-amber-400'}>
                  {verifyMsg}
                </span>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function RoundResult({ round, gameType }: { round: LastRound; gameType: string }) {
  const r = round.result;
  return (
    <div className="mb-4 rounded-md border border-zinc-700 bg-zinc-950 p-4">
      <p className="mb-2 text-xs text-zinc-500">
        Round #{round.nonce} — client_seed &quot;{round.client_seed}&quot;
      </p>
      {gameType === 'slots' && (() => {
        const s = r as SlotsResult;
        // grid[rodillo][fila] → mostrar 3 filas × 5 rodillos
        const rows = [0, 1, 2].map((row) =>
          s.grid.map((reel) => symbolLabel(reel[row] ?? '?')).join(' ')
        );
        return (
          <div>
            <pre className="font-mono text-lg leading-7">{rows.join('\n')}</pre>
            {s.line_wins.length > 0 && (
              <ul className="mt-2 text-xs text-emerald-400">
                {s.line_wins.map((w, i) => (
                  <li key={i}>
                    línea {w.line + 1}: {w.count}× {w.symbol} → +{w.amount}
                  </li>
                ))}
              </ul>
            )}
            {s.scatter_mult > 0 && (
              <p className="mt-1 text-xs text-amber-300">Scatter ×{s.scatter_mult}</p>
            )}
            <p className="mt-2 text-lg font-bold text-emerald-400">Total ganado: {s.total_win}</p>
          </div>
        );
      })()}
      {gameType === 'roulette' && (() => {
        const ro = r as RouletteResult;
        const colorCls =
          ro.color === 'red' ? 'text-red-400' : ro.color === 'black' ? 'text-zinc-300' : 'text-emerald-400';
        return (
          <div>
            <p className="text-2xl font-bold">
              Bolilla: {ro.pocket} <span className={colorCls}>({ro.color})</span>
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              Apostado {ro.total_bet} → retornado {ro.total_return}
            </p>
            <ul className="mt-1 text-xs text-zinc-500">
              {ro.results.map((b, i) => (
                <li key={i}>
                  apuesta {i + 1}: {b.matched ? 'ganó' : 'perdió'} (+{b.payout})
                </li>
              ))}
            </ul>
          </div>
        );
      })()}
      {gameType === 'crash' && (() => {
        const c = r as CrashResult;
        const o = c.outcome;
        return (
          <div>
            <p className="text-2xl font-bold">Crash en {fmtMult(c.crash_point)}</p>
            {o.result === 'cashed_out' ? (
              <p className="mt-1 text-emerald-400">
                Retirado a {fmtMult(o.cashout)} → ganado {o.win}
              </p>
            ) : (
              <p className="mt-1 text-red-400">Busted — perdiste la apuesta</p>
            )}
          </div>
        );
      })()}
    </div>
  );
}
