import { NextRequest, NextResponse } from 'next/server';

const FREE_API = 'https://geocoding-api.open-meteo.com/v1/search';
const CUSTOMER_API = 'https://customer-geocoding-api.open-meteo.com/v1/search';

export async function GET(request: NextRequest) {
  const name = request.nextUrl.searchParams.get('name')?.trim() ?? '';
  if (name.length < 2 || name.length > 100) {
    return NextResponse.json({ results: [] });
  }

  const apiKey = process.env.OPEN_METEO_API_KEY;
  if (process.env.NODE_ENV === 'production' && !apiKey) {
    return NextResponse.json(
      { error: 'El proveedor de ubicaciones comercial no está configurado.' },
      { status: 503 }
    );
  }

  const url = new URL(apiKey ? CUSTOMER_API : FREE_API);
  url.searchParams.set('name', name);
  url.searchParams.set('count', '6');
  url.searchParams.set('language', 'es');
  url.searchParams.set('format', 'json');
  if (apiKey) url.searchParams.set('apikey', apiKey);

  try {
    const response = await fetch(url, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) {
      return NextResponse.json({ error: 'No se pudieron buscar ubicaciones.' }, { status: 502 });
    }

    const payload = await response.json();
    const results = Array.isArray(payload.results)
      ? payload.results.map((place: Record<string, unknown>) => ({
          id: place.id,
          name: place.name,
          country: place.country,
          admin1: place.admin1,
          latitude: place.latitude,
          longitude: place.longitude,
          timezone: place.timezone,
        }))
      : [];
    return NextResponse.json({ results });
  } catch (error) {
    console.error('[Orbita] Geocoding request failed:', error);
    return NextResponse.json({ error: 'No se pudo buscar esa ubicación.' }, { status: 502 });
  }
}
