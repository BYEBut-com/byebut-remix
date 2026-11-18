import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/proxyBackend';

/**
 * GET /api/v1/energy/discover
 * Proxy al backend real: GET /api/v1/energy/discoveries (Express → rust-sidecar).
 */
export async function GET(req: NextRequest) {
  return proxyToBackend(req, '/energy/discoveries');
}
