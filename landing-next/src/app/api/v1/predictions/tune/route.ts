import { NextResponse } from 'next/server';

const PREDICTION_SIDECAR =
  process.env.RUST_PREDICTION_SIDECAR_URL ||
  process.env.NEXT_PUBLIC_PREDICTION_SIDECAR_URL ||
  'http://localhost:8087';

/**
 * POST /api/v1/predictions/tune
 * Proxy al auto-tuner REAL del PredictionEngine (:8087).
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));

    const res = await fetch(`${PREDICTION_SIDECAR}/api/v1/predictions/tune`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return NextResponse.json(
        {
          success: false,
          error: `Prediction sidecar respondió ${res.status}`,
          detail: detail.slice(0, 500),
          code: 'SIDECAR_ERROR',
        },
        { status: res.status === 404 ? 503 : res.status }
      );
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(
      { success: false, error: 'Prediction sidecar no disponible', code: 'SIDECAR_OFFLINE' },
      { status: 503 }
    );
  }
}
