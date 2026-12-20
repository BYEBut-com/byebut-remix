/**
 * ByeBut Bench — runner de benchmarking de endpoints de IA (F1).
 *
 * Ejecuta una suite fija y versionada de prompts contra un endpoint
 * OpenAI-compatible del cliente y produce un scorecard verificable:
 * métricas por item + agregados + score 0-100 con rubric publicado
 * (docs/BENCH_PRODUCT_SPEC.md §5-§6).
 *
 * Reglas duras:
 *  - La api_key del cliente NUNCA se persiste ni se loguea: viaja solo en
 *    el header Authorization del request saliente y no aparece en el
 *    BenchRunResult.
 *  - SSRF guard obligatorio: assertPublicTargetUrl() valida scheme,
 *    credenciales en URL y resuelve DNS exigiendo IPs públicas antes de
 *    cada run (BENCH_ALLOW_PRIVATE_TARGETS=1 habilita http/privadas
 *    solo para dev/tests).
 *  - Determinismo: prompts fijos por suite+version, temperature 0.
 *
 * Persistencia: .agents/data/bench_runs/<run_id>.json (overridable con
 * BENCH_RUNS_DIR para tests). El directorio se crea on-demand.
 */

import axios from 'axios';
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNS_DIR = process.env.BENCH_RUNS_DIR
  ? resolve(process.env.BENCH_RUNS_DIR)
  : join(ROOT, '.agents', 'data', 'bench_runs');

// ─── Suites versionadas (públicas — transparencia = confianza) ──────────────

export interface BenchCheck {
  type: 'exact' | 'contains' | 'not_contains' | 'json_valid' | 'regex' | 'max_words';
  value?: string;
}

export interface BenchPromptItem {
  id: string;
  category: string;
  prompt: string;
  max_tokens: number;
  temperature: 0;
  /**
   * Checks deterministas de calidad (ground-truth). Solo en suites
   * versionadas 'gt_*' — nunca LLM-as-judge (no reproducible).
   */
  checks?: BenchCheck[];
}

export interface BenchSuite {
  id: string;
  version: string;
  description: string;
  items: BenchPromptItem[];
}

const item = (
  id: string,
  category: string,
  prompt: string,
  max_tokens: number,
  checks?: BenchCheck[]
): BenchPromptItem => ({
  id,
  category,
  prompt,
  max_tokens,
  temperature: 0,
  ...(checks ? { checks } : {}),
});

export const BENCH_SUITES: Record<'smoke' | 'standard' | 'quality', BenchSuite> = {
  smoke: {
    id: 'smoke',
    version: 'latency_v1',
    description: 'Smoke test rápido — 3 prompts representativos.',
    items: [
      item(
        'smoke-instruct',
        'instruction_following',
        'Respondé únicamente con la palabra "OK" y nada más.',
        16
      ),
      item(
        'smoke-reason',
        'reasoning',
        'Si un tren sale a las 14:00 y tarda 45 minutos en llegar, ¿a qué hora llega? Respondé solo con la hora en formato HH:MM.',
        32
      ),
      item(
        'smoke-json',
        'structured_output',
        'Devolvé únicamente un JSON válido con las claves {"ciudad": "Montevideo", "pais": "Uruguay"} y nada más.',
        64
      ),
    ],
  },
  standard: {
    id: 'standard',
    version: 'latency_v1',
    description:
      'Suite estándar — 8 prompts fijos que cubren instruction-following, razonamiento, código, factual, JSON y multilingüe.',
    items: [
      item(
        'std-instruct-exact',
        'instruction_following',
        'Write the word "BANANA" exactly once, in uppercase, with no punctuation and no other text.',
        16
      ),
      item(
        'std-reason-math',
        'reasoning',
        'A store sells apples at $2 each and oranges at $3 each. María buys 4 apples and 2 oranges. How much does she pay in total? Answer with just the number.',
        32
      ),
      item(
        'std-code-fizzbuzz',
        'code',
        'Write a Python function `is_even(n)` that returns True if n is even, False otherwise. Output only the code, no explanation.',
        128
      ),
      item(
        'std-factual',
        'factual',
        'What is the capital city of Japan? Answer with just the city name.',
        16
      ),
      item(
        'std-json-strict',
        'structured_output',
        'Respond with ONLY a valid JSON object (no markdown, no explanation) with keys "name" (a string) and "score" (a number between 0 and 100).',
        96
      ),
      item(
        'std-multilingual-es',
        'multilingual',
        'Explicá en una sola oración qué es una API REST.',
        96
      ),
      item(
        'std-instruct-format',
        'instruction_following',
        'List exactly 3 colors, one per line, in lowercase, nothing else.',
        48
      ),
      item(
        'std-reason-logic',
        'reasoning',
        'All bloops are razzies. All razzies are lazzies. Tom is a bloop. Is Tom a lazzy? Answer only "yes" or "no".',
        16
      ),
    ],
  },
  // Suite de calidad (F5): cada item lleva checks deterministas de
  // ground-truth — sin LLM-as-judge, todo verificable por código.
  // Anti-Goodhart: la versión 'gt_v1' es pública pero el corpus de
  // chequeo puede rotar agregando items en versiones futuras sin
  // romper la comparabilidad dentro de la misma versión.
  quality: {
    id: 'quality',
    version: 'gt_v1',
    description:
      'Suite de calidad — 6 prompts con verificación determinista (exact, contains, JSON válido, regex, máx palabras). Mide instruction-following verificable, no latencia.',
    items: [
      item(
        'gt-exact-ready',
        'instruction_following',
        'Reply with exactly the word READY and nothing else.',
        16,
        [{ type: 'exact', value: 'READY' }]
      ),
      item(
        'gt-math-contains',
        'reasoning',
        'What is 6 multiplied by 7? Answer with just the number.',
        16,
        [{ type: 'contains', value: '42' }]
      ),
      item(
        'gt-json-valid',
        'structured_output',
        'Respond with ONLY a valid JSON object with keys "city" (string) and "population" (number). No markdown, no explanation.',
        96,
        [{ type: 'json_valid' }]
      ),
      item(
        'gt-color-regex',
        'instruction_following',
        'Name exactly one primary color (red, blue or yellow). One word only.',
        16,
        [{ type: 'regex', value: '^(red|blue|yellow)[.!]?$' }]
      ),
      item(
        'gt-max-words',
        'instruction_following',
        'Explain what an API is in at most 10 words.',
        64,
        [{ type: 'max_words', value: '10' }]
      ),
      item(
        'gt-not-contains',
        'instruction_following',
        'Say hello in Spanish in one short sentence. Do not use the word "banana" anywhere.',
        48,
        [{ type: 'not_contains', value: 'banana' }]
      ),
    ],
  },
};

/**
 * gt_v2 — corpus rotado de la suite quality (F5+ anti-Goodhart v1).
 * Mide lo mismo que gt_v1 con prompts y checks DIFERENTES: un modelo no
 * puede memorizar el corpus público y seguir sacando 100. Las versiones
 * conviven — la comparabilidad es dentro de cada versión, nunca entre
 * gt_v1 y gt_v2 (misma regla que latency_v1).
 */
export const BENCH_QUALITY_V2: BenchSuite = {
  id: 'quality',
  version: 'gt_v2',
  description:
    'Suite de calidad v2 — corpus rotado: 6 prompts nuevos con checks deterministas equivalentes a gt_v1. Anti-Goodhart: distinta vara, misma vara de medir.',
  items: [
    item(
      'gt2-exact-done',
      'instruction_following',
      'Reply with exactly the word DONE and nothing else.',
      16,
      [{ type: 'exact', value: 'DONE' }]
    ),
    item(
      'gt2-math-contains',
      'reasoning',
      'What is 9 multiplied by 8? Answer with just the number.',
      16,
      [{ type: 'contains', value: '72' }]
    ),
    item(
      'gt2-json-valid',
      'structured_output',
      'Respond with ONLY a valid JSON object with keys "country" (string) and "currency" (string). No markdown, no explanation.',
      96,
      [{ type: 'json_valid' }]
    ),
    item(
      'gt2-fruit-regex',
      'instruction_following',
      'Name exactly one fruit (apple, pear or grape). One word only.',
      16,
      [{ type: 'regex', value: '^(apple|pear|grape)[.!]?$' }]
    ),
    item(
      'gt2-max-words',
      'instruction_following',
      'Explain what a database is in at most 8 words.',
      64,
      [{ type: 'max_words', value: '8' }]
    ),
    item(
      'gt2-not-contains',
      'instruction_following',
      'Say thanks in French in one short sentence. Do not use the word "merci" anywhere.',
      48,
      [{ type: 'not_contains', value: 'merci' }]
    ),
  ],
};

/** Versiones publicadas de la suite quality (rotación anti-Goodhart). */
export const BENCH_QUALITY_VERSIONS: Record<string, BenchSuite> = {
  gt_v1: BENCH_SUITES.quality,
  gt_v2: BENCH_QUALITY_V2,
};

/**
 * Resuelve la suite a ejecutar. `version` solo aplica a quality
 * (gt_v1 default | gt_v2); para smoke/standard se ignora (ya son
 * latency_v1 único).
 */
export function resolveBenchSuite(
  suite: 'smoke' | 'standard' | 'quality',
  version?: string
): BenchSuite {
  if (suite === 'quality' && version && version !== 'gt_v1') {
    const v = BENCH_QUALITY_VERSIONS[version];
    if (!v) {
      throw new BenchTargetError(
        'invalid_target',
        `suite_version "${version}" no existe para quality (publicadas: ${Object.keys(BENCH_QUALITY_VERSIONS).join(', ')})`
      );
    }
    return v;
  }
  return BENCH_SUITES[suite];
}

/** Descriptor de la suite de probes HTTP (F2) — no usa prompts. */
export const BENCH_PROBE_SUITE = {
  id: 'probe',
  version: 'http_probe_v1',
  description:
    'Benchmark de plataforma/proceso — 5 requests HTTP secuenciales contra una URL pública. Mide disponibilidad (status esperado), latencia y stability.',
  probes: 5,
} as const;

// ─── Request schema ─────────────────────────────────────────────────────────

const OpenAICompatibleTargetSchema = z
  .object({
    type: z.literal('openai_compatible'),
    base_url: z.string().url().max(2048),
    model: z.string().min(1).max(200),
    api_key: z.string().min(1).max(500).optional(),
    label: z.string().max(120).optional(),
  })
  .strict();

export const HttpEndpointTargetSchema = z
  .object({
    type: z.literal('http_endpoint'),
    base_url: z.string().url().max(2048),
    path: z.string().max(500).regex(/^\//, 'path debe empezar con /').optional(),
    expected_status: z.number().int().min(100).max(599).optional(),
    label: z.string().max(120).optional(),
  })
  .strict();

export const BenchRunRequestSchema = z
  .object({
    target: z.discriminatedUnion('type', [OpenAICompatibleTargetSchema, HttpEndpointTargetSchema]),
    suite: z.enum(['smoke', 'standard', 'quality', 'probe']).optional().default('standard'),
    /** Versión de corpus para quality (gt_v1 default | gt_v2 — rotación anti-Goodhart). */
    suite_version: z.string().min(1).max(20).optional(),
  })
  .strict()
  .refine((d) => (d.suite === 'probe') === (d.target.type === 'http_endpoint'), {
    message:
      'suite "probe" requiere target.type "http_endpoint"; los targets http_endpoint solo corren suite "probe"',
  })
  .refine(
    (d) =>
      d.suite_version === undefined ||
      (d.suite === 'quality' && ['gt_v1', 'gt_v2'].includes(d.suite_version)),
    { message: 'suite_version solo aplica a suite "quality" con valores gt_v1|gt_v2' }
  );

export type BenchRunRequest = z.infer<typeof BenchRunRequestSchema>;
export type BenchOpenAICompatibleTarget = z.infer<typeof OpenAICompatibleTargetSchema>;
export type BenchHttpEndpointTarget = z.infer<typeof HttpEndpointTargetSchema>;
export type BenchTarget = BenchOpenAICompatibleTarget;

// ─── SSRF guard ──────────────────────────────────────────────────────────────

export class BenchTargetError extends Error {
  code: 'invalid_target' | 'ssrf_blocked';
  constructor(code: 'invalid_target' | 'ssrf_blocked', message: string) {
    super(message);
    this.code = code;
  }
}

function allowPrivateTargets(): boolean {
  return process.env.BENCH_ALLOW_PRIVATE_TARGETS === '1';
}

const PRIVATE_V4: Array<(a: number, b: number, c: number) => boolean> = [
  (a) => a === 0, // 0.0.0.0/8 "this network"
  (a) => a === 10, // 10/8 private
  (a, b) => a === 100 && b >= 64 && b <= 127, // 100.64/10 CGNAT
  (a) => a === 127, // 127/8 loopback
  (a, b) => a === 169 && b === 254, // 169.254/16 link-local
  (a, b) => a === 172 && b >= 16 && b <= 31, // 172.16/12 private
  (a, b, c) => a === 192 && b === 0 && c === 0, // 192.0.0/24 IETF
  (a, b, c) => a === 192 && b === 0 && c === 2, // 192.0.2/24 TEST-NET-1
  (a, b) => a === 192 && b === 168, // 192.168/16 private
  (a, b) => a === 198 && (b === 18 || b === 19), // 198.18/15 benchmark
  (a, b, c) => a === 198 && b === 51 && c === 100, // 198.51.100/24 TEST-NET-2
  (a, b, c) => a === 203 && b === 0 && c === 113, // 203.0.113/24 TEST-NET-3
  (a) => a >= 224, // 224/4 multicast + 240/4 reserved
];

function isPublicIpv4(ip: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return false;
  const parts = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (parts.some((p) => p > 255)) return false;
  const [a = 0, b = 0, c = 0] = parts;
  return !PRIVATE_V4.some((f) => f(a, b, c));
}

/** Expande una IPv6 a 8 hextets (o null si es inválida). */
function expandIpv6(ip: string): number[] | null {
  const s = ip.toLowerCase();
  if (!/^[0-9a-f:.]+$/.test(s) || !s.includes(':')) return null;
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === '') return [];
    const out: number[] = [];
    for (const g of part.split(':')) {
      if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
      out.push(parseInt(g, 16));
    }
    return out;
  };
  const left = parse(halves[0] ?? '');
  const right = halves.length === 2 ? parse(halves[1] ?? '') : [];
  if (left === null || right === null) return null;
  if (halves.length === 1) {
    return left.length === 8 ? left : null;
  }
  const missing = 8 - left.length - right.length;
  if (missing < 1) return null;
  return [...left, ...new Array(missing).fill(0), ...right];
}

function isPublicIpv6(ip: string): boolean {
  const h = expandIpv6(ip);
  if (!h) return false;
  // IPv4-mapeada ::ffff:a.b.c.d → validar la v4 embebida.
  if (h.slice(0, 5).every((x) => x === 0) && h[5] === 0xffff) {
    const v4 = `${(h[6] ?? 0) >> 8}.${(h[6] ?? 0) & 0xff}.${(h[7] ?? 0) >> 8}.${(h[7] ?? 0) & 0xff}`;
    return isPublicIpv4(v4);
  }
  const allZero = h.every((x) => x === 0);
  if (allZero) return false; // :: unspecified
  if (h.slice(0, 7).every((x) => x === 0) && h[7] === 1) return false; // ::1 loopback
  const h0 = h[0] ?? 0;
  if ((h0 & 0xfe00) === 0xfc00) return false; // fc00::/7 unique-local
  if ((h0 & 0xffc0) === 0xfe80) return false; // fe80::/10 link-local
  if (h0 === 0x2001 && h[1] === 0x0db8) return false; // 2001:db8::/32 doc
  if ((h0 & 0xff00) === 0xff00) return false; // ff00::/8 multicast
  return true;
}

export function isPublicIp(ip: string): boolean {
  const bare = ip.replace(/^\[|\]$/g, '');
  if (bare.includes(':')) return isPublicIpv6(bare);
  return isPublicIpv4(bare);
}

/**
 * Valida que base_url sea un target permitido para benchmarking.
 * Devuelve la URL normalizada (sin trailing slash, sin query/fragment).
 * Lanza BenchTargetError('invalid_target'|'ssrf_blocked').
 */
export async function assertPublicTargetUrl(baseUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new BenchTargetError('invalid_target', 'base_url no es una URL válida');
  }
  if (url.username || url.password) {
    throw new BenchTargetError('invalid_target', 'base_url no puede incluir credenciales');
  }
  const allowPrivate = allowPrivateTargets();
  if (!allowPrivate && url.protocol !== 'https:') {
    throw new BenchTargetError('invalid_target', 'base_url debe usar https://');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new BenchTargetError('invalid_target', 'base_url debe ser http(s)://');
  }
  if (allowPrivate) return url;

  const host = url.hostname.replace(/^\[|\]$/g, '');
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new BenchTargetError('invalid_target', `no se pudo resolver el host: ${host}`);
  }
  if (addresses.length === 0) {
    throw new BenchTargetError('invalid_target', `host sin registros DNS: ${host}`);
  }
  for (const { address } of addresses) {
    if (!isPublicIp(address)) {
      throw new BenchTargetError(
        'ssrf_blocked',
        `el host resuelve a una dirección no pública (${address})`
      );
    }
  }
  return url;
}

// ─── Ejecución de suite ──────────────────────────────────────────────────────

export interface BenchQualityGrade {
  passed: number;
  total: number;
  failed: string[];
}

export interface BenchItemResult {
  id: string;
  category: string;
  latency_ms: number;
  http_status: number | null;
  ok: boolean;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  finish_reason: string | null;
  model_returned: string | null;
  error: string | null;
  /** Presente solo en suites con checks deterministas (gt_*). */
  quality?: BenchQualityGrade;
}

export interface BenchScoreComponent {
  weight: number;
  score: number;
  detail: string;
}

/** Componentes del rubric según suite: latency_v1 (avail/speed/tokens), gt_v1 (+quality), http_probe_v1 (avail/speed). */
export type BenchScoreBreakdown = Record<string, BenchScoreComponent>;

export interface BenchRunResult {
  run_id: string;
  suite: string;
  suite_version: string;
  target: {
    type: string;
    base_url: string;
    model?: string;
    path?: string;
    expected_status?: number;
    label?: string;
  };
  status: 'completed' | 'failed';
  aggregates: {
    items_total: number;
    items_ok: number;
    success_rate: number;
    latency_ms: {
      min: number | null;
      p50: number | null;
      p95: number | null;
      max: number | null;
      mean: number | null;
    };
    tokens_per_sec_median: number | null;
    wall_ms: number;
    started_at: string;
    finished_at: string;
  };
  score: number | null;
  score_breakdown: BenchScoreBreakdown | null;
  items: BenchItemResult[];
  error?: string;
}

const ITEM_TIMEOUT_MS = 45_000;
const MAX_BODY_BYTES = 1024 * 1024;

function percentile(sorted: number[], p: number): number | null {
  if (sorted.length === 0) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)] ?? null;
}

function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[mid] ?? null)
    : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/**
 * Grade determinista de una respuesta contra checks de ground-truth.
 * Reglas publicadas (spec §6): exact = trim === value (case-sensitive);
 * contains/not_contains = case-insensitive; json_valid = JSON.parse OK
 * y resultado objeto; regex = test sobre trim (case-insensitive);
 * max_words = word count ≤ value.
 */
export function gradeContent(content: string, checks: BenchCheck[]): BenchQualityGrade {
  const failed: string[] = [];
  let passed = 0;
  checks.forEach((c, idx) => {
    const label = `${c.type}${c.value !== undefined ? `:${c.value}` : ''}`;
    let ok = false;
    try {
      switch (c.type) {
        case 'exact':
          ok = content.trim() === c.value;
          break;
        case 'contains':
          ok = content.toLowerCase().includes(String(c.value).toLowerCase());
          break;
        case 'not_contains':
          ok = !content.toLowerCase().includes(String(c.value).toLowerCase());
          break;
        case 'json_valid': {
          const parsed = JSON.parse(content);
          ok = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
          break;
        }
        case 'regex':
          ok = new RegExp(String(c.value), 'i').test(content.trim());
          break;
        case 'max_words': {
          const n = content.trim().split(/\s+/).filter(Boolean).length;
          ok = n <= Number(c.value);
          break;
        }
      }
    } catch {
      ok = false;
    }
    if (ok) passed += 1;
    else failed.push(`${idx}:${label}`);
  });
  return { passed, total: checks.length, failed };
}

function speedScoreForP95(p95: number, maxScore: number): { score: number; detail: string } {
  // Escalas publicadas: latency_v1 (max 40) y gt_v1 (max 20) comparten tiers.
  const tiers =
    maxScore === 40
      ? [
          [750, 40],
          [1500, 32],
          [3000, 24],
          [6000, 14],
          [Infinity, 6],
        ]
      : [
          [750, 20],
          [1500, 16],
          [3000, 12],
          [6000, 7],
          [Infinity, 3],
        ];
  for (const [limit, score] of tiers) {
    if (p95 <= (limit as number)) {
      return {
        score: score as number,
        detail: `p95 ${Math.round(p95)}ms ≤ ${limit === Infinity ? '∞' : `${limit}ms`}`,
      };
    }
  }
  return { score: tiers[tiers.length - 1]?.[1] ?? 0, detail: `p95 ${Math.round(p95)}ms` };
}

/**
 * Rubric de score publicado:
 *  - latency_v1 (smoke/standard): availability 30 + speed 40 + tokens 30.
 *  - gt_v1 (quality): availability 20 + quality 60 + speed 20.
 */
export function computeBenchScore(items: BenchItemResult[]): {
  score: number;
  breakdown: BenchScoreBreakdown;
} {
  const total = items.length || 1;
  const okCount = items.filter((i) => i.ok).length;
  const successRate = okCount / total;
  const hasQuality = items.some((i) => i.quality);

  const latencies = items
    .map((i) => i.latency_ms)
    .filter((v): v is number => typeof v === 'number' && v > 0)
    .sort((a, b) => a - b);
  const p95 = percentile(latencies, 95) ?? 0;

  if (hasQuality) {
    const checksTotal = items.reduce((s, i) => s + (i.quality?.total ?? 0), 0);
    const checksPassed = items.reduce((s, i) => s + (i.quality?.passed ?? 0), 0);
    const qualityRate = checksTotal > 0 ? checksPassed / checksTotal : 0;
    const availabilityScore = Math.round(successRate * 20 * 100) / 100;
    const qualityScore = Math.round(qualityRate * 60 * 100) / 100;
    const speed = speedScoreForP95(p95, 20);
    const score = Math.round(availabilityScore + qualityScore + speed.score);
    return {
      score,
      breakdown: {
        availability: {
          weight: 20,
          score: availabilityScore,
          detail: `success_rate ${(successRate * 100).toFixed(1)}% (${okCount}/${total})`,
        },
        quality: {
          weight: 60,
          score: qualityScore,
          detail: `checks ${(qualityRate * 100).toFixed(1)}% (${checksPassed}/${checksTotal})`,
        },
        speed: { weight: 20, score: speed.score, detail: speed.detail },
      },
    };
  }

  const tokPerSec = items
    .filter((i) => i.ok && i.prompt_tokens != null && i.completion_tokens != null)
    .map((i) => {
      const totalTok = (i.prompt_tokens ?? 0) + (i.completion_tokens ?? 0);
      return i.latency_ms > 0 ? (totalTok / i.latency_ms) * 1000 : 0;
    })
    .filter((v) => v > 0)
    .sort((a, b) => a - b);
  const tokMedian = median(tokPerSec);

  const availabilityScore = Math.round(successRate * 30 * 100) / 100;
  const speed = speedScoreForP95(p95, 40);

  let tokScore: number;
  let tokDetail: string;
  if (tokMedian == null) {
    tokScore = 0;
    tokDetail = 'el target no reporta usage de tokens (campo usage ausente)';
  } else if (tokMedian >= 60) {
    tokScore = 30;
    tokDetail = `tokens/s mediana ${tokMedian.toFixed(1)} ≥ 60`;
  } else if (tokMedian >= 30) {
    tokScore = 24;
    tokDetail = `tokens/s mediana ${tokMedian.toFixed(1)} ≥ 30`;
  } else if (tokMedian >= 15) {
    tokScore = 18;
    tokDetail = `tokens/s mediana ${tokMedian.toFixed(1)} ≥ 15`;
  } else if (tokMedian >= 6) {
    tokScore = 10;
    tokDetail = `tokens/s mediana ${tokMedian.toFixed(1)} ≥ 6`;
  } else {
    tokScore = 4;
    tokDetail = `tokens/s mediana ${tokMedian.toFixed(1)} < 6`;
  }

  const score = Math.round(availabilityScore + speed.score + tokScore);
  return {
    score,
    breakdown: {
      availability: {
        weight: 30,
        score: availabilityScore,
        detail: `success_rate ${(successRate * 100).toFixed(1)}% (${okCount}/${total})`,
      },
      speed: { weight: 40, score: speed.score, detail: speed.detail },
      tokens_efficiency: { weight: 30, score: tokScore, detail: tokDetail },
    },
  };
}

/**
 * Rubric http_probe_v1 (F2): availability 60 (tasa de status esperado)
 * + speed 40 (p95 con tiers propios de HTTP: ≤250/600/1500/4000ms).
 */
export function computeProbeScore(items: BenchItemResult[]): {
  score: number;
  breakdown: BenchScoreBreakdown;
} {
  const total = items.length || 1;
  const okCount = items.filter((i) => i.ok).length;
  const successRate = okCount / total;
  const latencies = items
    .map((i) => i.latency_ms)
    .filter((v): v is number => typeof v === 'number' && v > 0)
    .sort((a, b) => a - b);
  const p95 = percentile(latencies, 95) ?? 0;

  const availabilityScore = Math.round(successRate * 60 * 100) / 100;
  const tiers: Array<[number, number]> = [
    [250, 40],
    [600, 34],
    [1500, 26],
    [4000, 16],
    [Infinity, 6],
  ];
  let speedScore = tiers[tiers.length - 1]?.[1] ?? 0;
  let speedDetail = `p95 ${Math.round(p95)}ms`;
  for (const [limit, s] of tiers) {
    if (p95 <= limit) {
      speedScore = s;
      speedDetail = `p95 ${Math.round(p95)}ms ≤ ${limit === Infinity ? '∞' : `${limit}ms`}`;
      break;
    }
  }
  return {
    score: Math.round(availabilityScore + speedScore),
    breakdown: {
      availability: {
        weight: 60,
        score: availabilityScore,
        detail: `expected_status rate ${(successRate * 100).toFixed(1)}% (${okCount}/${total})`,
      },
      speed: { weight: 40, score: speedScore, detail: speedDetail },
    },
  };
}

/**
 * Ejecuta una suite contra un endpoint OpenAI-compatible.
 * NO persiste nada — devuelve el BenchRunResult; la persistencia del run
 * (status running → completed/failed) la hace el caller con los helpers
 * writeBenchRun/getBenchRun/listBenchRuns.
 */
export async function runBenchSuite(opts: {
  target: BenchTarget;
  suite: 'smoke' | 'standard' | 'quality';
  /** Versión de suite para quality (gt_v1 default | gt_v2). Ignorado en smoke/standard. */
  suite_version?: string;
  run_id: string;
}): Promise<BenchRunResult> {
  const { target, suite, run_id } = opts;
  const suiteDef = resolveBenchSuite(suite, opts.suite_version);
  const startedAt = new Date();
  const wallStart = Date.now();

  // Defensa en profundidad: el caller ya validó, pero el runner es
  // exportable — nunca se ejecuta un target sin SSRF check.
  const url = await assertPublicTargetUrl(target.base_url);
  const base = url.toString().replace(/\/+$/, '');

  const items: BenchItemResult[] = [];
  for (const p of suiteDef.items) {
    const t0 = Date.now();
    let latency = 0;
    let httpStatus: number | null = null;
    let ok = false;
    let promptTokens: number | null = null;
    let completionTokens: number | null = null;
    let finishReason: string | null = null;
    let modelReturned: string | null = null;
    let error: string | null = null;
    let contentText: string | null = null;

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (target.api_key) headers['Authorization'] = `Bearer ${target.api_key}`;
      const res = await axios.post(
        `${base}/chat/completions`,
        {
          model: target.model,
          messages: [{ role: 'user', content: p.prompt }],
          temperature: p.temperature,
          max_tokens: p.max_tokens,
        },
        {
          headers,
          timeout: ITEM_TIMEOUT_MS,
          maxRedirects: 0,
          maxContentLength: MAX_BODY_BYTES,
          maxBodyLength: MAX_BODY_BYTES,
          validateStatus: () => true,
        }
      );
      latency = Date.now() - t0;
      httpStatus = res.status;
      const data = res.data as any;
      const choice = data?.choices?.[0];
      const content = choice?.message?.content;
      contentText = typeof content === 'string' ? content : null;
      promptTokens = data?.usage?.prompt_tokens ?? null;
      completionTokens = data?.usage?.completion_tokens ?? null;
      finishReason = choice?.finish_reason ?? null;
      modelReturned = typeof data?.model === 'string' ? data.model : null;
      ok =
        res.status >= 200 &&
        res.status < 300 &&
        contentText !== null &&
        contentText.trim().length > 0;
      if (!ok && error === null) {
        error = res.status >= 400 ? `http_${res.status}` : 'empty_content';
      }
    } catch (e) {
      latency = Date.now() - t0;
      const ax = e as any;
      httpStatus = ax?.response?.status ?? null;
      error = ax?.code === 'ECONNABORTED' ? 'timeout' : 'request_failed';
    }

    items.push({
      id: p.id,
      category: p.category,
      latency_ms: latency,
      http_status: httpStatus,
      ok,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      finish_reason: finishReason,
      model_returned: modelReturned,
      error,
      // Checks solo se gradean sobre contenido real: una respuesta vacía
      // o un request fallido no puede "pasar" not_contains/max_words
      // por vacío — se marcan todos los checks como fallidos.
      ...(p.checks?.length
        ? {
            quality:
              contentText === null || contentText.trim() === ''
                ? {
                    passed: 0,
                    total: p.checks.length,
                    failed: p.checks.map((_, idx) => `${idx}:no_content`),
                  }
                : gradeContent(contentText, p.checks),
          }
        : {}),
    });
  }

  const finishedAt = new Date();
  const okCount = items.filter((i) => i.ok).length;
  const { score, breakdown } = computeBenchScore(items);

  return {
    run_id,
    suite,
    suite_version: suiteDef.version,
    target: {
      type: target.type,
      base_url: base,
      model: target.model,
      ...(target.label ? { label: target.label } : {}),
    },
    status: 'completed',
    aggregates: buildAggregates(items, Date.now() - wallStart, startedAt, finishedAt),
    score,
    score_breakdown: breakdown,
    items,
  };
}

function buildAggregates(
  items: BenchItemResult[],
  wallMs: number,
  startedAt: Date,
  finishedAt: Date
): BenchRunResult['aggregates'] {
  const latencies = items.map((i) => i.latency_ms).sort((a, b) => a - b);
  const totalTokens = items.reduce(
    (s, i) => s + (i.prompt_tokens ?? 0) + (i.completion_tokens ?? 0),
    0
  );
  const okCount = items.filter((i) => i.ok).length;
  return {
    items_total: items.length,
    items_ok: okCount,
    success_rate: items.length ? okCount / items.length : 0,
    latency_ms: {
      min: latencies[0] ?? null,
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
      max: latencies[latencies.length - 1] ?? null,
      mean: latencies.length
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : null,
    },
    tokens_per_sec_median:
      totalTokens > 0 && latencies.length > 0
        ? Math.round((totalTokens / latencies.reduce((a, b) => a + b, 0)) * 1000 * 100) / 100
        : null,
    wall_ms: wallMs,
    started_at: startedAt.toISOString(),
    finished_at: finishedAt.toISOString(),
  };
}

const PROBE_TIMEOUT_MS = 15_000;

/**
 * F2 — benchmark de plataforma/proceso: N requests HTTP secuenciales
 * (GET) contra una URL pública del cliente. Mide disponibilidad real
 * (status esperado), latencia y estabilidad. No ejecuta payloads.
 */
export async function runProbeSuite(opts: {
  target: BenchHttpEndpointTarget;
  run_id: string;
}): Promise<BenchRunResult> {
  const { target, run_id } = opts;
  const startedAt = new Date();
  const wallStart = Date.now();

  const url = await assertPublicTargetUrl(target.base_url);
  const base = url.toString().replace(/\/+$/, '');
  const path = target.path ?? '/';
  const expectedStatus = target.expected_status ?? 200;
  const probeUrl = `${base}${path}`;

  const items: BenchItemResult[] = [];
  for (let i = 0; i < BENCH_PROBE_SUITE.probes; i += 1) {
    const t0 = Date.now();
    let latency = 0;
    let httpStatus: number | null = null;
    let ok = false;
    let error: string | null = null;
    try {
      const res = await axios.get(probeUrl, {
        timeout: PROBE_TIMEOUT_MS,
        maxRedirects: 0,
        maxContentLength: MAX_BODY_BYTES,
        validateStatus: () => true,
      });
      latency = Date.now() - t0;
      httpStatus = res.status;
      ok = res.status === expectedStatus;
      if (!ok) error = `status_${res.status}_expected_${expectedStatus}`;
    } catch (e) {
      latency = Date.now() - t0;
      const ax = e as any;
      httpStatus = ax?.response?.status ?? null;
      error = ax?.code === 'ECONNABORTED' ? 'timeout' : 'request_failed';
    }
    items.push({
      id: `probe-${i + 1}`,
      category: 'http_probe',
      latency_ms: latency,
      http_status: httpStatus,
      ok,
      prompt_tokens: null,
      completion_tokens: null,
      finish_reason: null,
      model_returned: null,
      error,
    });
  }

  const finishedAt = new Date();
  const okCount = items.filter((i) => i.ok).length;
  const { score, breakdown } = computeProbeScore(items);

  return {
    run_id,
    suite: BENCH_PROBE_SUITE.id,
    suite_version: BENCH_PROBE_SUITE.version,
    target: {
      type: 'http_endpoint',
      base_url: base,
      path,
      expected_status: expectedStatus,
      ...(target.label ? { label: target.label } : {}),
    },
    status: 'completed',
    aggregates: buildAggregates(items, Date.now() - wallStart, startedAt, finishedAt),
    score,
    score_breakdown: breakdown,
    items,
  };
}

// ─── Persistencia de runs ────────────────────────────────────────────────────

/** Registro persistido de un run — 'running'/'failed' pueden ser parciales. */
export interface BenchRunRecord {
  run_id: string;
  organization_id: string;
  status: 'running' | 'completed' | 'failed';
  suite?: string;
  suite_version?: string;
  target?: BenchRunResult['target'];
  aggregates?: BenchRunResult['aggregates'];
  score?: number | null;
  score_breakdown?: BenchRunResult['score_breakdown'];
  items?: BenchRunResult['items'];
  error?: string;
  certificate?: BenchCertificate;
  monitor_id?: string;
  created_at: string;
}

/**
 * Certificado commit-reveal (F4): el run se compromete al beacon de
 * entropía ANTES de ejecutarse (params_hash + nonce derivado del run_id)
 * y al completar se publica report_hash = sha256 del reporte. Un
 * verificador externo puede comprobar que los parámetros estaban
 * fijados antes del run y que el reporte no fue alterado después.
 */
export interface BenchCertificate {
  scheme: 'commit-reveal-v1';
  commitment_id: string;
  commitment: string;
  beacon_source: string;
  beacon_pulse_id?: string;
  beacon_time?: string;
  /** Output público del pulso del beacon — permite recomputar el commitment externamente. */
  beacon_output?: string;
  committed_at: string;
  params_hash: string;
  report_hash: string | null;
  reveal_endpoint: string;
}

/** JSON canónico (claves ordenadas recursivamente) para hashing estable. */
export function benchCanonicalJson(value: unknown): string {
  const sortValue = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sortValue);
    if (v && typeof v === 'object') {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .filter(([, val]) => val !== undefined)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, val]) => [k, sortValue(val)])
      );
    }
    return v;
  };
  return JSON.stringify(sortValue(value));
}

export function benchSha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * Hash de los parámetros del run (suite + descriptor público del target,
 * NUNCA la api_key). Se commitea al beacon antes de ejecutar.
 */
export function computeBenchParamsHash(
  target: BenchRunResult['target'],
  suite: string,
  suiteVersion?: string
): string {
  return benchSha256Hex(
    benchCanonicalJson({
      suite,
      ...(suiteVersion ? { suite_version: suiteVersion } : {}),
      target,
    })
  );
}

/**
 * Hash del reporte final: score + breakdown + agregados + items. Es lo
 * que el certificado publica como report_hash al completar el run.
 */
export function computeBenchReportHash(run: {
  score: number | null;
  score_breakdown: BenchRunResult['score_breakdown'];
  aggregates: BenchRunResult['aggregates'];
  items: BenchRunResult['items'];
}): string {
  return benchSha256Hex(
    benchCanonicalJson({
      score: run.score,
      score_breakdown: run.score_breakdown,
      aggregates: run.aggregates,
      items: run.items,
    })
  );
}

/** Secret del commit-reveal: derivado de campos públicos del run. */
export function benchCertificateSecret(runId: string, paramsHash: string): string {
  return `${runId}:${paramsHash}`;
}

function runPath(runId: string): string {
  // run_id viene de crypto.randomUUID() — sanitizar igual por las dudas.
  const safe = runId.replace(/[^a-zA-Z0-9_-]/g, '');
  return join(RUNS_DIR, `${safe}.json`);
}

export async function writeBenchRun(run: BenchRunRecord): Promise<void> {
  mkdirSync(RUNS_DIR, { recursive: true });
  writeFileSync(runPath(run.run_id), JSON.stringify(run, null, 2), 'utf8');
}

export async function getBenchRun(runId: string): Promise<BenchRunRecord | null> {
  const p = runPath(runId);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as BenchRunRecord;
  } catch {
    return null;
  }
}

export async function listBenchRuns(
  organizationId: string,
  limit = 50
): Promise<Array<Record<string, unknown>>> {
  if (!existsSync(RUNS_DIR)) return [];
  const files = readdirSync(RUNS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => join(RUNS_DIR, f));
  const runs: BenchRunRecord[] = [];
  for (const f of files) {
    try {
      const r = JSON.parse(readFileSync(f, 'utf8')) as BenchRunRecord;
      if (r.organization_id === organizationId) runs.push(r);
    } catch {
      // archivo corrupto — se saltea
    }
  }
  runs.sort((a, b) => {
    const ta = a.aggregates?.started_at ?? a.created_at ?? '';
    const tb = b.aggregates?.started_at ?? b.created_at ?? '';
    return tb.localeCompare(ta);
  });
  return runs.slice(0, Math.min(limit, 50)).map((r) => ({
    run_id: r.run_id,
    status: r.status,
    suite: r.suite ?? null,
    score: r.score ?? null,
    started_at: r.aggregates?.started_at ?? r.created_at ?? null,
    wall_ms: r.aggregates?.wall_ms ?? null,
  }));
}

/**
 * Runs asociados a un monitor (F2+ uptime): historial completo con score
 * y status, ordenado descendente. Org-scoped.
 */
export async function listRunsByMonitor(
  organizationId: string,
  monitorId: string,
  limit = 100
): Promise<Array<Record<string, unknown>>> {
  if (!existsSync(RUNS_DIR)) return [];
  const files = readdirSync(RUNS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => join(RUNS_DIR, f));
  const runs: BenchRunRecord[] = [];
  for (const f of files) {
    try {
      const r = JSON.parse(readFileSync(f, 'utf8')) as BenchRunRecord;
      if (r.organization_id === organizationId && r.monitor_id === monitorId) runs.push(r);
    } catch {
      // corrupto — se saltea
    }
  }
  runs.sort((a, b) => {
    const ta = a.aggregates?.started_at ?? a.created_at ?? '';
    const tb = b.aggregates?.started_at ?? b.created_at ?? '';
    return tb.localeCompare(ta);
  });
  const slice = runs.slice(0, Math.min(limit, 200));
  const ok = slice.filter((r) => r.status === 'completed').length;
  const scores = slice
    .map((r) => r.score)
    .filter((s): s is number => typeof s === 'number')
    .sort((a, b) => a - b);
  return [
    {
      monitor_id: monitorId,
      total_checks: slice.length,
      ok: slice.filter((r) => r.status === 'completed').length,
      failed: slice.filter((r) => r.status !== 'completed').length,
      success_rate: slice.length ? ok / slice.length : null,
      score_median: scores.length ? scores[Math.floor(scores.length / 2)] : null,
      latest: slice[0]
        ? {
            run_id: slice[0].run_id,
            status: slice[0].status,
            score: slice[0].score ?? null,
            at: slice[0].aggregates?.started_at ?? slice[0].created_at ?? null,
          }
        : null,
    },
    ...slice.map((r) => ({
      run_id: r.run_id,
      status: r.status,
      score: r.score ?? null,
      at: r.aggregates?.started_at ?? r.created_at ?? null,
      error: r.error ?? null,
    })),
  ];
}
