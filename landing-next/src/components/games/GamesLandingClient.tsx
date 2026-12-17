'use client';

/**
 * GamesLandingClient — LOBBY de ByeBut Games (/games).
 *
 * Estilo GG Poker / PokerStars con identidad propia:
 *  - Top bar sticky: BrandMark + "BYEBUT GAMES" + rail de categorías
 *    (Todos/Casino/Mesa/Arcade) + búsqueda global + "Jugar demo →".
 *  - Featured strip: 1 tile grande (Jackpot Rush) con gradiente del
 *    skin + CasinoScene3D de fondo (única instancia, lazy) + CTA.
 *  - Grid de tiles tipo casino lobby con thumbnails por tipo de juego.
 *  - Preview estático de la mesa de baccarat (BaccaratTable).
 *  - "Provably Fair" compacto (commit→verify en 3 pasos), strip de
 *    skins, footer play-money/B2B + BtcTicker en la top bar.
 *
 * Los datos son estáticos (la API casino requiere x-sidecar-key).
 * Click en tiles → /games/casino (sin query param: la página casino
 * no lee searchParams todavía).
 */

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Dices,
  Layers,
  Lock,
  Search,
  ShieldCheck,
  Spade,
  Table2,
  type LucideIcon,
} from 'lucide-react';
import { BrandMark } from '@/components/ide/casino/BrandMark';
import { BtcTicker } from '@/components/ide/casino/BtcTicker';
import { ParticleBurst } from '@/components/ide/casino/ParticleBurst';
import { SlotIcon } from '@/components/ide/casino/symbols';
import { BaccaratTable } from '@/components/ide/casino/BaccaratTable';
import type { BaccaratRoundResult } from '@/components/ide/casino/BaccaratTable';
import { casinoAudio } from '@/lib/casinoAudio';
import { CASINO_SKINS } from '@/components/ide/casino/skins';
import { GameCard } from './GameCard';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  SHOWCASE_GAMES,
  SKIN_ORDER,
  type GameCategory,
} from './gamesData';

const CasinoScene3DLazy = dynamic(
  () => import('@/components/ide/casino/CasinoScene3D').then((m) => m.CasinoScene3D),
  { ssr: false }
);

function tick() {
  casinoAudio.resume();
  casinoAudio.click();
}

const CATEGORY_ICONS: Record<'all' | GameCategory, LucideIcon> = {
  all: Layers,
  casino: Dices,
  mesa: Table2,
  arcade: Spade,
};

const FAIRNESS_STEPS = [
  {
    n: '01',
    title: 'Commit',
    body: 'Publicamos server_seed_commit = blake3(server_seed) antes de la primera jugada. El seed queda sellado.',
  },
  {
    n: '02',
    title: 'Round',
    body: 'Cada ronda deriva de blake3(server_seed | client_seed | nonce). Tu client_seed lo elegís vos.',
  },
  {
    n: '03',
    title: 'Verify',
    body: 'Reproducís cualquier ronda vía API de verificación; al rotar revelamos el seed para auditoría.',
  },
];

/** Resultado de muestra para la preview estática de la mesa. */
const BACCARAT_DEMO: BaccaratRoundResult = {
  playerCards: [
    { rank: '8', suit: 'hearts' },
    { rank: 'K', suit: 'clubs' },
    { rank: '3', suit: 'diamonds' },
  ],
  bankerCards: [
    { rank: 'Q', suit: 'spades' },
    { rank: '7', suit: 'hearts' },
    { rank: '4', suit: 'diamonds' },
  ],
  playerTotal: 1,
  bankerTotal: 1,
  winner: 'tie',
};

export function GamesLandingClient() {
  const [tab, setTab] = useState<'all' | GameCategory>('all');
  const [query, setQuery] = useState('');
  const [burst, setBurst] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setBurst(1), 500);
    return () => window.clearTimeout(t);
  }, []);

  const featured = useMemo(() => SHOWCASE_GAMES.find((g) => g.featured) ?? SHOWCASE_GAMES[0], []);
  const featuredSkin = CASINO_SKINS[featured.skin];

  const gridGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHOWCASE_GAMES.filter((g) => {
      if (g.id === featured.id) return false;
      if (tab !== 'all' && g.category !== tab) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q) ||
        g.typeLabel.toLowerCase().includes(q)
      );
    });
  }, [tab, query, featured.id]);

  return (
    <div className="relative min-h-screen bg-[#0c0c0e] text-white">
      {/* ══ TOP BAR / RAIL ══ */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/80 bg-[#0c0c0e]/85">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 sm:px-6">
          <Link href="/games" className="flex shrink-0 items-center gap-2.5" onMouseEnter={tick}>
            <BrandMark size={34} />
            <span className="hidden text-sm font-bold uppercase tracking-[0.28em] text-amber-200 sm:inline">
              ByeBut <span className="text-emerald-400">Games</span>
            </span>
          </Link>

          {/* Tabs de categoría */}
          <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Categorías">
            {(['all', ...CATEGORY_ORDER] as const).map((c) => {
              const Icon = CATEGORY_ICONS[c];
              const active = tab === c;
              return (
                <button
                  key={c}
                  onClick={() => {
                    tick();
                    setTab(c);
                  }}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                    active
                      ? 'bg-emerald-500/15 text-amber-200 shadow-[inset_0_0_0_1px_rgba(245,197,66,0.4)]'
                      : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {c === 'all' ? 'Todos' : CATEGORY_LABELS[c]}
                </button>
              );
            })}
          </nav>

          {/* Búsqueda global */}
          <div className="relative ml-auto hidden min-w-0 flex-1 max-w-xs md:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={tick}
              placeholder="Buscar juegos…"
              className="w-full rounded-lg border border-zinc-700/80 bg-zinc-900/70 py-2 pl-9 pr-3 text-xs text-zinc-200 placeholder-zinc-500 outline-none transition-colors focus:border-emerald-500/60"
            />
          </div>

          <BtcTicker />

          <Link
            href="/games/casino"
            onMouseEnter={tick}
            className="hidden shrink-0 items-center gap-1.5 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-bold uppercase tracking-wider text-zinc-950 shadow-[0_0_20px_rgba(245,197,66,0.3)] transition-all hover:brightness-110 sm:inline-flex"
          >
            Jugar demo
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      {/* ══ FEATURED / HERO ══ */}
      <section className="relative overflow-hidden border-b border-zinc-800/70">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,rgba(16,185,129,0.22),transparent_55%),radial-gradient(ellipse_at_85%_110%,rgba(245,197,66,0.12),transparent_50%),linear-gradient(180deg,#0c0c0e_0%,#101014_100%)]" />
        <div className="absolute inset-0 opacity-70">
          <CasinoScene3DLazy />
        </div>
        <ParticleBurst burst={burst} kind="sparks" intensity={0.4} originX={0.5} originY={0.95} />
        <div className="pointer-events-none absolute inset-0 bg-zinc-900 from-transparent via-transparent to-[#0c0c0e]" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-14 sm:px-6">
          <div className="mb-8 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.35em] text-emerald-400">
              Lobby · Play-money
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-5xl">
              <span className="text-emerald-400">BYEBUT GAMES</span>
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-400">
              Tragamonedas, mesas y arcade con fairness verificable. Elegí tu juego y jugá la demo.
            </p>
          </div>

          {/* Onboarding rápido */}
          <div className="mx-auto mb-5 flex max-w-4xl flex-wrap items-center justify-center gap-2 text-xs text-zinc-300">
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
              1. Elegí categoría o juego
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
              2. Probá en modo play-money
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1">
              3. Auditá cada ronda con blake3 commit-reveal
            </span>
          </div>

          {/* Featured tile grande */}
          <Link
            href="/games/casino"
            onMouseEnter={tick}
            className="group relative mx-auto flex max-w-4xl flex-col overflow-hidden rounded-xl border transition-transform duration-300 hover:-translate-y-1 sm:flex-row"
            style={{
              borderColor: `${featuredSkin.colors.primary}66`,
              background: `linear-gradient(120deg, ${featuredSkin.machineBg}, rgba(12,12,14,0.92) 70%)`,
              boxShadow: `0 0 0 1px ${featuredSkin.colors.primarySoft}, 0 30px 80px -30px ${featuredSkin.colors.primarySoft}`,
            }}
          >
            {/* Thumbnail del featured */}
            <div className="relative flex items-center justify-center px-8 py-8 sm:w-2/5">
              <div
                className={`flex items-center justify-center gap-2 rounded-2xl border p-4 ${featuredSkin.machineFrameClass}`}
                style={{ background: featuredSkin.machineBg }}
              >
                {(featured.symbols ?? ['wild_star', 'seven', 'bell']).map((sym, i) => (
                  <div
                    key={i}
                    className={`flex h-16 w-16 items-center justify-center rounded-xl bg-zinc-900 sm:h-20 sm:w-20 ${featuredSkin.reelClass}`}
                  >
                    <SlotIcon
                      id={sym}
                      size={48}
                      className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]"
                    />
                  </div>
                ))}
              </div>
              {featured.badge && (
                <span
                  className="absolute left-4 top-4 rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em]"
                  style={{
                    borderColor: featuredSkin.colors.primary,
                    color: featuredSkin.colors.accent,
                    background: 'rgba(0,0,0,0.55)',
                  }}
                >
                  {featured.badge}
                </span>
              )}
            </div>

            {/* Copy + CTA */}
            <div className="flex flex-1 flex-col justify-center gap-3 p-6 sm:p-10">
              <p
                className="text-[10px] font-bold uppercase tracking-[0.3em]"
                style={{ color: featuredSkin.colors.primary }}
              >
                Destacado · {featured.typeLabel} · {featuredSkin.label}
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
                {featured.name}
              </h2>
              <p className="max-w-md text-sm leading-relaxed text-zinc-300">{featured.tagline}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-zinc-600 bg-zinc-900/80 px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                  {featured.rtp}
                </span>
                <span className="rounded-md border border-zinc-600 bg-zinc-900/80 px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                  Volatilidad {featured.volatility}
                </span>
                <span className="rounded-md border border-emerald-500/50 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  Provably Fair
                </span>
              </div>
              <div className="mt-4">
                <span
                  className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold uppercase tracking-wider text-zinc-950 transition-all group-hover:brightness-110"
                  style={{
                    background: `linear-gradient(180deg, ${featuredSkin.colors.accent}, ${featuredSkin.colors.primary})`,
                    boxShadow: `0 0 28px ${featuredSkin.colors.primarySoft}`,
                  }}
                >
                  Jugar ahora
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </div>
          </Link>
        </div>
      </section>

      {/* ══ LOBBY GRID ══ */}
      <section className="border-b border-zinc-800/70">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          {/* Búsqueda mobile */}
          <div className="relative mb-6 md:hidden">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar juegos…"
              className="w-full rounded-lg border border-zinc-700/80 bg-zinc-900/70 py-2.5 pl-10 pr-3 text-sm text-zinc-200 placeholder-zinc-500 outline-none focus:border-emerald-500/60"
            />
          </div>

          <div className="mb-8 flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-emerald-400">
                Sala principal
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                Todos los juegos
              </h2>
            </div>
            <p className="hidden text-xs text-zinc-500 sm:block">
              {gridGames.length} título{gridGames.length === 1 ? '' : 's'}
              {tab !== 'all' ? ` · ${CATEGORY_LABELS[tab]}` : ''}
              {query ? ` · "${query}"` : ''}
            </p>
          </div>

          {gridGames.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-700 py-16 text-center">
              <Search className="mx-auto h-8 w-8 text-zinc-600" />
              <p className="mt-3 text-sm text-zinc-400">No hay juegos para ese filtro.</p>
              <button
                onClick={() => {
                  setTab('all');
                  setQuery('');
                }}
                className="mt-3 text-xs font-bold uppercase tracking-wider text-amber-300 hover:text-amber-200"
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {gridGames.map((g) => (
                <GameCard key={g.id} game={g} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ══ BACCARAT TABLE PREVIEW ══ */}
      <section className="border-b border-zinc-800/70 bg-zinc-950/60">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="mb-8 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-emerald-400">
              Mesa en vivo · próximamente
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Baccarat Pro</h2>
            <p className="mx-auto mt-2 max-w-lg text-sm text-zinc-400">
              La mesa verde llega al lobby: Player, Banker y Tie con odds de casino real. Esta es la
              vista previa del tapete.
            </p>
          </div>
          <BaccaratTable
            result={BACCARAT_DEMO}
            phase="result"
            bets={{ player: 500, banker: 1000, tie: 100 }}
            className="mx-auto"
          />
        </div>
      </section>

      {/* ══ PROVABLY FAIR (compacto) ══ */}
      <section className="border-b border-zinc-800/70">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="mb-10 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-emerald-400">
              Fairness verificable
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              Commit → Round → Verify
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {FAIRNESS_STEPS.map((s) => (
              <div key={s.n} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
                <span className="text-2xl font-bold text-emerald-400">{s.n}</span>
                <h3 className="mt-2 flex items-center gap-2 text-base font-bold text-white">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  {s.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">{s.body}</p>
              </div>
            ))}
          </div>

          {/* Skins strip */}
          <div className="mt-12">
            <p className="text-center text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-500">
              Skins por tema — la matemática no cambia
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {SKIN_ORDER.map((id) => {
                const s = CASINO_SKINS[id];
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-2 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-1.5 text-xs font-semibold text-zinc-200"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{
                        background: s.colors.primary,
                        boxShadow: `0 0 8px ${s.colors.primary}`,
                      }}
                    />
                    {s.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ══ FOOTER / DISCLAIMER ══ */}
      <footer className="bg-[#0a0a0c]">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-4 px-4 py-10 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandMark size={40} />
            <div className="text-left">
              <p className="text-sm font-bold uppercase tracking-[0.25em] text-amber-200">
                ByeBut Games
              </p>
              <p className="text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                Play-money · B2B · Provably fair
              </p>
            </div>
          </div>
          <p className="max-w-3xl text-center text-[11px] leading-relaxed text-zinc-500">
            <strong className="text-zinc-400">Play-money / B2B.</strong> ByeBut Games es una
            plataforma de juegos para operadores licenciados: las fichas de la demo no tienen valor
            monetario y este sitio no ofrece apuestas con dinero real. El operador licenciado asume
            sus obligaciones regulatorias (KYC/AML, geolocalización, límites de apuesta, edad
            mínima). Todos los juegos usan RNG comprometido verificable (commit-reveal blake3).
          </p>
          <p className="flex items-center gap-1.5 text-[11px] text-zinc-600">
            <Lock className="h-3 w-3" />© {new Date().getFullYear()} ByeBut · byebut.com · Sin
            dinero real
          </p>
        </div>
      </footer>
    </div>
  );
}
