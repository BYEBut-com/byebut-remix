/**
 * skins.ts — sistema de SKINS/TEMAS del casino ByeBut Games.
 *
 * Cada manifest de juego puede declarar `theme`/`skin` (o el game_id/name
 * lo implica) y `resolveCasinoSkin()` mapea eso a una paleta + clases.
 * La matemática del engine NO cambia: solo marco, fichas de apuesta,
 * badges y gradientes. Las clases Tailwind son literales (JIT-safe).
 *
 * Temas:
 *  - olympus: dorado/griego premium (default, look actual).
 *  - vegas:   rojo + crema, casino clásico.
 *  - neon:    cyber/nocturno cyan-violeta.
 *  - fruit:   tropical naranja/verde/rosa.
 */

export type CasinoThemeId = 'olympus' | 'vegas' | 'neon' | 'fruit' | 'crypto';

export interface CasinoSkinColors {
  /** Color principal del tema (hex). */
  primary: string;
  /** Versión rgba suave del primary para brillos/degradados. */
  primarySoft: string;
  secondary: string;
  accent: string;
  danger: string;
}

export interface CasinoSkin {
  id: CasinoThemeId;
  label: string;
  colors: CasinoSkinColors;
  /** Clases del marco exterior de SlotsMachine (estado idle). */
  machineFrameClass: string;
  /** CSS `background` completo del cuerpo de la máquina. */
  machineBg: string;
  /** Clases del gradiente interno de cada reel. */
  reelClass: string;
  /** Badge del pozo progresivo. */
  potBadgeClass: string;
  /** Botones de ficha de apuesta (activo / inactivo). */
  chipActiveClass: string;
  chipIdleClass: string;
  /** Badge de jackpot / datos destacados del panel. */
  accentBadgeClass: string;
  /** Borde de la sección del juego seleccionado. */
  sectionClass: string;
  /** Color del halo del CasinoHost. */
  hostGlow: string;
}

export const CASINO_SKINS: Record<CasinoThemeId, CasinoSkin> = {
  olympus: {
    id: 'olympus',
    label: 'Olympus',
    colors: {
      primary: '#F5C542',
      primarySoft: 'rgba(245,197,66,0.35)',
      secondary: '#10B981',
      accent: '#FDE68A',
      danger: '#F87171',
    },
    machineFrameClass:
      'border-zinc-700 shadow-[inset_0_2px_24px_rgba(0,0,0,0.85),0_0_0_1px_rgba(245,197,66,0.15)]',
    machineBg:
      'radial-gradient(ellipse at 50% 0%, rgba(16,185,129,0.14), transparent 60%), linear-gradient(180deg, #18181b 0%, #0c0c0e 100%)',
    reelClass: 'from-zinc-950 via-emerald-950/40 to-zinc-950',
    potBadgeClass:
      'border-amber-300/70 bg-gradient-to-b from-amber-400/25 to-amber-600/10 text-amber-200 shadow-[0_0_20px_rgba(245,197,66,0.3)]',
    chipActiveClass:
      'border-amber-300 bg-amber-400/25 text-amber-200 shadow-[0_0_12px_rgba(245,197,66,0.4)]',
    chipIdleClass: 'border-zinc-600 bg-zinc-800 text-zinc-400 hover:border-zinc-400',
    accentBadgeClass: 'border-amber-400/60 bg-amber-400/10 text-amber-300',
    sectionClass: 'border-zinc-700',
    hostGlow: '#F5C542',
  },

  vegas: {
    id: 'vegas',
    label: 'Vegas',
    colors: {
      primary: '#EF4444',
      primarySoft: 'rgba(239,68,68,0.35)',
      secondary: '#FDE68A',
      accent: '#F5C542',
      danger: '#F87171',
    },
    machineFrameClass:
      'border-red-900/80 shadow-[inset_0_2px_24px_rgba(0,0,0,0.85),0_0_28px_rgba(239,68,68,0.3)]',
    machineBg:
      'radial-gradient(ellipse at 50% 0%, rgba(239,68,68,0.18), transparent 60%), linear-gradient(180deg, #1c0a0a 0%, #0c0505 100%)',
    reelClass: 'from-zinc-950 via-red-950/50 to-zinc-950',
    potBadgeClass:
      'border-red-300/70 bg-gradient-to-b from-red-500/25 to-red-900/10 text-red-200 shadow-[0_0_20px_rgba(239,68,68,0.35)]',
    chipActiveClass:
      'border-red-300 bg-red-500/30 text-red-100 shadow-[0_0_12px_rgba(239,68,68,0.5)]',
    chipIdleClass: 'border-red-900/60 bg-red-950/60 text-red-200/70 hover:border-red-400',
    accentBadgeClass: 'border-red-400/60 bg-red-500/10 text-red-300',
    sectionClass: 'border-red-900/70',
    hostGlow: '#EF4444',
  },

  neon: {
    id: 'neon',
    label: 'Neon',
    colors: {
      primary: '#22D3EE',
      primarySoft: 'rgba(34,211,238,0.35)',
      secondary: '#A78BFA',
      accent: '#F0ABFC',
      danger: '#FB7185',
    },
    machineFrameClass:
      'border-cyan-500/50 shadow-[inset_0_2px_24px_rgba(0,0,0,0.85),0_0_32px_rgba(34,211,238,0.35)]',
    machineBg:
      'radial-gradient(ellipse at 50% 0%, rgba(34,211,238,0.16), transparent 60%), linear-gradient(180deg, #0a0f1e 0%, #05070f 100%)',
    reelClass: 'from-zinc-950 via-cyan-950/40 to-zinc-950',
    potBadgeClass:
      'border-cyan-300/70 bg-gradient-to-b from-cyan-400/25 to-cyan-800/10 text-cyan-200 shadow-[0_0_20px_rgba(34,211,238,0.35)]',
    chipActiveClass:
      'border-cyan-300 bg-cyan-400/20 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.5)]',
    chipIdleClass: 'border-cyan-900/60 bg-cyan-950/50 text-cyan-200/60 hover:border-cyan-400',
    accentBadgeClass: 'border-cyan-400/50 bg-cyan-400/10 text-cyan-300',
    sectionClass: 'border-cyan-900/60',
    hostGlow: '#22D3EE',
  },

  fruit: {
    id: 'fruit',
    label: 'Fruit',
    colors: {
      primary: '#F97316',
      primarySoft: 'rgba(249,115,22,0.35)',
      secondary: '#4ADE80',
      accent: '#F472B6',
      danger: '#EF4444',
    },
    machineFrameClass:
      'border-orange-700/70 shadow-[inset_0_2px_24px_rgba(0,0,0,0.85),0_0_28px_rgba(249,115,22,0.3)]',
    machineBg:
      'radial-gradient(ellipse at 50% 0%, rgba(74,222,128,0.14), transparent 60%), linear-gradient(180deg, #0f1a12 0%, #0a0f0c 100%)',
    reelClass: 'from-zinc-950 via-orange-950/40 to-zinc-950',
    potBadgeClass:
      'border-orange-300/70 bg-gradient-to-b from-orange-400/25 to-orange-800/10 text-orange-200 shadow-[0_0_20px_rgba(249,115,22,0.35)]',
    chipActiveClass:
      'border-orange-300 bg-orange-400/25 text-orange-100 shadow-[0_0_12px_rgba(249,115,22,0.45)]',
    chipIdleClass:
      'border-orange-900/60 bg-orange-950/50 text-orange-200/60 hover:border-orange-400',
    accentBadgeClass: 'border-orange-400/50 bg-orange-400/10 text-orange-300',
    sectionClass: 'border-orange-900/60',
    hostGlow: '#FB923C',
  },

  // Crypto/futurista — acentos Bitcoin/Binance (play-money, cosmético).
  crypto: {
    id: 'crypto',
    label: 'Crypto',
    colors: {
      primary: '#F0B90B',
      primarySoft: 'rgba(240,185,11,0.35)',
      secondary: '#00D4AA',
      accent: '#8B9DFF',
      danger: '#FF5C7A',
    },
    machineFrameClass:
      'border-amber-400/60 shadow-[inset_0_2px_24px_rgba(0,0,0,0.85),0_0_36px_rgba(240,185,11,0.4)]',
    machineBg:
      'radial-gradient(ellipse at 50% 0%, rgba(240,185,11,0.18), transparent 60%), linear-gradient(180deg, #0d0f14 0%, #07080c 100%)',
    reelClass: 'from-zinc-950 via-amber-950/40 to-zinc-950',
    potBadgeClass:
      'border-amber-300/70 bg-gradient-to-b from-amber-400/25 to-amber-700/10 text-amber-200 shadow-[0_0_24px_rgba(240,185,11,0.45)]',
    chipActiveClass:
      'border-amber-300 bg-amber-400/20 text-amber-100 shadow-[0_0_14px_rgba(240,185,11,0.55)]',
    chipIdleClass: 'border-amber-900/60 bg-amber-950/50 text-amber-200/60 hover:border-amber-400',
    accentBadgeClass: 'border-amber-400/50 bg-amber-400/10 text-amber-300',
    sectionClass: 'border-amber-900/60',
    hostGlow: '#F0B90B',
  },
};

export interface CasinoSkinInput {
  game_id?: string | null;
  name?: string | null;
  type?: string | null;
  /** Campo `theme`/`skin` del manifest del juego (si el backend lo expone). */
  theme?: string | null;
  skin?: string | null;
}

/**
 * Resolución del tema, en orden de prioridad:
 *  1. `theme`/`skin` explícito del manifest (match por substring del id).
 *  2. Patrones sobre game_id + name (fallback por nombre).
 *  3. Default `olympus` (el look dorado actual).
 */
export function resolveCasinoSkin(input: CasinoSkinInput): CasinoSkin {
  const explicit = `${input.theme ?? ''} ${input.skin ?? ''}`.toLowerCase();
  if (explicit.trim()) {
    for (const id of Object.keys(CASINO_SKINS) as CasinoThemeId[]) {
      if (explicit.includes(id)) return CASINO_SKINS[id];
    }
  }

  const hay = `${input.game_id ?? ''} ${input.name ?? ''}`.toLowerCase();
  const patterns: [RegExp, CasinoThemeId][] = [
    [/crypto|bitcoin|btc|binance|satoshi|web3|blockchain|token/, 'crypto'],
    [/neon|cyber|night|matrix|synth|arcade|tron/, 'neon'],
    [/vegas|classic|retro|ruby|crimson|jackpot_|_777|777/, 'vegas'],
    [/fruit|tropical|cherry|melon|lemon|grape|bar_|_bar/, 'fruit'],
    [/olympus|greek|zeus|poseidon|athena|ares|hermes|pegasus|apollo|hades|aphrodite/, 'olympus'],
  ];
  for (const [re, id] of patterns) {
    if (re.test(hay)) return CASINO_SKINS[id];
  }
  return CASINO_SKINS.olympus;
}
