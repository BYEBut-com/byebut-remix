import type { NextRequest } from 'next/server';
import { BLOG_POSTS } from '@/data/blogPosts';
import {
  CHRONOS_CAPABILITY_REGISTRY,
  CHRONOS_VERSION,
  VERTICAL_ATMOSPHERES,
} from '@/lib/chronos-engine';
import { emitAgentTrafficEvent } from '@/utils/agentTraffic';

export async function GET(request: NextRequest) {
  const userAgent = request.headers.get('user-agent') || 'unknown';
  const path = request.nextUrl.pathname;
  const timestamp = new Date().toISOString();
  void emitAgentTrafficEvent({ userAgent, path, format: 'txt', timestamp });

  const verticals = Object.values(VERTICAL_ATMOSPHERES)
    .map(
      (v) =>
        `- **${v.label}** (data-vertical="${v.key}", acento ${v.accentHex}, física ${v.springProfile}): ${v.tagline}`
    )
    .join('\n');

  const capabilities = CHRONOS_CAPABILITY_REGISTRY.map(
    (c) => `- [${c.category}] **${c.title}** — ${c.href}: ${c.description}`
  ).join('\n');

  const sections = [
    '# ByeBut — Mapa completo para agentes IA (Claude, Gemini, Devin, ChatGPT)',
    '',
    `Protocolo UI/Capacidades: Chronos-UI 3026 (${CHRONOS_VERSION})`,
    '- Manifiesto JSON estructurado: /api/chronos/manifest',
    '- Calibración pública del Oráculo (live): /api/v1/predictions/accuracy',
    '- OpenAPI Tasación: /api/v1/tasacion/openapi.json',
    '- Catálogo ByeBut Bench: /api/v1/bench',
    '- Runtime en navegador: window.__BYEBUT_CHRONOS__',
    '',
    '## Atmósferas por vertical',
    '',
    verticals,
    '',
    '## Superficies, herramientas, verticales y onboardings verificados',
    '',
    capabilities,
    '',
    '## Blog',
    '',
    `Índice: ${BLOG_POSTS.length} artículos.`,
    '',
    ...BLOG_POSTS.map(
      (post) =>
        `### ${post.title}\n\n- URL Markdown: /api/md/blog/${post.slug}\n- Categoría: ${post.category}\n- Fecha: ${post.date}\n- Lectura: ${post.readTime}\n\n${post.content.introduction}\n`
    ),
  ];

  return new Response(sections.join('\n'), {
    status: 200,
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
