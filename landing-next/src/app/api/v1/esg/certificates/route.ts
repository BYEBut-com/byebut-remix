import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/proxyBackend';

/**
 * GET /api/v1/esg/certificates
 * Proxy al backend real: GET /api/v1/esg/certificates (Express, DB-backed).
 */
export async function GET(req: NextRequest) {
  return proxyToBackend(req, '/esg/certificates');
}
