import type { NextRequest } from 'next/server';
import { BLOG_POSTS } from '@/data/blogPosts';
import { emitAgentTrafficEvent } from '@/utils/agentTraffic';

export async function GET(request: NextRequest) {
  const userAgent = request.headers.get('user-agent') || 'unknown';
  const path = request.nextUrl.pathname;
  const timestamp = new Date().toISOString();
  void emitAgentTrafficEvent({ userAgent, path, format: 'md', timestamp });

  const index = [
    '# ByeBut Blog',
    '',
    `${BLOG_POSTS.length} artículos sobre seguridad, bienestar digital y tecnología familiar.`,
    '',
    ...BLOG_POSTS.map(
      (post) => `- [${post.title}](/api/md/blog/${post.slug}) — ${post.excerpt} (${post.date})`
    ),
    '',
  ].join('\n');

  return new Response(index, {
    status: 200,
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
