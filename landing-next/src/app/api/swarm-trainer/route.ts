import { NextRequest, NextResponse } from 'next/server';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const SIDECAR_URL = 'http://127.0.0.1:8084';
// endpoint → path relativo al sidecar. Solo lectura salvo run/start/stop.
const ENDPOINT_MAP: Record<string, { path: string; method: 'GET' | 'POST' }> = {
  status: { path: '/api/v1/subagents/trainer/status', method: 'GET' },
  history: { path: '/api/v1/subagents/trainer/history', method: 'GET' },
  gamification: { path: '/api/v1/subagents/trainer/gamification', method: 'GET' },
  metrics: { path: '/api/v1/subagents/trainer/metrics', method: 'GET' },
  overview: { path: '/api/v1/subagents/overview', method: 'GET' },
  run: { path: '/api/v1/subagents/trainer/run', method: 'POST' },
  start: { path: '/api/v1/subagents/trainer/start', method: 'POST' },
  stop: { path: '/api/v1/subagents/trainer/stop', method: 'POST' },
  config: { path: '/api/v1/subagents/trainer/config', method: 'POST' },
};

function getSidecarApiKey(): string {
  if (process.env.SIDECAR_API_KEY) return process.env.SIDECAR_API_KEY;
  // Fallback: leer del .env raíz del repo (landing-next corre con cwd=landing-next)
  try {
    const envPath = resolve(process.cwd(), '..', '.env');
    const content = readFileSync(envPath, 'utf-8');
    const line = content.split('\n').find((l) => l.startsWith('SIDECAR_API_KEY='));
    return line ? line.slice('SIDECAR_API_KEY='.length).trim() : '';
  } catch {
    return '';
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}

async function handle(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const endpoint = searchParams.get('endpoint') || 'status';
    const route = ENDPOINT_MAP[endpoint];
    if (!route) {
      return NextResponse.json({ error: 'Endpoint no permitido' }, { status: 400 });
    }
    // Los POST (run/start/stop/config) solo por método POST real
    if (route.method === 'POST' && request.method !== 'POST') {
      return NextResponse.json({ error: 'Método no permitido' }, { status: 405 });
    }

    // Forwardear body JSON si viene (config, etc.)
    let body: string | undefined;
    if (route.method === 'POST') {
      const text = await request.text();
      body = text || undefined;
    }

    const response = await fetch(`${SIDECAR_URL}${route.path}`, {
      method: route.method,
      headers: {
        'X-Sidecar-Key': getSidecarApiKey(),
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      cache: 'no-store',
    });

    if (!response.ok) {
      throw new Error(`Sidecar returned ${response.status}`);
    }

    return NextResponse.json(await response.json());
  } catch (error) {
    console.error('Error fetching trainer data:', error);
    return NextResponse.json({ error: 'Failed to fetch trainer data' }, { status: 500 });
  }
}
