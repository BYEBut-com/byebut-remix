import type { NextRequest } from 'next/server';
import { BLOG_POSTS } from '@/data/blogPosts';
import { postToMarkdown } from '@/utils/blogMarkdown';
import { emitAgentTrafficEvent } from '@/utils/agentTraffic';

export async function GET(request: NextRequest) {
  const userAgent = request.headers.get('user-agent') || 'unknown';
  const path = request.nextUrl.pathname;
  const timestamp = new Date().toISOString();
  void emitAgentTrafficEvent({ userAgent, path, format: 'md', timestamp });

  // /api/md/blog/<slug> → segments: ['api','md','blog','<slug>']
  const slug = request.nextUrl.pathname.split('/').filter(Boolean)[3];
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) {
    return new Response('# Not Found\n\nNo existe un artículo con ese slug.', {
      status: 404,
      headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    });
  }

  return new Response(postToMarkdown(post), {
    status: 200,
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
