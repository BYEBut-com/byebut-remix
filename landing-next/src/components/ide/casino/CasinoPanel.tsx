'use client';

/**
 * CasinoPanel — hub de ByeBut Games (play-money/B2B).
 *
 * Orquesta catálogo + créditos + las tres máquinas:
 *  - SlotsMachine: rodillos animados + auto-play de free spins + pozo.
 *  - RouletteTable: bolilla + historial.
 *  - CrashGame: curva animada del multiplicador.
 *
 * Fairness: /verify devuelve `recomputed` (NO `result` como /play) —
 * la comparación correcta es recomputed === play.result. Para slots con
 * pozo hay que reenviar `pot_before` (es público: viene en el resultado).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authenticatedFetch } from '@/lib/api';
import { casinoAudio } from '@/lib/casinoAudio';
import { ParticleBurst, type BurstKind } from './ParticleBurst';
import { CasinoScene3D } from './CasinoScene3D';
import { BrandMark } from './BrandMark';
import { BtcTicker } from './BtcTicker';
import { CrashGame, type CrashSpinResult } from './CrashGame';
import { DiceGame, type DiceSpinResult } from './DiceGame';
import { BaccaratTable, type BaccaratRoundResult, type BaccaratSpot } from './BaccaratTable';
import { RouletteTable, type RouletteSpinResult } from './RouletteTable';
import { SlotsMachine, type SlotsSpinResult } from './SlotsMachine';
import { resolveCasinoSkin } from './skins';
import { CasinoHost, type CasinoHostEvent } from './CasinoHost';
import { PACING, reducedMotion, sleep } from './gameFeel';

// ─── Tipos del API casino ──────────────────────────────────────────────

interface GameSummary {
  game_id: string;
  name: string;
  type: 'slots' | 'roulette' | 'crash' | string;
  rtp_target: number;
  volatility: string;
  provably_fair: boolean;
  commit: string;
  source: string;
  pot?: number;
  /** Skin/tema declarado por el manifest (opcional). */
  theme?: string;
  skin?: string;
}

interface SlotsConfigInfo {
  symbols?: { id: string; weight: number }[];
  wild?: string | null;
  scatter?: string | null;
  paylines?: number[][];
  reels?: number;
  rows?: number;
  cascade?: { max_cascades: number; mult_step: number } | null;
  free_spins?: { trigger_scatters: number; spins: number } | null;
  jackpot?: { contribution: number; trigger_scatters: number; seed_amount: number } | null;
}

interface GameDetail {
  manifest: {
    game_id: string;
    name: string;
    type: string;
    math?: { rtp_target?: number; min_bet?: number; max_bet?: number };
    /** Skin/tema declarado por el manifest (opcional, fallback por nombre). */
    theme?: string;
    skin?: string;
  };
  server_seed_commit: string;
  next_nonce: number;
  pot?: number;
  config?: {
    slots_config?: SlotsConfigInfo | null;
    crash_config?: unknown;
  } | null;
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

/** "AS"→{rank:'A',suit:'spades'} — cartas del engine baccarat. */
function parseBaccaratCard(code: string) {
  const suitMap: Record<string, 'spades' | 'hearts' | 'diamonds' | 'clubs'> = {
    S: 'spades',
    H: 'hearts',
    D: 'diamonds',
    C: 'clubs',
  };
  const suit = suitMap[code.slice(-1).toUpperCase()] ?? 'spades';
  return { rank: code.slice(0, -1), suit };
}

/** Shape de `BaccaratRound` serializado por el engine (baccarat.rs). */
interface BaccaratSpinResult {
  player_cards: string[];
  banker_cards: string[];
  player_total: number;
  banker_total: number;
  natural: boolean;
  winner: 'player' | 'banker' | 'tie';
  bets: {
    kind: 'player' | 'banker' | 'tie' | 'player_pair' | 'banker_pair';
    amount: number;
    won: boolean;
    push?: boolean;
    payout: number;
  }[];
  total_bet: number;
  total_return: number;
}

interface PlayResponse {
  game_type: string;
  nonce: number;
  client_seed: string;
  result:
    SlotsSpinResult | RouletteSpinResult | CrashSpinResult | DiceSpinResult | BaccaratSpinResult;
}

interface LastRound {
  nonce: number;
  bet: number;
  client_seed: string;
  bets?: PlacedBet[];
  cashout?: number;
  pick?: { kind: string; target: number };
  baccarat_bets?: { kind: string; amount: number }[];
  result: PlayResponse['result'];
}

const START_CREDITS = 10_000;
const DEFAULT_BET = 100;
const AUTO_DELAY_MS = 500;

// Formato es-UY determinista — toLocaleString() sin locale rompe SSR.
function fmtCredits(n: number): string {
  return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authenticatedFetch(path, init);
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data as T;
}

/** Contador rodante: los créditos "cuentan" hacia el nuevo valor. */
function RollingNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);
  useEffect(() => {
    const from = prevRef.current;
    prevRef.current = value;
    if (from === value) {
      setDisplay(value);
      return;
    }
    const t0 = performance.now();
    // Win presentation: cuánto mayor el delta, más tarda el count-up
    // (650ms base → hasta 1.6s para premios grandes).
    const dur = Math.min(1600, Math.max(650, 500 + Math.abs(value - from) * 0.08));
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(from + (value - from) * e));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{fmtCredits(display)}</>;
}

export default function CasinoPanel() {
  const [games, setGames] = useState<GameSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<GameDetail | null>(null);
  const [credits, setCredits] = useState(START_CREDITS);
  const [creditFlash, setCreditFlash] = useState<'win' | 'loss' | null>(null);
  /** Neto de sesión: Σ(payout − wager) de todos los rounds jugados.
   *  Play-money, pero es el "session net position" del research P1. */
  const [sessionNet, setSessionNet] = useState(0);
  /** Historial de crash_points (centi-x) para la tira color-coded. */
  const [crashHistory, setCrashHistory] = useState<number[]>([]);
  const [bet, setBet] = useState(DEFAULT_BET);
  const [clientSeed, setClientSeed] = useState('ui-player');
  const [rouletteBets, setRouletteBets] = useState<PlacedBet[]>([]);
  const [cashoutMult, setCashoutMult] = useState('');
  const [lastRound, setLastRound] = useState<LastRound | null>(null);
  const [slotsResult, setSlotsResult] = useState<SlotsSpinResult | null>(null);
  const [slotsKey, setSlotsKey] = useState(0);
  const [crashResult, setCrashResult] = useState<CrashSpinResult | null>(null);
  const [diceResult, setDiceResult] = useState<DiceSpinResult | null>(null);
  const [diceKey, setDiceKey] = useState(0);
  const [diceKind, setDiceKind] = useState<'under' | 'over'>('under');
  const [diceTarget, setDiceTarget] = useState(50);
  const [bacBets, setBacBets] = useState<Partial<Record<BaccaratSpot, number>>>({});
  const [bacSpot, setBacSpot] = useState<'player' | 'banker' | 'tie'>('player');
  const [bacResult, setBacResult] = useState<BaccaratRoundResult | null>(null);
  const [bacKey, setBacKey] = useState(0);
  const [bacPhase, setBacPhase] = useState<'betting' | 'noMoreBets' | 'dealing' | 'result'>(
    'betting'
  );
  const [crashKey, setCrashKey] = useState(0);
  const [rouletteResult, setRouletteResult] = useState<RouletteSpinResult | null>(null);
  const [rouletteKey, setRouletteKey] = useState(0);
  const [rouletteHistory, setRouletteHistory] = useState<number[]>([]);
  const [animating, setAnimating] = useState(false);
  const [autoOn, setAutoOn] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Fase betting-closed global: overlay "NO MORE BETS" ~450ms antes
   *  de que la máquina revele (el fetch puede resolver en ms, la UI
   *  espacia la coreografía). */
  const [bettingClosed, setBettingClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [btcPrice, setBtcPrice] = useState<number | null>(null);
  const [cryptoMsg, setCryptoMsg] = useState<string | null>(null);
  const [panelBurst, setPanelBurst] = useState<{
    n: number;
    kind: BurstKind;
    intensity: number;
  } | null>(null);
  const [hostEvent, setHostEvent] = useState<{
    kind: CasinoHostEvent;
    message?: string;
    n: number;
  }>({
    kind: 'idle',
    n: 0,
  });
  const autoStopRef = useRef(false);
  const bacTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** Emite un evento al host del casino (avatar + frase). `n` re-dispara
   *  el mismo tipo de evento consecutivo. */
  const emitHost = useCallback((kind: CasinoHostEvent, message?: string) => {
    setHostEvent((h) => ({ kind, message, n: h.n + 1 }));
  }, []);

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
    if (bacTimerRef.current) {
      clearTimeout(bacTimerRef.current);
      bacTimerRef.current = null;
    }
    setBettingClosed(false);
    setDetail(null);
    setLastRound(null);
    setVerifyMsg(null);
    setRouletteBets([]);
    setSlotsResult(null);
    setCrashResult(null);
    setDiceResult(null);
    setBacResult(null);
    setBacBets({});
    setBacPhase('betting');
    setRouletteResult(null);
    setRouletteHistory([]);
    setCrashHistory([]);
    setAutoOn(false);
    api<GameDetail>(`/api/v1/game-dev/casino/games/${selectedId}?config=1`)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [selectedId]);

  // Cleanup de timers de coreografía al desmontar.
  useEffect(
    () => () => {
      if (bacTimerRef.current) clearTimeout(bacTimerRef.current);
      casinoAudio.crashRiserStop();
    },
    []
  );

  const selected = useMemo(
    () => games.find((g) => g.game_id === selectedId) ?? null,
    [games, selectedId]
  );

  const slotsCfg = detail?.config?.slots_config ?? null;

  // Skin/tema del juego seleccionado: manifest.theme/skin explícito →
  // fallback por game_id/name → default olympus (dorado).
  const skin = useMemo(
    () =>
      resolveCasinoSkin({
        game_id: selected?.game_id,
        name: selected?.name,
        type: selected?.type,
        theme: detail?.manifest?.theme ?? selected?.theme,
        skin: detail?.manifest?.skin ?? selected?.skin,
      }),
    [selected, detail]
  );
  const symbolPool = useMemo(() => {
    const ids = (slotsCfg?.symbols ?? []).map((s) => s.id);
    if (slotsCfg?.wild) ids.push(slotsCfg.wild);
    if (slotsCfg?.scatter) ids.push(slotsCfg.scatter);
    return ids.length > 0 ? ids : ['zeus', 'pegasus', 'wild_trident', 'scatter_bolt'];
  }, [slotsCfg]);

  const bacTotal = Object.values(bacBets).reduce((s, a) => s + (a ?? 0), 0);
  const canPlay =
    (selected?.type === 'baccarat'
      ? bacTotal > 0 && bacTotal <= credits
      : bet > 0 && bet <= credits) &&
    !busy &&
    !animating;

  const play = useCallback(async () => {
    if (!selectedId || !canPlay) return;
    casinoAudio.resume();
    casinoAudio.click();
    setError(null);
    setVerifyMsg(null);

    // ── Payload (síncrono): se construye y valida ANTES de la
    // coreografía para que un error no gaste el "NO MORE BETS". ──
    const body: Record<string, unknown> = { bet, client_seed: clientSeed };
    let wager = bet;
    if (selected?.type === 'roulette') {
      const bets =
        rouletteBets.length > 0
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
    if (selected?.type === 'dice') {
      body.pick = { kind: diceKind, target: diceTarget };
    }
    if (selected?.type === 'baccarat') {
      const entries = (Object.entries(bacBets) as [BaccaratSpot, number][])
        .filter(([, a]) => a > 0)
        .map(([kind, amount]) => ({ kind, amount }));
      if (entries.length === 0) {
        setError('Elegí al menos una apuesta (PLAYER / BANKER / TIE).');
        return;
      }
      body.baccarat_bets = entries;
      wager = entries.reduce((s, b) => s + b.amount, 0);
    }
    if (wager > credits) {
      setError('Las apuestas superan los créditos disponibles.');
      return;
    }

    // ── FASE 1 · betting-closed: ~450ms de anticipación con overlay.
    // El resultado del server puede llegar en ms; la UI lo dosifica. ──
    emitHost('spin');
    setBusy(true);
    setBettingClosed(true);
    if (selected?.type === 'baccarat') {
      setBacPhase('noMoreBets');
      casinoAudio.noMoreBets();
    } else {
      casinoAudio.noMoreBets();
    }
    await sleep(reducedMotion() ? 150 : PACING.bettingClosedMs);
    // El riser del crash arranca cuando el cohete ya va a volar.
    if (selected?.type === 'crash') casinoAudio.crashRiserStart();

    try {
      const resp = await api<PlayResponse>(`/api/v1/game-dev/casino/games/${selectedId}/play`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const r = resp.result;
      // Cierre de la fase betting-closed: las máquinas toman el resultado
      // y ejecutan su propia coreografía de reveal (rodillos/bolilla/
      // cartas/curva). Los créditos cuentan vía RollingNumber.
      setBettingClosed(false);
      let payout = 0;
      if (selected?.type === 'slots') {
        const sr = r as SlotsSpinResult;
        payout = wager + sr.total_win;
        setSlotsResult(sr);
        setSlotsKey((k) => k + 1);
        // Host: tiers de premio del spin (jackpot > bonus > bigwin > win).
        if ((sr.jackpot_win ?? 0) > 0) emitHost('jackpot', `+${sr.jackpot_win}`);
        else if (sr.bonus) emitHost('bonus');
        else if (sr.total_win > 0 && sr.total_win >= wager * 5)
          emitHost('bigwin', `+${sr.total_win}`);
        else if (sr.total_win > 0) emitHost('win', `+${sr.total_win}`);
        else emitHost('idle', 'sin premio');
      } else if (selected?.type === 'roulette') {
        const rr = r as RouletteSpinResult;
        payout = rr.total_return;
        setRouletteResult(rr);
        setRouletteKey((k) => k + 1);
        setRouletteHistory((h) => [...h, rr.pocket].slice(-24));
        // Tick + win sound los dispara RouletteTable al renderizar.
        if (rr.total_return > wager) {
          setPanelBurst({
            n: Date.now(),
            kind: 'coins',
            intensity: Math.min(1, (rr.total_return - wager) / wager / 8),
          });
          const ratio = rr.total_return / Math.max(1, wager);
          emitHost(
            ratio >= 5 ? 'bigwin' : 'win',
            rr.pocket === 0 ? '¡CERO!' : `#${rr.pocket} · +${rr.total_return - wager}`
          );
        } else {
          emitHost('idle', `#${rr.pocket}`);
        }
      } else if (selected?.type === 'dice') {
        const dr = r as DiceSpinResult;
        payout = dr.win;
        setDiceResult(dr);
        setDiceKey((k) => k + 1);
        if (dr.valid && dr.win > wager) {
          setPanelBurst({
            n: Date.now(),
            kind: 'coins',
            intensity: Math.min(1, (dr.win - wager) / wager / 10),
          });
          emitHost(dr.win >= wager * 5 ? 'bigwin' : 'win', `roll ${dr.roll} · +${dr.win - wager}`);
        } else {
          emitHost('idle', `roll ${dr.roll}`);
        }
      } else if (selected?.type === 'baccarat') {
        const br = r as BaccaratSpinResult;
        wager = br.total_bet || wager;
        payout = br.total_return;
        setBacResult({
          playerCards: br.player_cards.map(parseBaccaratCard),
          bankerCards: br.banker_cards.map(parseBaccaratCard),
          playerTotal: br.player_total,
          bankerTotal: br.banker_total,
          winner: br.winner,
        });
        setBacKey((k) => k + 1);
        // Coreografía: dealing (flips PLAYER→BANKER escalonados) →
        // recién ahí phase 'result' enciende el glow del ganador.
        setBacPhase('dealing');
        setAnimating(true);
        if (bacTimerRef.current) clearTimeout(bacTimerRef.current);
        bacTimerRef.current = setTimeout(
          () => {
            bacTimerRef.current = null;
            setBacPhase('result');
            setAnimating(false);
          },
          reducedMotion() ? 700 : PACING.baccaratResultMs
        );
        if (br.total_return > br.total_bet) {
          setPanelBurst({
            n: Date.now(),
            kind: 'coins',
            intensity: Math.min(1, (br.total_return - br.total_bet) / br.total_bet / 6),
          });
          emitHost(
            br.winner === 'tie' ? 'win' : 'bigwin',
            `¡${br.winner.toUpperCase()}! +${br.total_return - br.total_bet}`
          );
        } else {
          emitHost('idle', `gana ${br.winner}`);
        }
      } else if (selected?.type === 'crash') {
        const o = (r as CrashSpinResult).outcome;
        payout = o.result === 'cashed_out' ? (o.win ?? 0) : 0;
        setCrashResult(r as CrashSpinResult);
        setCrashHistory((h) => [(r as CrashSpinResult).crash_point, ...h].slice(0, 30));
        setCrashKey((k) => k + 1);
        // Host: desenlace del crash (cashout en verde / bust en rojo).
        if (o.result === 'cashed_out') {
          emitHost('cashout', `${((o.cashout ?? 0) / 100).toFixed(2)}x · +${o.win ?? 0}`);
        } else {
          const crashResult = r as CrashSpinResult;
          emitHost('bust', `crash ${(crashResult.crash_point / 100).toFixed(2)}x`);
        }
        // Sonido/burst del desenlace los dispara CrashGame al terminar
        // la animación (el resultado ya está decidido, es cosmético).
      }
      const roundNet = payout - wager;
      setCredits((c) => Math.max(0, c - wager + payout));
      setSessionNet((n) => n + roundNet);
      // Flash del balance: verde si el round fue rentable, rojo si no
      // (P0 research: balance delta — nunca saltar números sin feedback).
      setCreditFlash(roundNet > 0 ? 'win' : roundNet < 0 ? 'loss' : null);
      setTimeout(() => setCreditFlash(null), 700);
      // Refrescar pozo/nonce post-spin (el jackpot pudo mover el pozo).
      if (selectedId) {
        api<GameDetail>(`/api/v1/game-dev/casino/games/${selectedId}?config=1`)
          .then(setDetail)
          .catch(() => {});
      }
      setLastRound({
        nonce: resp.nonce,
        bet: wager,
        client_seed: resp.client_seed,
        bets: body.bets as PlacedBet[] | undefined,
        cashout: body.cashout as number | undefined,
        pick: body.pick as { kind: string; target: number } | undefined,
        baccarat_bets: body.baccarat_bets as { kind: string; amount: number }[] | undefined,
        result: r,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      if (selected?.type === 'baccarat') setBacPhase('betting');
      if (bacTimerRef.current) {
        clearTimeout(bacTimerRef.current);
        bacTimerRef.current = null;
      }
      setAnimating(false);
    } finally {
      setBusy(false);
      setBettingClosed(false);
    }
  }, [
    selectedId,
    selected,
    canPlay,
    bet,
    credits,
    clientSeed,
    rouletteBets,
    cashoutMult,
    bacBets,
    diceKind,
    diceTarget,
    emitHost,
  ]);

  // Auto-play slots: encadena spins cuando la máquina termina de animar.
  useEffect(() => {
    if (!autoOn || busy || animating || credits < bet || !selectedId) return;
    if (selected?.type !== 'slots') {
      setAutoOn(false);
      return;
    }
    const t = setTimeout(() => {
      if (!autoStopRef.current) void play();
    }, AUTO_DELAY_MS);
    return () => clearTimeout(t);
  }, [autoOn, busy, animating, credits, bet, selectedId, selected, play]);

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
      if (lastRound.pick) body.pick = lastRound.pick;
      if (lastRound.baccarat_bets) body.baccarat_bets = lastRound.baccarat_bets;
      // Slots con pozo: el jackpot depende de pot_before — es público,
      // viene en el resultado del play y hay que reenviarlo.
      if (selected?.type === 'slots') {
        body.pot_before = (lastRound.result as SlotsSpinResult).pot_before ?? 0;
      }
      const resp = await api<{ recomputed: PlayResponse['result'] }>(
        `/api/v1/game-dev/casino/games/${selectedId}/verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      );
      const same = JSON.stringify(resp.recomputed) === JSON.stringify(lastRound.result);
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
  }, [selectedId, lastRound, selected]);

  const addRouletteBet = (betKind: RouletteBetKind) => {
    casinoAudio.chipPlace();
    setRouletteBets((prev) => [...prev, { bet: betKind, amount: bet }]);
  };

  const resetCredits = () => {
    setCredits(START_CREDITS);
    setSessionNet(0);
    setAutoOn(false);
    autoStopRef.current = false;
    setError(null);
  };

  if (loadError) {
    return <div className="p-6 text-red-400">Error cargando juegos: {loadError}</div>;
  }

  const gtype = selected?.type;

  // Fondo temático generado por el pipeline de assets (media-sidecar
  // sovereign render + playbook casino chroma/trim) → public/casino/.
  const gameBg = (() => {
    if (!selected) return null;
    const id = selected.game_id.toLowerCase();
    const name = selected.name.toLowerCase();
    if (
      id.includes('olympus') ||
      name.includes('olympus') ||
      name.includes('greek') ||
      name.includes('zeus')
    )
      return '/casino/bg-olympus.png';
    if (
      id.includes('classic') ||
      name.includes('classic') ||
      name.includes('retro') ||
      name.includes('vegas')
    )
      return '/casino/bg-classic.png';
    if (gtype === 'roulette' || id.includes('roulette')) return '/casino/bg-roulette.png';
    if (gtype === 'crash' || id.includes('crash')) return '/casino/bg-crash.png';
    if (gtype === 'slots') return '/casino/bg-olympus.png';
    return null;
  })();

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 text-zinc-100">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/20 pb-4">
        <div className="flex items-center gap-3">
          <BrandMark size={40} className="casino-float-y hidden sm:block" />
          <div>
            <h1 className="bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-200 bg-clip-text text-3xl font-black uppercase tracking-[0.2em] text-transparent drop-shadow-[0_0_18px_rgba(245,197,66,0.35)]">
              ByeBut Games
            </h1>
            <p className="mt-1 text-xs uppercase tracking-[0.3em] text-zinc-500">
              Casino-grade engine · play-money / B2B
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-md border border-amber-400/60 bg-amber-400/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-300">
            Play-money — sin apuestas reales
          </span>
          <button
            onClick={() => {
              const m = !muted;
              setMuted(m);
              casinoAudio.setMuted(m);
            }}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-amber-400/50 hover:text-amber-300"
            title={muted ? 'Activar sonido' : 'Silenciar'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          <span
            className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition-colors duration-300 ${
              creditFlash === 'win'
                ? 'border-emerald-300 bg-emerald-800/70 shadow-[0_0_16px_rgba(52,211,153,0.5)]'
                : creditFlash === 'loss'
                  ? 'border-red-400/70 bg-red-950/60'
                  : 'border-emerald-400/40 bg-emerald-950/60'
            }`}
          >
            <span className="text-emerald-400">◉</span>
            Créditos:{' '}
            <strong className="font-mono text-amber-300 tabular">
              <RollingNumber value={credits} />
            </strong>
          </span>
          {/* Neto de sesión (P1 research): posición neta acumulada,
              verde/roja según vayas ganando o perdiendo. */}
          <span
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-mono font-bold tabular transition-colors duration-300 ${
              sessionNet > 0
                ? 'border-emerald-300/60 bg-emerald-900/50 text-emerald-300'
                : sessionNet < 0
                  ? 'border-red-400/50 bg-red-950/50 text-red-300'
                  : 'border-zinc-700 bg-zinc-900/60 text-zinc-500'
            }`}
            title="Neto de sesión: lo ganado menos lo apostado en esta visita"
          >
            {sessionNet > 0 ? '+' : ''}
            {fmtCredits(sessionNet)}
          </span>
          <BtcTicker onPrice={setBtcPrice} />
          <button
            onClick={() => {
              // Demo cosmética: acredita créditos play-money valuados al
              // precio BTC real del oráculo. Sin dinero real involucrado.
              setCredits((c) => c + START_CREDITS);
              const usd = START_CREDITS / 100; // 1 crédito = USD 0.01 (demo)
              if (btcPrice && btcPrice > 0) {
                const btc = usd / btcPrice;
                setCryptoMsg(
                  `+${fmtCredits(START_CREDITS)} créditos ≈ $${usd.toFixed(0)} ≈ ${btc.toFixed(6)} BTC (demo)`
                );
              } else {
                setCryptoMsg(`+${fmtCredits(START_CREDITS)} créditos (demo)`);
              }
              setTimeout(() => setCryptoMsg(null), 6000);
              casinoAudio.click();
            }}
            className="rounded-md border border-amber-400/50 bg-amber-400/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-amber-300 hover:bg-amber-400/20"
            title="Recarga demo valorada en BTC (play-money, sin dinero real)"
          >
            ₿ Demo
          </button>
          <button
            onClick={resetCredits}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-400 hover:border-amber-400/50 hover:text-amber-300"
          >
            Recargar
          </button>
        </div>
      </header>

      {/* Vitrina 3D — escena WebGL con monedas/fichas/partículas.
          Los premios de ruleta/crash disparan lluvia de monedas acá. */}
      <section className="relative h-44 overflow-hidden rounded-2xl border border-amber-400/25 bg-[radial-gradient(ellipse_at_50%_120%,rgba(16,185,129,0.18),transparent_60%),linear-gradient(180deg,#101014,#0a0a0c)] sm:h-56">
        <CasinoScene3D celebrateKey={panelBurst?.n ?? 0} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-transparent to-zinc-950/40" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-center">
          <BrandMark
            size={52}
            className="casino-float-y drop-shadow-[0_0_18px_rgba(245,197,66,0.5)]"
          />
          <p className="text-[11px] font-black uppercase tracking-[0.5em] text-amber-200/90">
            Provably Fair · RNG comprometido
          </p>
          <p className="text-[10px] uppercase tracking-[0.25em] text-zinc-500">
            slots · ruleta europea · crash — motor certificado B2B
          </p>
        </div>
      </section>

      {/* Catálogo */}
      <section>
        <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.3em] text-zinc-500">
          Catálogo de juegos
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" style={{ perspective: '900px' }}>
          {games.map((g) => (
            <button
              key={g.game_id}
              onClick={() => setSelectedId(g.game_id)}
              className={`group rounded-xl border p-4 text-left transition-all duration-200 ${
                g.game_id === selectedId
                  ? 'border-amber-400/80 bg-gradient-to-b from-amber-400/15 to-transparent shadow-[0_0_25px_rgba(245,197,66,0.2)]'
                  : 'border-zinc-800 bg-zinc-900/60 hover:border-emerald-400/40 hover:shadow-[0_8px_25px_rgba(16,185,129,0.12)] [transform:translateY(-4px)_rotateX(5deg)]'
              }`}
              style={{
                transformStyle: 'preserve-3d',
                ...(g.game_id === selectedId
                  ? { borderColor: `${resolveCasinoSkin(g).colors.primary}cc` }
                  : {}),
              }}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold">{g.name}</span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    g.type === 'slots'
                      ? 'bg-violet-500/20 text-violet-300'
                      : g.type === 'roulette'
                        ? 'bg-red-500/20 text-red-300'
                        : 'bg-sky-500/20 text-sky-300'
                  }`}
                  // Aro sutil del color primario del skin del juego.
                  style={{
                    borderColor: `${resolveCasinoSkin(g).colors.primary}55`,
                    boxShadow: `0 0 10px ${resolveCasinoSkin(g).colors.primary}33`,
                  }}
                >
                  {g.type}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                <span>RTP {(g.rtp_target * 100).toFixed(1)}%</span>
                <span>{g.volatility}</span>
                {g.pot != null && g.pot > 0 && (
                  <span className="ml-auto rounded-full border border-amber-300/60 bg-amber-400/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular">
                    ★ {g.pot.toLocaleString('es-UY')}
                  </span>
                )}
              </div>
              <div className="mt-2 truncate font-mono text-[10px] text-zinc-500" title={g.commit}>
                commit {g.commit.slice(0, 16)}…
              </div>
            </button>
          ))}
          {games.length === 0 && <p className="text-zinc-500">Cargando catálogo…</p>}
        </div>
      </section>

      {/* Juego seleccionado */}
      {selected && (
        <section className={`relative overflow-hidden rounded-2xl border ${skin.sectionClass}`}>
          {gameBg && (
            <>
              {/* Fondo generado por rust-media-sidecar (sovereign render
                  + playbook casino) — decorativo, la matemática no cambia. */}
              <div
                className="absolute inset-0 bg-cover bg-center opacity-50"
                style={{ backgroundImage: `url(${gameBg})` }}
              />
              <div className="absolute inset-0 bg-gradient-to-b from-zinc-950/85 via-zinc-950/75 to-zinc-950/95" />
            </>
          )}
          <div className="relative p-5">
            {/* Celebración de premios en ruleta/crash (slots celebra adentro). */}
            {panelBurst && (
              <ParticleBurst
                key={panelBurst.n}
                burst={panelBurst.n}
                kind={panelBurst.kind}
                intensity={panelBurst.intensity}
                originY={0.6}
              />
            )}
            <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 max-sm:sticky max-sm:bottom-0 max-sm:z-30 max-sm:-mx-5 max-sm:border-t max-sm:border-amber-400/20 max-sm:bg-zinc-950/90 max-sm:px-5 max-sm:py-3 max-sm:backdrop-blur">
              <h2 className="bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-xl font-black uppercase tracking-wider text-transparent">
                {selected.name}
              </h2>
              {slotsCfg?.jackpot && (
                <span
                  className={`rounded-full border px-3 py-0.5 text-xs font-bold ${skin.accentBadgeClass}`}
                >
                  ★ POZO PROGRESIVO
                </span>
              )}
              {slotsCfg?.free_spins && (
                <span className="rounded-full border border-sky-400/50 bg-sky-400/10 px-3 py-0.5 text-xs font-semibold text-sky-300">
                  {slotsCfg.free_spins.spins ?? 6} giros gratis
                </span>
              )}
              {gtype === 'baccarat' ? (
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-zinc-500">
                    Mesa
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        ['player', 'PLAYER', '1:1'],
                        ['banker', 'BANKER', '0.95:1'],
                        ['tie', 'TIE', '8:1'],
                      ] as const
                    ).map(([spot, label, odds]) => {
                      const active = bacSpot === spot;
                      const amount = bacBets[spot] ?? 0;
                      return (
                        <button
                          key={spot}
                          onClick={() => setBacSpot(spot)}
                          className={`flex h-9 flex-col items-center justify-center rounded-lg border-2 px-2.5 font-mono text-[10px] font-bold transition ${
                            active
                              ? 'border-amber-300 bg-amber-400/20 text-amber-100 shadow-[0_0_12px_rgba(245,197,66,0.45)]'
                              : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-zinc-500'
                          }`}
                          title={`${label} paga ${odds}`}
                        >
                          <span className="uppercase tracking-wider">{label}</span>
                          <span className="text-[9px] opacity-70">
                            {odds} · {amount > 0 ? amount : '—'}
                          </span>
                        </button>
                      );
                    })}
                    {[5, 25, 100, 500, 1000].map((v) => (
                      <button
                        key={v}
                        onClick={() => {
                          casinoAudio.chipPlace();
                          setBacBets((b) => ({ ...b, [bacSpot]: (b[bacSpot] ?? 0) + v }));
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-zinc-700 bg-zinc-900 font-mono text-[11px] font-bold text-zinc-300 transition hover:border-amber-400/60 hover:text-amber-200"
                        title={`+${v} a ${bacSpot.toUpperCase()}`}
                      >
                        {v >= 1000 ? '1K' : v}
                      </button>
                    ))}
                    <button
                      onClick={() => setBacBets({})}
                      className="rounded-md border border-red-900/60 px-2 py-1 text-[10px] font-bold uppercase text-red-400 hover:bg-red-950/40"
                    >
                      limpiar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-zinc-500">
                    Apuesta
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[5, 25, 100, 500, 1000].map((v) => (
                      <button
                        key={v}
                        onClick={() => {
                          casinoAudio.chipPlace();
                          setBet(v);
                        }}
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 font-mono text-[11px] font-bold transition ${
                          bet === v ? skin.chipActiveClass : skin.chipIdleClass
                        }`}
                        title={`Apostar ${v}`}
                      >
                        {v >= 1000 ? '1K' : v}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={1}
                    value={bet}
                    onChange={(e) => setBet(Math.max(0, parseInt(e.target.value || '0', 10)))}
                    className="w-20 rounded-lg border border-zinc-600 bg-zinc-950 px-2 py-1.5 text-center font-mono font-semibold text-amber-200"
                  />
                </div>
              )}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.25em] text-zinc-500">
                  Client seed
                </span>
                <input
                  type="text"
                  value={clientSeed}
                  onChange={(e) => setClientSeed(e.target.value)}
                  className="w-36 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-mono text-xs text-emerald-300"
                />
              </div>
              {gtype === 'crash' && (
                <label className="flex items-center gap-2 text-sm">
                  Cashout en
                  <input
                    type="text"
                    value={cashoutMult}
                    placeholder="ej. 2.00"
                    onChange={(e) => setCashoutMult(e.target.value)}
                    className="w-24 rounded-lg border border-zinc-600 bg-zinc-800 px-2 py-1.5 text-center"
                  />
                </label>
              )}
              <button
                onClick={play}
                disabled={!canPlay}
                className={`rounded-xl px-8 py-3 text-base font-black uppercase tracking-widest transition-all duration-200 ${
                  autoOn
                    ? 'border border-zinc-600 bg-zinc-800 text-zinc-400'
                    : 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-emerald-950 shadow-[0_4px_25px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.3)] hover:brightness-110 active:scale-95'
                } disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {busy
                  ? '…'
                  : gtype === 'slots'
                    ? 'Girar'
                    : gtype === 'crash'
                      ? 'Lanzar'
                      : gtype === 'dice'
                        ? 'Lanzar dado'
                        : gtype === 'baccarat'
                          ? 'Repartir'
                          : 'Girar rueda'}
              </button>
              {gtype === 'slots' && (
                <button
                  onClick={() => {
                    const next = !autoOn;
                    setAutoOn(next);
                    autoStopRef.current = !next;
                  }}
                  className={`rounded-xl border px-4 py-3 text-xs font-black uppercase tracking-widest transition ${
                    autoOn
                      ? 'border-red-400/70 bg-red-500/15 text-red-300 shadow-[0_0_15px_rgba(248,113,113,0.3)]'
                      : 'border-amber-400/50 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20'
                  }`}
                >
                  {autoOn ? '■ Auto' : '▶ Auto'}
                </button>
              )}
              {bet > credits && (
                <span className="text-sm text-red-400">
                  Sin créditos — recargá para seguir jugando.
                </span>
              )}
              {/* Host del casino: avatar procedural que reacciona a los
                eventos del juego (frase hardcodeada + opcional LLM). */}
              <CasinoHost
                event={hostEvent.kind}
                message={hostEvent.message}
                tick={hostEvent.n}
                gameName={selected.name}
                skin={skin}
              />
            </div>
            {error && <p className="mb-3 text-sm text-red-400">{error}</p>}
            {cryptoMsg && <p className="mb-3 text-xs font-mono text-amber-300">{cryptoMsg}</p>}

            {/* Fase betting-closed global: "NO MORE BETS" ~450ms antes
                de que la máquina revele el resultado del server. */}
            {bettingClosed && (
              <div className="mb-3 flex justify-center">
                <span className="casino-no-more-bets rounded-lg border-2 border-red-400 bg-red-950/85 px-5 py-1.5 text-sm font-black uppercase tracking-[0.3em] text-red-200 shadow-[0_0_30px_rgba(239,68,68,0.45)]">
                  No more bets
                </span>
              </div>
            )}

            {/* ── SLOTS ── */}
            {gtype === 'slots' && (
              <SlotsMachine
                result={slotsResult}
                spinKey={slotsKey}
                symbolPool={symbolPool}
                paylines={slotsCfg?.paylines}
                wild={slotsCfg?.wild ?? undefined}
                scatter={slotsCfg?.scatter ?? undefined}
                pot={detail?.pot}
                bonusTriggerScatters={Math.min(
                  slotsCfg?.free_spins?.trigger_scatters ?? 99,
                  slotsCfg?.jackpot?.trigger_scatters ?? 99
                )}
                skin={skin}
                reelsCount={slotsCfg?.reels ?? 5}
                rowsCount={slotsCfg?.rows ?? 3}
                onAnimatingChange={setAnimating}
              />
            )}

            {/* ── ROULETTE ── */}
            {gtype === 'roulette' && (
              <div className="space-y-4">
                <div className="mb-2">
                  <p className="mb-2 text-xs text-zinc-400">
                    Tocá cualquier casillero de la mesa para apostar{' '}
                    <span className="font-mono font-bold text-amber-300">{bet}</span> créditos
                    (cambiá el monto con las fichas de arriba).
                  </p>
                  {rouletteBets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {rouletteBets.map((b, i) => (
                        <button
                          key={i}
                          onClick={() => setRouletteBets((prev) => prev.filter((_, j) => j !== i))}
                          className="rounded-full border border-red-800/60 bg-red-950/50 px-2.5 py-1 font-mono text-[10px] text-red-300 hover:bg-red-900/50"
                          title="Quitar apuesta"
                        >
                          {JSON.stringify(b.bet)} · {b.amount} ✕
                        </button>
                      ))}
                      <button
                        onClick={() => setRouletteBets([])}
                        className="rounded-md border border-red-900/60 px-2 py-1 text-[10px] font-bold uppercase text-red-400 hover:bg-red-950/40"
                      >
                        limpiar
                      </button>
                    </div>
                  )}
                </div>
                <RouletteTable
                  result={rouletteResult}
                  history={rouletteHistory}
                  animKey={rouletteKey}
                  skin={skin}
                  bets={rouletteBets}
                  onPlaceBet={addRouletteBet}
                  disabled={busy || animating}
                  onAnimatingChange={setAnimating}
                />
              </div>
            )}

            {/* ── DICE (under/over provably-fair) ── */}
            {gtype === 'dice' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <div className="flex overflow-hidden rounded-lg border border-zinc-700">
                    {(['under', 'over'] as const).map((k) => (
                      <button
                        key={k}
                        onClick={() => setDiceKind(k)}
                        className={`px-4 py-1.5 font-bold uppercase tracking-wider transition-colors ${
                          diceKind === k
                            ? k === 'under'
                              ? 'bg-emerald-500/80 text-emerald-950'
                              : 'bg-red-500/80 text-red-50'
                            : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-zinc-400">
                    target
                    <input
                      type="number"
                      min={2}
                      max={98}
                      value={diceTarget}
                      onChange={(e) =>
                        setDiceTarget(Math.min(98, Math.max(2, parseInt(e.target.value) || 50)))
                      }
                      className="w-16 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-amber-300"
                    />
                    <span className="font-mono text-zinc-500">
                      payout ≈{' '}
                      {(
                        (diceKind === 'under' ? 9900 / diceTarget : 9900 / (100 - diceTarget)) / 100
                      ).toFixed(2)}
                      x
                    </span>
                  </label>
                </div>
                <DiceGame result={diceResult} animKey={diceKey} onAnimatingChange={setAnimating} />
              </div>
            )}

            {/* ── BACCARAT — mesa verde real ── */}
            {gtype === 'baccarat' && (
              <div className="space-y-3">
                {bacTotal > 0 && (
                  <p className="text-center font-mono text-xs text-zinc-400">
                    Total en mesa: <span className="font-bold text-amber-300">{bacTotal}</span>
                    {' · '}PLAYER {bacBets.player ?? 0} · BANKER {bacBets.banker ?? 0} · TIE{' '}
                    {bacBets.tie ?? 0}
                  </p>
                )}
                <BaccaratTable
                  result={bacResult}
                  bets={bacBets}
                  phase={bacPhase}
                  revealKey={bacKey}
                />
              </div>
            )}

            {/* ── CRASH ── */}
            {gtype === 'crash' && (
              <CrashGame
                result={crashResult}
                animKey={crashKey}
                onAnimatingChange={setAnimating}
                history={crashHistory}
              />
            )}

            {/* Fairness */}
            <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-semibold text-zinc-300">Fairness verificable</span>
                {detail && (
                  <span className="font-mono text-zinc-500" title={detail.server_seed_commit}>
                    commit {detail.server_seed_commit.slice(0, 24)}…
                  </span>
                )}
                {lastRound && (
                  <span
                    className="font-mono text-zinc-500"
                    title={`nonce ${lastRound.nonce} · client_seed ${lastRound.client_seed}`}
                  >
                    n{lastRound.nonce} · seed {lastRound.client_seed.slice(0, 12)}…
                  </span>
                )}
                {lastRound && (
                  <button
                    onClick={verify}
                    disabled={busy}
                    className="rounded-lg border border-zinc-600 px-3 py-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
                  >
                    Verificar último round (nonce {lastRound.nonce})
                  </button>
                )}
                {verifyMsg && (
                  <span
                    className={
                      verifyMsg.startsWith('Round verificado')
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }
                  >
                    {verifyMsg}
                  </span>
                )}
              </div>
              {/* RTP en lenguaje llano (P1 research §9): el número que
                  un operador serio muestra siempre junto al dinero. */}
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                <span className="font-semibold text-zinc-400">RTP ~96%</span> — a largo plazo
                recuperás ~96 de cada 100 créditos apostados. El resultado de cada ronda es
                determinista y verificable: el commit de la semilla se publica antes de jugar y
                cualquiera puede reproducir el round con “Verificar”.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
