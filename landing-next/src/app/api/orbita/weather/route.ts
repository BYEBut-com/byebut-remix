import { NextRequest, NextResponse } from 'next/server';
import { WEATHER_UNIT_CONFIG } from '../../../orbita/units';

const FREE_API = 'https://api.open-meteo.com/v1/forecast';
const CUSTOMER_API = 'https://customer-api.open-meteo.com/v1/forecast';

const CURRENT = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'is_day',
  'precipitation',
  'rain',
  'showers',
  'snowfall',
  'weather_code',
  'cloud_cover',
  'pressure_msl',
  'surface_pressure',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
].join(',');

const HOURLY = [
  'temperature_2m',
  'relative_humidity_2m',
  'dew_point_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'rain',
  'showers',
  'snowfall',
  'weather_code',
  'cloud_cover',
  'pressure_msl',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'visibility',
  'uv_index',
  'shortwave_radiation',
  'cape',
].join(',');

const DAILY = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'apparent_temperature_max',
  'apparent_temperature_min',
  'sunrise',
  'sunset',
  'daylight_duration',
  'sunshine_duration',
  'uv_index_max',
  'precipitation_sum',
  'rain_sum',
  'showers_sum',
  'snowfall_sum',
  'precipitation_hours',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'wind_direction_10m_dominant',
  'shortwave_radiation_sum',
  'et0_fao_evapotranspiration',
].join(',');

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const latitudeParam = params.get('latitude');
  const longitudeParam = params.get('longitude');
  const latitude = Number(latitudeParam);
  const longitude = Number(longitudeParam);
  const units = params.get('units') === 'imperial' ? 'imperial' : 'metric';

  if (
    latitudeParam === null ||
    latitudeParam.trim() === '' ||
    longitudeParam === null ||
    longitudeParam.trim() === '' ||
    !Number.isFinite(latitude) ||
    latitude < -90 ||
    latitude > 90 ||
    !Number.isFinite(longitude) ||
    longitude < -180 ||
    longitude > 180
  ) {
    return NextResponse.json({ error: 'Coordenadas inválidas.' }, { status: 400 });
  }

  const apiKey = process.env.OPEN_METEO_API_KEY;
  if (process.env.NODE_ENV === 'production' && !apiKey) {
    return NextResponse.json(
      { error: 'El proveedor meteorológico comercial no está configurado.' },
      { status: 503 }
    );
  }

  const url = new URL(apiKey ? CUSTOMER_API : FREE_API);
  url.searchParams.set('latitude', latitude.toFixed(2));
  url.searchParams.set('longitude', longitude.toFixed(2));
  url.searchParams.set('current', CURRENT);
  url.searchParams.set('hourly', HOURLY);
  url.searchParams.set('daily', DAILY);
  url.searchParams.set('forecast_days', '7');
  url.searchParams.set('timezone', 'auto');
  const unitConfig = WEATHER_UNIT_CONFIG[units];
  url.searchParams.set('temperature_unit', unitConfig.provider.temperature);
  url.searchParams.set('wind_speed_unit', unitConfig.provider.windSpeed);
  url.searchParams.set('precipitation_unit', unitConfig.provider.precipitation);
  if (apiKey) url.searchParams.set('apikey', apiKey);

  try {
    const response = await fetch(url, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(10_000),
    });

    if (!response.ok) {
      console.error('[Orbita] Open-Meteo forecast returned', response.status);
      return NextResponse.json(
        { error: 'El proveedor meteorológico no pudo entregar los datos.' },
        { status: 502 }
      );
    }

    const data = await response.json();
    if (!data.current || !data.hourly || !data.daily) {
      return NextResponse.json(
        { error: 'La respuesta meteorológica está incompleta.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ...data,
      unit_system: units,
      source: 'Open-Meteo',
      served_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[Orbita] Weather request failed:', error);
    return NextResponse.json(
      { error: 'No se pudo conectar con el proveedor meteorológico.' },
      { status: 502 }
    );
  }
}
