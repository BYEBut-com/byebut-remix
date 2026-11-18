import { NextResponse } from 'next/server';

const PREDICTION_SIDECAR =
  process.env.RUST_PREDICTION_SIDECAR_URL ||
  process.env.NEXT_PUBLIC_PREDICTION_SIDECAR_URL ||
  'http://localhost:8087';

/**
 * GET /api/v1/predictions/metrics/all-domains
 * Proxy al PredictionMetricsEngine real del rust-prediction-sidecar (:8087).
 */
export async function GET() {
  try {
    const res = await fetch(`${PREDICTION_SIDECAR}/api/v1/predictions/metrics/all-domains`, {
      signal: AbortSignal.timeout(5000),
      cache: 'no-store',
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          success: false,
          error: `Prediction sidecar respondió ${res.status}`,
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
