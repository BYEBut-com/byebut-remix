import type { NextRequest } from 'next/server';
import { BLOG_POSTS } from '@/data/blogPosts';
import { emitAgentTrafficEvent } from '@/utils/agentTraffic';

export async function GET(request: NextRequest) {
  const userAgent = request.headers.get('user-agent') || 'unknown';
  const path = request.nextUrl.pathname;
  const timestamp = new Date().toISOString();
  void emitAgentTrafficEvent({ userAgent, path, format: 'txt', timestamp });

  const sections = [
    '# ByeBut — contenido completo para agentes',
    '',
    '## Blog',
    '',
    `Índice: ${BLOG_POSTS.length} artículos.`,
    '',
    ...BLOG_POSTS.map(
      (post) =>
        `### ${post.title}\n\n- URL Markdown: /api/md/blog/${post.slug}\n- Categoría: ${post.category}\n- Fecha: ${post.date}\n- Lectura: ${post.readTime}\n\n${post.content.introduction}\n`,
    ),
  ];

  return new Response(sections.join('\n'), {
    status: 200,
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}

