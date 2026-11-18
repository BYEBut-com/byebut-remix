import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/proxyBackend';

/**
 * POST /api/v1/energy/simulate
 * Proxy al backend real: POST /api/v1/energy/simulate (Express → rust-sidecar).
 */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, '/energy/simulate', { method: 'POST' });
}
