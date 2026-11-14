import { NextResponse } from 'next/server';

const PREDICTION_SIDECAR_URL =
  process.env.PREDICTION_SIDECAR_URL ||
  process.env.NEXT_PUBLIC_PREDICTION_SIDECAR_URL ||
  'http://localhost:8087';

export async function GET() {
  try {
    const response = await fetch(
      `${PREDICTION_SIDECAR_URL}/api/v1/predictions/tech-radar/signals`,
      {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      }
    );

    if (!response.ok) {
      return NextResponse.json(
        { error: `Prediction sidecar respondió ${response.status}` },
        { status: 502 }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { error: 'Prediction sidecar no disponible', details: String(error) },
      { status: 502 }
    );
  }
}
