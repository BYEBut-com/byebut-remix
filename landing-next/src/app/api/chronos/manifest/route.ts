import type { NextRequest } from 'next/server';
import { buildChronosManifest } from '@/lib/chronos-engine';
import { emitAgentTrafficEvent } from '@/utils/agentTraffic';

/**
 * Manifiesto público legible por humanos y agentes IA
 * (Claude, Gemini, Devin, ChatGPT y el swarm ByeBut).
 */
export async function GET(request: NextRequest) {
  const userAgent = request.headers.get('user-agent') || 'unknown';
  const path = request.nextUrl.pathname;
  void emitAgentTrafficEvent({
    userAgent,
    path,
    format: 'json',
    timestamp: new Date().toISOString(),
  });

  return new Response(JSON.stringify(buildChronosManifest(), null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
      'X-Chronos-Protocol': 'chronos-ui-3026',
    },
  });
}
