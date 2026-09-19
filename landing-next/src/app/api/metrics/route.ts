import { NextRequest, NextResponse } from 'next/server';
import { getPrometheusMetrics } from '@/lib/metrics';

export const dynamic = 'force-dynamic';

/**
 * GET /api/metrics
 * Prometheus / Datadog scraping endpoint
 * Supports optional METRICS_BEARER_TOKEN authentication.
 */
export async function GET(request: NextRequest) {
  const expectedToken = process.env.METRICS_BEARER_TOKEN;
  if (expectedToken) {
    const authHeader = request.headers.get('authorization');
    if (authHeader !== `Bearer ${expectedToken}`) {
      return new NextResponse('Unauthorized\n', {
        status: 401,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  }

  const metricsBody = getPrometheusMetrics();

  return new NextResponse(metricsBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}

