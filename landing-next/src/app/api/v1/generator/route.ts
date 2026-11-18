import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/proxyBackend';

/**
 * GET /api/v1/generator
 * Proxy al backend real: GET /api/v1/generator/apps (Express GeneratorEngine).
 * Requiere JWT admin — el proxy reenvía los headers de auth del cliente.
 */
export async function GET(req: NextRequest) {
  return proxyToBackend(req, '/generator/apps');
}

/**
 * POST /api/v1/generator
 * Proxy al backend real: POST /api/v1/generator/create-app (Express GeneratorEngine).
 * El body se reenvía tal cual; el backend valida el schema real.
 */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, '/generator/create-app', { method: 'POST' });
}
