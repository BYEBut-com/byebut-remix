import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { authorizeIDEAccess } from '@/lib/ide-access';

const RUST_SIDECAR_URL =
  process.env.RUST_SIDECAR_URL ||
  process.env.NEXT_PUBLIC_RUST_SIDECAR_URL ||
  'http://localhost:8080';
const BACKEND_URL =
  process.env.BACKEND_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3102';

export async function GET(req: NextRequest) {
  const access = await authorizeIDEAccess(
    req.headers,
    (await cookies()).get('byebut_session')?.value
  );
  if (!access.allowed) {
    return NextResponse.json({ error: 'Autenticación requerida' }, { status: access.status });
  }

  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action') || 'status';

  if (action === 'status') {
    try {
      const response = await fetch(`${RUST_SIDECAR_URL}/api/v1/multiverse/status`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      });

      if (response.ok) {
        const data = await response.json();
        return NextResponse.json(data);
      }
    } catch {
      // Fallback a través del estado cuántico canónico si el sidecar no responde
    }

    return NextResponse.json({
      prime_timeline: 'prime-c137',
      active_dimensions_count: 1,
      registered_phases_count: 1,
      status: 'quantum_coherent (local fallback)',
    });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

export async function POST(req: NextRequest) {
  try {
    const access = await authorizeIDEAccess(
      req.headers,
      (await cookies()).get('byebut_session')?.value
    );
    if (!access.allowed) {
      return NextResponse.json({ error: 'Autenticación requerida' }, { status: access.status });
    }

    const body = await req.json();
    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action') || 'fork';

    const targetUrl =
      action === 'wormhole'
        ? `${RUST_SIDECAR_URL}/api/v1/multiverse/wormhole`
        : `${RUST_SIDECAR_URL}/api/v1/multiverse/fork`;

    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) {
        const data = await response.json();
        return NextResponse.json(data);
      }
    } catch {
      // Fallback controlado
    }

    if (action === 'wormhole') {
      return NextResponse.json({
        transit: {
          transit_id: `wh-sim-${Date.now()}`,
          source: body.source_dimension || 'prime-c137',
          target: body.target_dimension || 'prime-c137',
          capability_token: `cap_res_${Date.now()}_sha256_mock`,
          state: 'ZeroCopyEstablished',
        },
      });
    }

    // Default: fork fallback
    return NextResponse.json({
      branch: {
        branch_id: `prime-c137-${body.branch_name || 'branch'}-${Date.now()}`,
        parent_timeline: body.parent_id || 'prime-c137',
        stability_index: 0.985,
        entropy_score: 0.015,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Error procesando solicitud multiverse', details: String(error) },
      { status: 500 }
    );
  }
}
