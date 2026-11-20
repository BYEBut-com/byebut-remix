export type UnitSystem = 'metric' | 'imperial';

export const WEATHER_UNIT_CONFIG: Record<
  UnitSystem,
  {
    label: string;
    temperature: string;
    windSpeed: string;
    precipitation: string;
    pressure: string;
    visibility: string;
    provider: {
      temperature: string;
      windSpeed: string;
      precipitation: string;
    };
  }
> = {
  metric: {
    label: 'Métrico',
    temperature: '°C',
    windSpeed: 'km/h',
    precipitation: 'mm',
    pressure: 'hPa',
    visibility: 'km',
    provider: { temperature: 'celsius', windSpeed: 'kmh', precipitation: 'mm' },
  },
  imperial: {
    label: 'Imperial',
    temperature: '°F',
    windSpeed: 'mph',
    precipitation: 'in',
    pressure: 'inHg',
    visibility: 'mi',
    provider: { temperature: 'fahrenheit', windSpeed: 'mph', precipitation: 'inch' },
  },
};

const HECTOPASCALS_TO_INHG = 0.0295299830714;
const METERS_PER_MILE = 1609.344;

export function displayPressure(value: number, units: UnitSystem): number {
  return units === 'imperial' ? value * HECTOPASCALS_TO_INHG : value;
}

export function displayVisibility(valueInMeters: number, units: UnitSystem): number {
  return units === 'imperial' ? valueInMeters / METERS_PER_MILE : valueInMeters / 1000;
}
