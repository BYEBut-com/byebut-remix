'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Droplets,
  Eye,
  Gauge,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Snowflake,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import OrbitaGlobe from './OrbitaGlobe';
import { displayPressure, displayVisibility, WEATHER_UNIT_CONFIG, type UnitSystem } from './units';
import styles from './OrbitaExperience.module.css';

type Scalar = string | number | null;
type Series = Record<string, Scalar[]>;

interface WeatherData {
  timezone: string;
  timezone_abbreviation: string;
  current: Record<string, Scalar>;
  current_units: Record<string, string>;
  hourly: Series;
  hourly_units: Record<string, string>;
  daily: Series;
  daily_units: Record<string, string>;
  source: string;
  served_at: string;
  unit_system: UnitSystem;
}

interface Location {
  id?: number | string;
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
}

const CITIES: Location[] = [
  { name: 'Montevideo', country: 'Uruguay', latitude: -34.9, longitude: -56.16 },
  { name: 'Buenos Aires', country: 'Argentina', latitude: -34.6, longitude: -58.38 },
  { name: 'São Paulo', country: 'Brasil', latitude: -23.55, longitude: -46.63 },
  { name: 'Londres', country: 'Reino Unido', latitude: 51.5, longitude: -0.12 },
  { name: 'Nueva York', country: 'Estados Unidos', latitude: 40.71, longitude: -74 },
  { name: 'Tokio', country: 'Japón', latitude: 35.68, longitude: 139.69 },
  { name: 'Ciudad de México', country: 'México', latitude: 19.43, longitude: -99.13 },
  { name: 'Ciudad del Cabo', country: 'Sudáfrica', latitude: -33.92, longitude: 18.42 },
  { name: 'Sídney', country: 'Australia', latitude: -33.86, longitude: 151.2 },
  { name: 'Dubái', country: 'Emiratos Árabes Unidos', latitude: 25.2, longitude: 55.27 },
];

function conditionFor(code: number, isDay: boolean): { label: string; Icon: LucideIcon } {
  if (code === 0)
    return { label: isDay ? 'Despejado' : 'Cielo despejado', Icon: isDay ? Sun : Moon };
  if (code <= 2) return { label: 'Parcialmente nublado', Icon: CloudSun };
  if (code === 3) return { label: 'Nublado', Icon: Cloud };
  if (code === 45 || code === 48) return { label: 'Niebla', Icon: CloudFog };
  if (code <= 57) return { label: 'Llovizna', Icon: CloudDrizzle };
  if (code <= 67) return { label: 'Lluvia helada', Icon: Snowflake };
  if (code <= 77) return { label: 'Nieve', Icon: CloudSnow };
  if (code <= 82) return { label: 'Chubascos', Icon: CloudRain };
  if (code <= 86) return { label: 'Nieve intermitente', Icon: CloudSnow };
  if (code >= 95) return { label: 'Tormenta', Icon: Zap };
  return { label: 'Condiciones variables', Icon: Cloud };
}

function numeric(value: Scalar): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function readSavedUnitSystem(): UnitSystem | null {
  try {
    const saved = window.localStorage.getItem('orbita-unit-system');
    return saved === 'metric' || saved === 'imperial' ? saved : null;
  } catch {
    return null;
  }
}

function saveUnitSystem(units: UnitSystem) {
  try {
    window.localStorage.setItem('orbita-unit-system', units);
  } catch {
    // Weather stays usable when browser storage is unavailable.
  }
}

function metric(value: Scalar, unit = '', decimals = 0) {
  const parsed = numeric(value);
  return parsed === null ? '—' : parsed.toFixed(decimals) + (unit ? ' ' + unit : '');
}

function pressure(value: Scalar, units: UnitSystem) {
  const parsed = numeric(value);
  if (parsed === null) return '—';
  return metric(
    displayPressure(parsed, units),
    WEATHER_UNIT_CONFIG[units].pressure,
    units === 'imperial' ? 2 : 0
  );
}

function durationHours(value: Scalar) {
  const seconds = numeric(value);
  return seconds === null ? '—' : (seconds / 3600).toFixed(1) + ' h';
}

function seriesValue(series: Series, key: string, index: number): Scalar {
  return series[key]?.[index] ?? null;
}

function direction(value: Scalar) {
  const degrees = numeric(value);
  if (degrees === null) return '—';
  return ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(degrees / 45) % 8];
}

function MetricCard({ label, value, Icon }: { label: string; value: string; Icon: LucideIcon }) {
  return (
    <div className={styles.metric}>
      <span className={styles.metricLabel}>
        <Icon size={13} aria-hidden="true" />
        {label}
      </span>
      <span className={styles.metricValue}>{value}</span>
    </div>
  );
}

export default function OrbitaExperience() {
  const [location, setLocation] = useState<Location>(CITIES[0]);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [units, setUnits] = useState<UnitSystem>('metric');
  const [unitPreferenceReady, setUnitPreferenceReady] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const requestId = useRef(0);

  useEffect(() => {
    const saved = readSavedUnitSystem();
    if (saved) setUnits(saved);
    setUnitPreferenceReady(true);
  }, []);

  useEffect(() => {
    if (unitPreferenceReady) saveUnitSystem(units);
  }, [unitPreferenceReady, units]);

  const loadWeather = useCallback(
    async (signal?: AbortSignal) => {
      const id = ++requestId.current;
      setError('');
      try {
        const params = new URLSearchParams({
          latitude: String(location.latitude),
          longitude: String(location.longitude),
          units,
        });
        const response = await fetch('/api/orbita/weather?' + params, { signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'No se pudo cargar el pronóstico.');
        if (payload.unit_system !== units) {
          throw new Error(
            'El pronóstico llegó con un sistema de unidades distinto al seleccionado.'
          );
        }
        if (id === requestId.current) setWeather(payload as WeatherData);
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return;
        if (id === requestId.current) {
          setError(cause instanceof Error ? cause.message : 'No se pudo cargar el pronóstico.');
        }
      } finally {
        if (id === requestId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [location.latitude, location.longitude, units]
  );

  useEffect(() => {
    if (!unitPreferenceReady) return;
    const controller = new AbortController();
    void loadWeather(controller.signal);
    const timer = window.setInterval(() => void loadWeather(), 5 * 60 * 1000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [loadWeather, refreshCount, unitPreferenceReady]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const response = await fetch('/api/orbita/geocode?name=' + encodeURIComponent(term), {
          signal: controller.signal,
        });
        const payload = await response.json();
        if (response.ok) setSuggestions(payload.results ?? []);
      } catch (cause) {
        if (!(cause instanceof DOMException && cause.name === 'AbortError')) setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const currentHour = String(weather?.current.time ?? '').slice(0, 13);
  const hourIndex = useMemo(() => {
    const index = weather?.hourly.time?.findIndex(
      (time) => String(time).slice(0, 13) === currentHour
    );
    return index !== undefined && index >= 0 ? index : 0;
  }, [weather, currentHour]);
  const currentCondition = conditionFor(
    numeric(weather?.current.weather_code ?? null) ?? 0,
    numeric(weather?.current.is_day ?? null) !== 0
  );
  const ConditionIcon = currentCondition.Icon;
  const unitConfig = WEATHER_UNIT_CONFIG[units];
  const temperatureUnit = weather?.current_units.temperature_2m ?? unitConfig.temperature;
  const windUnit = weather?.current_units.wind_speed_10m ?? unitConfig.windSpeed;
  const rainUnit = weather?.current_units.precipitation ?? unitConfig.precipitation;

  const chooseLocation = (next: Location) => {
    setWeather(null);
    setLoading(true);
    setLocation(next);
    setQuery('');
    setSuggestions([]);
  };

  const chooseGlobePoint = (latitude: number, longitude: number) => {
    chooseLocation({
      name: 'Punto del planeta',
      admin1: latitude.toFixed(2) + '°, ' + longitude.toFixed(2) + '°',
      latitude,
      longitude,
    });
  };

  const chooseUnits = () => {
    setWeather(null);
    setLoading(true);
    setUnits((current) => (current === 'metric' ? 'imperial' : 'metric'));
  };

  const currentTime = String(weather?.current.time ?? '').replace('T', ' ');
  const hourlyCount = weather?.hourly.time?.length ?? 0;
  const dailyCount = weather?.daily.time?.length ?? 0;

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.topbar}>
          <div className={styles.brand}>
            <span className={styles.brandMark}>
              <Activity size={21} />
            </span>
            <div>
              <p className={styles.brandTitle}>ÓRBITA</p>
              <p className={styles.brandSubtitle}>Clima global en 3D</p>
            </div>
          </div>
          <div className={styles.connection}>
            <span className={styles.connectionDot} />
            Open-Meteo · modelo actualizado
          </div>
        </header>

        <section className={styles.intro}>
          <div>
            <p className={styles.eyebrow}>Observatorio atmosférico</p>
            <h1 className={styles.title}>Tocá el planeta, leé el cielo.</h1>
            <p className={styles.subtitle}>
              Explorá condiciones actuales y pronósticos meteorológicos de cualquier lugar.
            </p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-300/90">
              <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
                1. Arrastrá el globo 3D
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
                2. Tocá cualquier coordenada
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">
                3. Buscá ciudad o alterná unidades
              </span>
            </div>
          </div>
          <div className={styles.searchWrap}>
            <label className={styles.search}>
              <Search size={16} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setSuggestions([]);
                  if (event.key === 'Enter' && suggestions[0]) chooseLocation(suggestions[0]);
                }}
                placeholder="Buscar ciudad o país…"
                aria-label="Buscar ciudad o ubicación"
                aria-autocomplete="list"
                aria-expanded={suggestions.length > 0}
              />
              {searching && <span className={styles.panelKicker}>Buscando</span>}
            </label>
            {suggestions.length > 0 && (
              <div className={styles.suggestions} role="listbox" aria-label="Ubicaciones">
                {suggestions.map((item) => (
                  <button
                    className={styles.suggestion}
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected="false"
                    onClick={() => chooseLocation(item)}
                  >
                    <span>{item.name}</span>
                    <small>{[item.admin1, item.country].filter(Boolean).join(', ')}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        <nav className={styles.cityStrip} aria-label="Ciudades destacadas">
          {CITIES.map((city) => (
            <button
              className={
                styles.cityButton +
                ' ' +
                (location.name === city.name ? styles.cityButtonActive : '')
              }
              key={city.name}
              type="button"
              aria-pressed={location.name === city.name}
              onClick={() => chooseLocation(city)}
            >
              {city.name}
            </button>
          ))}
        </nav>

        <section className={styles.dashboard} aria-label="Panel meteorológico">
          <aside className={styles.panel + ' ' + styles.leftPanel}>
            <div className={styles.panelHeading}>
              <h2>Condiciones actuales</h2>
              <button
                className={styles.unitToggle}
                type="button"
                onClick={chooseUnits}
                aria-label={
                  'Cambiar a unidades ' + (units === 'metric' ? 'imperiales' : 'métricas')
                }
                aria-pressed={units === 'imperial'}
              >
                {unitConfig.label}
              </button>
            </div>
            <div className={styles.locationBlock}>
              <div className={styles.locationLabel}>
                <MapPin size={13} /> Ubicación seleccionada
              </div>
              <h3 className={styles.locationName}>{location.name}</h3>
              <p className={styles.locationMeta}>
                {location.admin1 || location.country || 'Coordenadas seleccionadas'}
              </p>
              <div className={styles.temperature}>
                {metric(weather?.current.temperature_2m ?? null)}
                <small>{temperatureUnit}</small>
              </div>
              <p className={styles.condition}>
                {weather ? (
                  <>
                    <ConditionIcon size={15} /> {currentCondition.label}
                  </>
                ) : loading ? (
                  'Consultando condiciones…'
                ) : (
                  'Datos no disponibles'
                )}
              </p>
              {weather && (
                <p className={styles.feelsLike}>
                  Sensación térmica {metric(weather.current.apparent_temperature, temperatureUnit)}
                </p>
              )}
            </div>
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
            {loading && !weather && (
              <p className={styles.loading}>Cargando datos meteorológicos…</p>
            )}
            <div className={styles.source}>
              <span>
                Válido desde <strong>{currentTime || '—'}</strong>
              </span>
              <button
                className={styles.refreshButton}
                type="button"
                disabled={refreshing}
                onClick={() => {
                  setRefreshing(true);
                  setRefreshCount((count) => count + 1);
                }}
                aria-label="Actualizar datos meteorológicos"
              >
                <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Actualizar
              </button>
            </div>
          </aside>

          <section className={styles.globePanel} aria-label="Globo 3D interactivo">
            <div className={styles.globeTopline}>
              <span className={styles.globeBadge}>
                <Activity size={13} /> Vista planetaria
              </span>
              <span className={styles.globeBadge}>3D · interactivo</span>
            </div>
            <div className={styles.globeCanvas}>
              <OrbitaGlobe
                latitude={location.latitude}
                longitude={location.longitude}
                onPick={chooseGlobePoint}
              />
            </div>
            <span className={styles.fallback}>
              Si no aparece el globo, elegí una ciudad o buscá una ubicación.
            </span>
            <span className={styles.globeHint}>
              Arrastrá para girar · tocá el planeta para consultar
            </span>
          </section>

          <aside className={styles.panel + ' ' + styles.rightPanel}>
            <div className={styles.panelHeading}>
              <h2>Atmósfera y superficie</h2>
              <span className={styles.panelKicker}>{weather?.timezone_abbreviation ?? '—'}</span>
            </div>
            {weather ? (
              <>
                <div className={styles.metricGrid}>
                  <MetricCard
                    label="Humedad"
                    value={metric(
                      weather.current.relative_humidity_2m,
                      weather.current_units.relative_humidity_2m
                    )}
                    Icon={Droplets}
                  />
                  <MetricCard
                    label="Punto de rocío"
                    value={metric(
                      seriesValue(weather.hourly, 'dew_point_2m', hourIndex),
                      weather.hourly_units.dew_point_2m
                    )}
                    Icon={Thermometer}
                  />
                  <MetricCard
                    label="Presión"
                    value={pressure(weather.current.pressure_msl, units)}
                    Icon={Gauge}
                  />
                  <MetricCard
                    label="Viento"
                    value={metric(weather.current.wind_speed_10m, windUnit)}
                    Icon={Wind}
                  />
                  <MetricCard
                    label="Ráfagas"
                    value={metric(weather.current.wind_gusts_10m, windUnit)}
                    Icon={Wind}
                  />
                  <MetricCard
                    label="Dirección"
                    value={
                      direction(weather.current.wind_direction_10m) +
                      ' · ' +
                      metric(weather.current.wind_direction_10m, '°')
                    }
                    Icon={Compass}
                  />
                  <MetricCard
                    label="Nubosidad"
                    value={metric(weather.current.cloud_cover, weather.current_units.cloud_cover)}
                    Icon={Cloud}
                  />
                  <MetricCard
                    label="Precipitación"
                    value={metric(weather.current.precipitation, rainUnit, 1)}
                    Icon={CloudRain}
                  />
                  <MetricCard
                    label="Lluvia"
                    value={metric(weather.current.rain, weather.current_units.rain, 1)}
                    Icon={CloudDrizzle}
                  />
                  <MetricCard
                    label="Chubascos"
                    value={metric(weather.current.showers, weather.current_units.showers, 1)}
                    Icon={CloudRain}
                  />
                  <MetricCard
                    label="Nieve"
                    value={metric(weather.current.snowfall, weather.current_units.snowfall, 1)}
                    Icon={CloudSnow}
                  />
                  <MetricCard
                    label="Presión de superficie"
                    value={pressure(weather.current.surface_pressure, units)}
                    Icon={Gauge}
                  />
                  <MetricCard
                    label="Visibilidad"
                    value={metric(
                      numeric(seriesValue(weather.hourly, 'visibility', hourIndex)) === null
                        ? null
                        : displayVisibility(
                            numeric(seriesValue(weather.hourly, 'visibility', hourIndex)) ?? 0,
                            units
                          ),
                      unitConfig.visibility,
                      1
                    )}
                    Icon={Eye}
                  />
                  <MetricCard
                    label="Índice UV"
                    value={metric(seriesValue(weather.hourly, 'uv_index', hourIndex), '', 1)}
                    Icon={Sun}
                  />
                  <MetricCard
                    label="Radiación solar"
                    value={metric(
                      seriesValue(weather.hourly, 'shortwave_radiation', hourIndex),
                      weather.hourly_units.shortwave_radiation
                    )}
                    Icon={Sunrise}
                  />
                  <MetricCard
                    label="Energía convectiva"
                    value={metric(
                      seriesValue(weather.hourly, 'cape', hourIndex),
                      weather.hourly_units.cape
                    )}
                    Icon={Zap}
                  />
                </div>

                <div className={styles.forecast}>
                  <div className={styles.forecastHeader}>
                    <h3 className={styles.forecastTitle}>Próximas horas</h3>
                    <span className={styles.panelKicker}>Pronóstico</span>
                  </div>
                  <div className={styles.hourlyList}>
                    {Array.from(
                      { length: Math.min(6, Math.max(0, hourlyCount - hourIndex)) },
                      (_, offset) => {
                        const index = hourIndex + offset;
                        const time = String(seriesValue(weather.hourly, 'time', index) ?? '');
                        return (
                          <div className={styles.hourCard} key={time}>
                            <span className={styles.hourTime}>
                              {offset === 0 ? 'Ahora' : time.slice(11, 16)}
                            </span>
                            <span className={styles.hourTemp}>
                              {metric(
                                seriesValue(weather.hourly, 'temperature_2m', index),
                                temperatureUnit
                              )}
                            </span>
                            <span className={styles.hourRain}>
                              {metric(
                                seriesValue(weather.hourly, 'precipitation', index),
                                rainUnit,
                                1
                              )}
                            </span>
                            <span className={styles.rainChance}>
                              {metric(
                                seriesValue(weather.hourly, 'precipitation_probability', index),
                                '%'
                              )}
                            </span>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>

                <div className={styles.forecast}>
                  <div className={styles.forecastHeader}>
                    <h3 className={styles.forecastTitle}>Pronóstico semanal</h3>
                    <span className={styles.panelKicker}>7 días</span>
                  </div>
                  {Array.from({ length: Math.min(7, dailyCount) }, (_, index) => {
                    const date = String(seriesValue(weather.daily, 'time', index) ?? '');
                    const day =
                      index === 0
                        ? 'Hoy'
                        : new Intl.DateTimeFormat('es', { weekday: 'short' }).format(
                            new Date(date + 'T12:00:00')
                          );
                    const code = numeric(seriesValue(weather.daily, 'weather_code', index)) ?? 3;
                    const DayIcon = conditionFor(code, true).Icon;
                    return (
                      <div key={date}>
                        <div className={styles.forecastRow}>
                          <span>{day}</span>
                          <DayIcon className={styles.forecastIcon} size={14} />
                          <span>
                            {metric(
                              seriesValue(weather.daily, 'temperature_2m_min', index),
                              temperatureUnit
                            )}
                          </span>
                          <span className={styles.forecastRange} aria-hidden="true" />
                          <span>
                            {metric(
                              seriesValue(weather.daily, 'temperature_2m_max', index),
                              temperatureUnit
                            )}
                          </span>
                        </div>
                        <div className={styles.forecastDetails}>
                          <span>
                            Precip.{' '}
                            {metric(
                              seriesValue(weather.daily, 'precipitation_sum', index),
                              weather.daily_units.precipitation_sum,
                              1
                            )}
                          </span>
                          <span>
                            Lluvia{' '}
                            {metric(
                              seriesValue(weather.daily, 'rain_sum', index),
                              weather.daily_units.rain_sum,
                              1
                            )}
                          </span>
                          <span>
                            Chubascos{' '}
                            {metric(
                              seriesValue(weather.daily, 'showers_sum', index),
                              weather.daily_units.showers_sum,
                              1
                            )}
                          </span>
                          <span>
                            Nieve{' '}
                            {metric(
                              seriesValue(weather.daily, 'snowfall_sum', index),
                              weather.daily_units.snowfall_sum,
                              1
                            )}
                          </span>
                          <span>
                            Viento máx.{' '}
                            {metric(
                              seriesValue(weather.daily, 'wind_speed_10m_max', index),
                              weather.daily_units.wind_speed_10m_max
                            )}
                          </span>
                          <span>
                            Ráfaga máx.{' '}
                            {metric(
                              seriesValue(weather.daily, 'wind_gusts_10m_max', index),
                              weather.daily_units.wind_gusts_10m_max
                            )}
                          </span>
                          <span>
                            Dir. dominante{' '}
                            {direction(
                              seriesValue(weather.daily, 'wind_direction_10m_dominant', index)
                            )}
                          </span>
                          <span>
                            Sensación{' '}
                            {metric(
                              seriesValue(weather.daily, 'apparent_temperature_min', index),
                              temperatureUnit
                            )}{' '}
                            —{' '}
                            {metric(
                              seriesValue(weather.daily, 'apparent_temperature_max', index),
                              temperatureUnit
                            )}
                          </span>
                          <span>
                            UV máx.{' '}
                            {metric(seriesValue(weather.daily, 'uv_index_max', index), '', 1)}
                          </span>
                          <span>
                            Sol{' '}
                            {durationHours(seriesValue(weather.daily, 'sunshine_duration', index))}
                          </span>
                          <span>
                            Luz diurna{' '}
                            {durationHours(seriesValue(weather.daily, 'daylight_duration', index))}
                          </span>
                          <span>
                            Horas de precip.{' '}
                            {metric(
                              seriesValue(weather.daily, 'precipitation_hours', index),
                              'h',
                              1
                            )}
                          </span>
                          <span>
                            Radiación{' '}
                            {metric(
                              seriesValue(weather.daily, 'shortwave_radiation_sum', index),
                              weather.daily_units.shortwave_radiation_sum
                            )}
                          </span>
                          <span>
                            Evapotranspiración{' '}
                            {metric(
                              seriesValue(weather.daily, 'et0_fao_evapotranspiration', index),
                              weather.daily_units.et0_fao_evapotranspiration,
                              1
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  <div className={styles.source}>
                    <span>
                      <Sunrise size={12} />{' '}
                      {String(weather.daily.sunrise?.[0] ?? '—').slice(11, 16)}
                    </span>
                    <span>
                      <Sunset size={12} /> {String(weather.daily.sunset?.[0] ?? '—').slice(11, 16)}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <p className={styles.loading}>{error || 'Esperando los datos del proveedor…'}</p>
            )}
          </aside>
        </section>

        <footer className={styles.footer}>
          <span>Datos meteorológicos y ubicaciones: Open-Meteo.</span>
          <span>
            {weather
              ? 'Consulta al servidor ' +
                new Intl.DateTimeFormat('es', {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: weather.timezone,
                }).format(new Date(weather.served_at))
              : 'La hora de actualización aparecerá al recibir datos.'}
          </span>
        </footer>
      </div>
    </main>
  );
}
