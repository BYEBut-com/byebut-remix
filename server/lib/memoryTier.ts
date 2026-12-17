/**
 * memoryTier — jerarquía de memoria del sistema (doctrina del silicio).
 *
 * En un CPU la memoria no es un bloque: es una ESCALERA de tiers donde
 * velocidad, capacidad y costo por byte son inversamente proporcionales.
 * Los diseñadores equilibran el sistema completo, no cada componente.
 *
 * ByeBut ya tiene la escalera — estaba implícita. Este módulo la hace
 * CONTRATO: cada tier declara su clase de latencia/capacidad/costo y una
 * función determinista clasifica estado/datos según frecuencia de acceso
 * × tamaño × criticidad.
 *
 *   registers  → contexto de trabajo en caliente (prompt, hot state por request)
 *   l1_cache   → Redis: estado volátil de baja latencia (power, circuit breakers)
 *   l2_cache   → JSONL canónicos / battery RAG: conocimiento caliente local
 *   ram        → Postgres/Supabase: verdad autoritativa consultable
 *   disk       → docs/, reports/, archives: frío, barato, lento
 *
 * Reglas:
 *  - PROMoción: dato accedido >N veces en ventana sube un tier (con tope).
 *  - Evicción: lo frío baja de tier ("sacrificio de contexto" ya existía
 *    como último recurso — esto lo convierte en política declarada).
 *  - El costo de un tier alto es presupuesto de tokens/CPU — mismo
 *    "wattaje" que silicon.rs mide del lado del swarm.
 */

export type MemoryTier = 'registers' | 'l1_cache' | 'l2_cache' | 'ram' | 'disk';

export interface TierSpec {
  tier: MemoryTier;
  /** Clases relativas (1 = mejor). Sirven para comparar trade-offs. */
  latency_class: number; // 5 = nanosegundos-ish, 1 = disco
  capacity_class: number; // 5 = más chico, 1 = más grande
  cost_per_byte: 'very_high' | 'high' | 'medium' | 'low' | 'very_low';
  examples: string[];
}

export const MEMORY_HIERARCHY: readonly TierSpec[] = [
  {
    tier: 'registers',
    latency_class: 5,
    capacity_class: 5,
    cost_per_byte: 'very_high',
    examples: [
      'contexto del prompt por request',
      'estado hot del orchestrator',
      'params de la task actual',
    ],
  },
  {
    tier: 'l1_cache',
    latency_class: 4,
    capacity_class: 4,
    cost_per_byte: 'high',
    examples: ['Redis: power state, circuit breaker, single-flight, TTL caches'],
  },
  {
    tier: 'l2_cache',
    latency_class: 3,
    capacity_class: 3,
    cost_per_byte: 'medium',
    examples: [
      '.agents/training/canonical/*.jsonl',
      '.agents/data/*.json',
      'knowledge/audio-transcripts',
    ],
  },
  {
    tier: 'ram',
    latency_class: 2,
    capacity_class: 2,
    cost_per_byte: 'low',
    examples: ['Supabase: bye_wallets, bye_spend_events, wallet_transfers, usuarios'],
  },
  {
    tier: 'disk',
    latency_class: 1,
    capacity_class: 1,
    cost_per_byte: 'very_low',
    examples: ['docs/', 'reports/', 'STATE_ARCHIVE', 'recordings/'],
  },
] as const;

export function tierSpec(tier: MemoryTier): TierSpec {
  const spec = MEMORY_HIERARCHY.find((t) => t.tier === tier);
  if (!spec) throw new Error(`unknown memory tier: ${tier}`);
  return spec;
}

// ─── Clasificación determinista ───────────────────────────────────────

export interface AccessProfile {
  /** Accesos por hora (promedio reciente). */
  accesses_per_hour: number;
  /** Tamaño en bytes del objeto. */
  size_bytes: number;
  /** ¿Es verdad autoritativa que debe sobrevivir restart? */
  authoritative?: boolean;
  /** ¿Es contexto de una sola request (se descarta al terminar)? */
  ephemeral?: boolean;
}

/**
 * Clasifica un objeto de datos en su tier correcto.
 * Prioridad: ephemeral → registers; authoritative+grande → ram;
 * el resto por frecuencia×tamaño (la escalera velocidad/capacidad/costo).
 */
export function classifyMemory(p: AccessProfile): MemoryTier {
  if (p.ephemeral) return 'registers';
  if (p.authoritative && p.size_bytes > 64 * 1024) return 'ram';
  if (p.accesses_per_hour >= 60 && p.size_bytes <= 1024 * 1024) return 'l1_cache';
  if (p.accesses_per_hour >= 1 && p.size_bytes <= 64 * 1024 * 1024) return 'l2_cache';
  if (p.authoritative) return 'ram';
  return 'disk';
}

/**
 * ¿El objeto debería ser PROMOVIDO un tier?
 * Regla: misma clase de datos, más caliente que su tier actual.
 */
export function shouldPromote(
  current: MemoryTier,
  accessesPerHour: number,
  sizeBytes: number
): boolean {
  const target = classifyMemory({ accesses_per_hour: accessesPerHour, size_bytes: sizeBytes });
  const order: MemoryTier[] = ['disk', 'ram', 'l2_cache', 'l1_cache', 'registers'];
  return order.indexOf(target) > order.indexOf(current);
}

/**
 * Política de evicción: dado un set de archivos del l2_cache (battery),
 * devuelve los mejores candidatos a bajar a `disk` — los más fríos
 * (menos recientes) primero. `now` inyectable para tests.
 */
export function evictionCandidates<T extends { mtime_ms: number; size_bytes: number }>(
  files: T[],
  maxKeepHot: number,
  nowMs: number
): T[] {
  const HOT_WINDOW_MS = 24 * 60 * 60 * 1000;
  const hot = files.filter((f) => nowMs - f.mtime_ms < HOT_WINDOW_MS);
  const cold = files
    .filter((f) => nowMs - f.mtime_ms >= HOT_WINDOW_MS)
    .sort((a, b) => a.mtime_ms - b.mtime_ms); // más viejo primero
  // Conservar hasta maxKeepHot fríos "tibios" (los menos viejos);
  // el resto — la cabeza del sort, lo más frío — baja a disk.
  const keepCold = Math.max(0, maxKeepHot - hot.length);
  return cold.slice(0, cold.length - keepCold);
}

/** Resumen legible del tier para logs/status. */
export function describeTier(tier: MemoryTier): string {
  const s = tierSpec(tier);
  return `${tier}: latency=${s.latency_class}/5 capacity=${s.capacity_class}/5 cost=${s.cost_per_byte}`;
}
