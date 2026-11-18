import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/proxyBackend';

/**
 * POST /api/v1/media/adaptive/generate
 * Proxy al backend real: POST /api/v1/media/adaptive/generate (Express adaptive_video).
 */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, '/media/adaptive/generate', { method: 'POST' });
}
