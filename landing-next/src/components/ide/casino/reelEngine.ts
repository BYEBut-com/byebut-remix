/**
 * reelEngine — motor de rodillos propio, cero dependencias.
 *
 * Reemplaza el patrón "strip + CSS transition" por un modelo de
 * velocidad continua por rodillo, como los reel engines de la industria
 * (pixi-reels / sparkgametech), pero ~15KB y sin framework:
 *
 *  - Perfil de velocidad por rodillo: accel suave → crucero → decelera
 *    → (opcional) creep lento de anticipación → frenada final → settle
 *    con bounce amortiguado.
 *  - Tracks compilados a 240Hz: la posición es una tabla de lookup —
 *    determinista, barata de samplear y fácil de testear.
 *  - Clock inyectable: los tests y el replay visual usan un clock manual.
 *  - rAF propio con dt implícito (la tabla ya integra el tiempo): si la
 *    pestaña se oculta y vuelve, el rodillo salta a la posición correcta
 *    sin "teletransportar símbolos" — el estado es función del tiempo.
 *
 * La matemática del juego NUNCA pasa por acá: el strip es cosmético
 * (fillers aleatorios); la ventana final muestra el grid del engine.
 */

export const REEL_SAMPLE_HZ = 240;

/** Spec de un rodillo para un giro. */
export interface ReelTrackSpec {
  /** Símbolos del strip virtual — se indexa con módulo (índices negativos OK). */
  strip: string[];
  /** Posición inicial en celdas (float, puede ser negativa). */
  from: number;
  /** Posición final en celdas: la ventana visible queda en `to`. */
  to: number;
  /** Duración del giro en ms (sin delay ni settle). */
  duration: number;
  /** Delay de arranque escalonado en ms (stagger entre rodillos). */
  delay?: number;
  /** ms de frenado final (default 430). */
  decelMs?: number;
  /**
   * Tramo "creep": velocidad lenta sostenida antes de la frenada final.
   * Es la anticipación de scatter/bonus — el rodillo sigue girando pero
   * a ~ratio× velocidad de crucero mientras sube la tensión.
   */
  creep?: { ms: number; ratio: number };
  /** Amplitud del settle/bounce post-stop en celdas (default 0.13 ≈ 10px). */
  bounceCells?: number;
  /** Se dispara una vez cuando el rodillo llega a `to` (para SFX/UI). */
  onStop?: () => void;
}

export interface ReelEngineEvents {
  /** pos en celdas (float), speed en celdas/segundo. */
  onFrame: (reel: number, pos: number, speed: number) => void;
  onStop?: (reel: number) => void;
  onDone: () => void;
}

export interface CompiledReelTrack {
  spec: ReelTrackSpec;
  /** Posición en celdas por sample (índice = t*HZ). */
  samples: Float32Array;
  /** Índice del sample donde el rodillo llega a `to` (antes del bounce). */
  durIdx: number;
}

const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smooth = (u: number) => u * u * (3 - 2 * u);

/**
 * Compila un spec en una tabla de posiciones. Función pura — testeable
 * sin DOM ni rAF.
 *
 * Perfil de velocidad normalizado (pico = 1):
 *   accel: smoothstep 0→1 en `ta`
 *   cruise: 1 durante `tc`
 *   sin creep: decel (1-u)^1.8 en `td`
 *   con creep: decel suave 1→ratio en td1, plateau `ratio` por creepMs,
 *              decel ratio→0 en td2
 * El pico se escala para que la distancia total sea exactamente `to - from`.
 */
export function buildReelTrack(spec: ReelTrackSpec): CompiledReelTrack {
  const HZ = REEL_SAMPLE_HZ;
  const D = spec.to - spec.from;
  const T = Math.max(0.016, spec.duration / 1000); // segundos

  const ta = Math.min(0.11, T * 0.09);
  const tdTotal = Math.min((spec.decelMs ?? 430) / 1000, T * 0.55);
  const creepMs = Math.min((spec.creep?.ms ?? 0) / 1000, Math.max(0, T - ta - tdTotal));
  const creepR = spec.creep?.ratio ?? 0.1;
  const td1 = creepMs > 0 ? tdTotal * 0.5 : tdTotal;
  const td2 = creepMs > 0 ? tdTotal * 0.5 : 0;
  const tc = Math.max(0.04, T - ta - td1 - creepMs - td2);

  const vAt = (t: number): number => {
    if (t < ta) return smooth(t / ta);
    if (t < ta + tc) return 1;
    if (creepMs > 0) {
      const t1 = ta + tc;
      if (t < t1 + td1) {
        const u = (t - t1) / td1;
        return 1 - (1 - creepR) * smooth(u);
      }
      if (t < t1 + td1 + creepMs) return creepR;
      const u = clamp01((t - t1 - td1 - creepMs) / td2);
      return creepR * (1 - u) * (1 - u);
    }
    const u = clamp01((t - ta - tc) / tdTotal);
    return Math.pow(1 - u, 1.8);
  };

  // Primera pasada con pico=1 para medir la "distancia unidad" y derivar vmax.
  const n = Math.max(1, Math.ceil(T * HZ));
  let distUnit = 0;
  for (let i = 1; i <= n; i++) distUnit += vAt(i / HZ) / HZ;
  const vmax = distUnit > 0 ? D / distUnit : 0; // celdas por segundo

  const durIdx = n;
  const bounceN = Math.round(0.19 * HZ); // ~190ms de settle
  const A = spec.bounceCells ?? 0.13;
  const samples = new Float32Array(n + bounceN + 1);

  let pos = spec.from;
  samples[0] = pos;
  for (let i = 1; i <= n; i++) {
    pos += (vAt(i / HZ) * vmax) / HZ;
    samples[i] = pos;
  }
  // Snap exacto al final del giro (el integral puede derivar por redondeo).
  samples[n] = spec.to;
  // Bounce amortiguado: overshoot hacia adelante + oscilación decreciente.
  for (let j = 1; j <= bounceN; j++) {
    const u = j / bounceN;
    const extra = A * Math.sin(u * Math.PI * 2.2) * Math.exp(-u * 3.6);
    samples[n + j] = spec.to + extra;
  }
  samples[n + bounceN] = spec.to;

  return { spec, samples, durIdx };
}

interface InternalTrack extends CompiledReelTrack {
  reel: number;
  startAt: number; // ms en el clock inyectado
  stopped: boolean;
  done: boolean;
}

/**
 * Scheduler de rodillos: un solo rAF atiende todos los tracks activos.
 * `pos` es función pura del tiempo → pausa/reanudación gratis y replay
 * determinista con clock manual.
 */
export class ReelEngine {
  private tracks: InternalTrack[] = [];
  private raf = 0;
  private events: ReelEngineEvents | null = null;
  private readonly clock: () => number;

  constructor(clock?: () => number) {
    this.clock =
      clock ??
      (() =>
        typeof performance !== 'undefined' ? performance.now() : Date.now());
  }

  /** Lanza un nuevo set de tracks (cancela el anterior si seguía vivo). */
  start(specs: ReelTrackSpec[], events: ReelEngineEvents): void {
    this.stop();
    const now = this.clock();
    this.tracks = specs.map((spec, reel) => ({
      ...buildReelTrack(spec),
      reel,
      startAt: now + (spec.delay ?? 0),
      stopped: false,
      done: false,
    }));
    this.events = events;
    this.raf = requestAnimationFrame(this.frame);
  }

  /**
   * Detiene el scheduler. Dispara `onDone` si había tracks vivos: las
   * promesas de `spinReels` deben resolver siempre (un giro interrumpido
   * no puede dejar awaits colgados).
   */
  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    const ev = this.events;
    this.events = null;
    this.tracks = [];
    ev?.onDone?.();
  }

  private frame = (): void => {
    const now = this.clock();
    let allDone = true;

    for (const tr of this.tracks) {
      const idxF = ((now - tr.startAt) / 1000) * REEL_SAMPLE_HZ;
      if (idxF < 0) {
        allDone = false;
        continue;
      }
      const last = tr.samples.length - 2;
      const i0 = Math.min(Math.max(0, Math.floor(idxF)), last);
      const f = Math.min(1, Math.max(0, idxF - i0));
      const pos = tr.samples[i0] + (tr.samples[i0 + 1] - tr.samples[i0]) * f;
      const speed = (tr.samples[i0 + 1] - tr.samples[i0]) * REEL_SAMPLE_HZ;
      this.events?.onFrame(tr.reel, pos, speed);

      if (!tr.stopped && idxF >= tr.durIdx) {
        tr.stopped = true;
        tr.spec.onStop?.();
        this.events?.onStop?.(tr.reel);
      }
      if (idxF >= tr.samples.length - 1) tr.done = true;
      else allDone = false;
    }

    if (allDone) {
      const ev = this.events;
      this.events = null; // evita doble onDone cuando stop() corre abajo
      ev?.onDone();
      this.stop();
      return;
    }
    this.raf = requestAnimationFrame(this.frame);
  };
}
