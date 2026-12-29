/**
 * AI Crawler & Agent Traffic Tracking (local, zero-cost, in-memory)
 *
 * Detecta agentes/crawlers de IA conocidos y hits a `/llms.txt` / `/llms-full.txt`
 * sin enviar datos a servicios externos. Pensado para usarse desde
 * `landing-next/src/proxy.ts` y consultarse desde rutas internas de observabilidad.
 */

export interface AiAgentMatch {
  agent: string;
  category: 'training' | 'search' | 'user_fetch' | 'unknown';
}

const AI_AGENT_PATTERNS: ReadonlyArray<{
  name: string;
  category: AiAgentMatch['category'];
  pattern: RegExp;
}> = [
  { name: 'GPTBot', category: 'training', pattern: /GPTBot/i },
  { name: 'OAI-SearchBot', category: 'search', pattern: /OAI-SearchBot/i },
  { name: 'ChatGPT-User', category: 'user_fetch', pattern: /ChatGPT-User/i },
  { name: 'ClaudeBot', category: 'training', pattern: /ClaudeBot/i },
  { name: 'Claude-Web', category: 'user_fetch', pattern: /Claude-Web/i },
  { name: 'anthropic-ai', category: 'training', pattern: /anthropic-ai/i },
  { name: 'PerplexityBot', category: 'search', pattern: /PerplexityBot/i },
  { name: 'Perplexity-User', category: 'user_fetch', pattern: /Perplexity-User/i },
  { name: 'Google-Extended', category: 'training', pattern: /Google-Extended/i },
  { name: 'Bytespider', category: 'training', pattern: /Bytespider/i },
  { name: 'CCBot', category: 'training', pattern: /CCBot/i },
  { name: 'Meta-ExternalAgent', category: 'training', pattern: /Meta-ExternalAgent/i },
  { name: 'Applebot-Extended', category: 'training', pattern: /Applebot-Extended/i },
  { name: 'Amazonbot', category: 'training', pattern: /Amazonbot/i },
  { name: 'Cohere-ai', category: 'training', pattern: /cohere-ai/i },
  { name: 'Diffbot', category: 'training', pattern: /Diffbot/i },
  { name: 'YouBot', category: 'search', pattern: /YouBot/i },
];

export type AiSurface = 'llms' | 'robots' | 'page';

export function detectAiAgent(userAgent: string): AiAgentMatch | null {
  if (!userAgent) return null;
  for (const entry of AI_AGENT_PATTERNS) {
    if (entry.pattern.test(userAgent)) {
      return { agent: entry.name, category: entry.category };
    }
  }
  return null;
}

export function classifyAiSurface(pathname: string): AiSurface {
  if (pathname === '/llms.txt' || pathname === '/llms-full.txt') return 'llms';
  if (pathname === '/robots.txt') return 'robots';
  return 'page';
}

export function isAiRelevantPath(pathname: string): boolean {
  return classifyAiSurface(pathname) !== 'page';
}

interface CounterState {
  totalHits: number;
  llmsHits: number;
  byAgent: Map<string, number>;
  byPath: Map<string, number>;
  lastSeenAt: string | null;
}

const MAX_TRACKED_PATHS = 200;

const state: CounterState = {
  totalHits: 0,
  llmsHits: 0,
  byAgent: new Map(),
  byPath: new Map(),
  lastSeenAt: null,
};

function incrementCapped(map: Map<string, number>, key: string, maxKeys: number): void {
  if (map.has(key)) {
    map.set(key, (map.get(key) ?? 0) + 1);
    return;
  }
  if (map.size >= maxKeys) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, 1);
}

export function recordAiBotHit(params: {
  agent: string;
  pathname: string;
  surface?: AiSurface;
  now?: Date;
}): void {
  const surface = params.surface ?? classifyAiSurface(params.pathname);
  state.totalHits += 1;
  if (surface === 'llms') state.llmsHits += 1;
  incrementCapped(state.byAgent, params.agent, 50);
  incrementCapped(state.byPath, params.pathname, MAX_TRACKED_PATHS);
  state.lastSeenAt = (params.now ?? new Date()).toISOString();
}

export interface AiBotStatsSnapshot {
  totalHits: number;
  llmsHits: number;
  byAgent: Record<string, number>;
  byPath: Record<string, number>;
  lastSeenAt: string | null;
}

export function getAiBotStats(): AiBotStatsSnapshot {
  return {
    totalHits: state.totalHits,
    llmsHits: state.llmsHits,
    byAgent: Object.fromEntries(state.byAgent),
    byPath: Object.fromEntries(state.byPath),
    lastSeenAt: state.lastSeenAt,
  };
}

export function resetAiBotStats(): void {
  state.totalHits = 0;
  state.llmsHits = 0;
  state.byAgent.clear();
  state.byPath.clear();
  state.lastSeenAt = null;
}
