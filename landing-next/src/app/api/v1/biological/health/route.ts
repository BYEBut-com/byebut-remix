import { NextResponse } from 'next/server';

const RUST_SIDECAR =
  process.env.RUST_SIDECAR_URL ||
  process.env.NEXT_PUBLIC_RUST_SIDECAR_URL ||
  'http://localhost:8080';

/**
 * GET /api/v1/biological/health
 * Agrega las métricas biológicas REALES del rust-sidecar (:8080):
 * mitochondrial health + shark immune status + octopus brain status.
 * Cada subsistema es tolerante a fallos — `live:false` si ninguno responde.
 */
export async function GET() {
  const get = (path: string) =>
    fetch(`${RUST_SIDECAR}${path}`, {
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

  const [mitochondrial, shark, octopus] = await Promise.all([
    get('/api/biological/mitochondrial/health'),
    get('/api/biological/shark/status'),
    get('/api/biological/octopus/status'),
  ]);

  const live = Boolean(mitochondrial || shark || octopus);

  if (!live) {
    return NextResponse.json(
      { live: false, error: 'Biological sidecar no disponible', code: 'SIDECAR_OFFLINE' },
      { status: 503 }
    );
  }

  return NextResponse.json({
    live: true,
    mitochondrial,
    shark,
    octopus,
    fetched_at: new Date().toISOString(),
  });
}
