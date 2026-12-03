import type { CasinoThemeId } from '@/components/ide/casino/skins';

/**
 * gamesData — catálogo ESTÁTICO del lobby /games (estilo GG Poker /
 * PokerStars: rail de categorías + tiles grandes con thumbnail).
 *
 * La API real (`/api/v1/game-dev/casino/games`) requiere x-sidecar-key y
 * NO es llamable desde el browser público. Acá solo hay datos de
 * marketing: nombre, tipo, categoría de lobby, skin y preview visual.
 * Los números de RTP son orientativos del spec ("RTP objetivo") y
 * están etiquetados como tales.
 *
 * Click en cualquier tile → /games/casino (la página casino NO lee
 * searchParams hoy: selecciona el primer juego del backend). Cuando
 * el host soporte `?game=<id>` se puede pasar el id directo.
 */

export type ShowcaseGameType = 'slots' | 'roulette' | 'crash' | 'dice' | 'baccarat';

/** Categorías del rail del lobby (tabs superiores). */
export type GameCategory = 'casino' | 'mesa' | 'arcade';

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  casino: 'Casino',
  mesa: 'Mesa',
  arcade: 'Arcade',
};

export const CATEGORY_ORDER: GameCategory[] = ['casino', 'mesa', 'arcade'];

export interface ShowcaseGame {
  id: string;
  name: string;
  tagline: string;
  type: ShowcaseGameType;
  typeLabel: string;
  category: GameCategory;
  skin: CasinoThemeId;
  /** Iconos de preview para los 3 reels (solo type='slots'). */
  symbols?: [string, string, string];
  /** Número gigante para el thumbnail de type='dice'. */
  diceValue?: number;
  rtp: string;
  volatility: string;
  /** Tile destacado grande del hero/featured strip. */
  featured?: boolean;
  /** Badge extra opcional ("Nuevo", "Próximamente"). */
  badge?: string;
}

export const SHOWCASE_GAMES: ShowcaseGame[] = [
  {
    id: 'jackpot-rush',
    name: 'Jackpot Rush',
    tagline: 'Megaways con pozo progresivo compartido y multiplicador de bonus',
    type: 'slots',
    typeLabel: 'Tragamonedas',
    category: 'casino',
    skin: 'vegas',
    symbols: ['wild_star', 'scatter_diamond', 'seven'],
    rtp: '96.8% RTP objetivo',
    volatility: 'Alta',
    featured: true,
    badge: 'Jackpot',
  },
  {
    id: 'olympus-slots',
    name: 'Olympus Slots',
    tagline: '5 rodillos · 20 líneas · wilds y scatters de la era divina',
    type: 'slots',
    typeLabel: 'Tragamonedas',
    category: 'casino',
    skin: 'olympus',
    symbols: ['zeus', 'wild_star', 'seven'],
    rtp: '96.4% RTP objetivo',
    volatility: 'Media',
  },
  {
    id: 'fruit-reels',
    name: 'Fruit Reels',
    tagline: 'Estilo clásico tropical con giros en cascada',
    type: 'slots',
    typeLabel: 'Tragamonedas',
    category: 'casino',
    skin: 'fruit',
    symbols: ['melon', 'grape', 'lemon'],
    rtp: '96.0% RTP objetivo',
    volatility: 'Baja',
  },
  {
    id: 'vegas-roulette',
    name: 'Vegas Roulette',
    tagline: 'Ruleta europea con historial y mesa completa',
    type: 'roulette',
    typeLabel: 'Ruleta',
    category: 'mesa',
    skin: 'vegas',
    rtp: '97.3% RTP objetivo',
    volatility: 'Baja',
  },
  {
    id: 'olympus-roulette',
    name: 'Olympus Roulette',
    tagline: 'La ruleta clásica con marco dorado y feltro esmeralda',
    type: 'roulette',
    typeLabel: 'Ruleta',
    category: 'mesa',
    skin: 'olympus',
    rtp: '97.3% RTP objetivo',
    volatility: 'Baja',
  },
  {
    id: 'baccarat-pro',
    name: 'Baccarat Pro',
    tagline: 'Mesa verde clásica: Player, Banker, Tie y pairs — estilo GG Poker',
    type: 'baccarat',
    typeLabel: 'Baccarat',
    category: 'mesa',
    skin: 'olympus',
    rtp: '98.9% RTP objetivo',
    volatility: 'Baja',
    badge: 'Nuevo',
  },
  {
    id: 'neon-crash',
    name: 'Neon Crash',
    tagline: 'Curva multiplicadora en tiempo real, cashout instantáneo',
    type: 'crash',
    typeLabel: 'Crash',
    category: 'arcade',
    skin: 'neon',
    rtp: '97.0% RTP objetivo',
    volatility: 'Alta',
  },
  {
    id: 'crypto-crash',
    name: 'Crypto Crash',
    tagline: 'Apuestas en fichas play-money con estética Web3',
    type: 'crash',
    typeLabel: 'Crash',
    category: 'arcade',
    skin: 'crypto',
    rtp: '97.0% RTP objetivo',
    volatility: 'Alta',
  },
  {
    id: 'neon-dice',
    name: 'Neon Dice',
    tagline: 'Under/Over determinista con roll 0-9999 y target ajustable',
    type: 'dice',
    typeLabel: 'Dados',
    category: 'arcade',
    skin: 'neon',
    diceValue: 4827,
    rtp: '99.0% RTP objetivo',
    volatility: 'Elegís vos',
  },
];

export const SKIN_ORDER = ['olympus', 'vegas', 'neon', 'fruit', 'crypto'] as const;
