import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/proxyBackend';

/**
 * POST /api/v1/energy/code-to-energy
 * Proxy al backend real: POST /api/v1/energy/code-to-energy (Express → rust-sidecar).
 */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, '/energy/code-to-energy', { method: 'POST' });
}
