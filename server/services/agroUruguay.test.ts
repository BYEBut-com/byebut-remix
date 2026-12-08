import { describe, expect, it } from 'vitest';
import {
  decodeIniaPeriod,
  latestCsvResource,
  nearestIniaStation,
  parseCsv,
  parseNumber,
  type CkanPackage,
} from './agroUruguay.js';

describe('agroUruguay parsers', () => {
  it('parseNumber maneja coma decimal, punto decimal y miles', () => {
    expect(parseNumber('2970306,00')).toBe(2970306);
    expect(parseNumber('1.234,56')).toBe(1234.56);
    expect(parseNumber('1234.56')).toBe(1234.56);
    expect(parseNumber('  42  ')).toBe(42);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber(undefined)).toBeNull();
    expect(parseNumber('abc')).toBeNull();
  });

  it('parseCsv detecta delimitador ; y , y respeta comillas', () => {
    const semi = parseCsv('a;b\n1;2\n3;"4;5"');
    expect(semi).toEqual([
      ['a', 'b'],
      ['1', '2'],
      ['3', '4;5'],
    ]);
    const comma = parseCsv('a,b\n"x,y",2');
    expect(comma[1]).toEqual(['x,y', '2']);
  });

  it('decodeIniaPeriod decodifica columnas decenales INIA', () => {
    expect(decodeIniaPeriod('2026_011')).toBe('2026-01 década 1');
    expect(decodeIniaPeriod('2026_033')).toBe('2026-03 década 3');
    expect(decodeIniaPeriod('2026_010')).toBe('2026-01 mensual');
    expect(decodeIniaPeriod('id')).toBeNull();
    expect(decodeIniaPeriod('Longitud')).toBeNull();
  });

  it('latestCsvResource elige el año del nombre, no del UUID', () => {
    // Regresión: un UUID que contiene "2012" antes del filename no debe ganar.
    const pkg: CkanPackage = {
      id: 'p1',
      name: 'inia-anr-por-grilla',
      resources: [
        {
          name: 'ANR por grilla - 2012',
          format: 'CSV',
          url: 'https://catalogodatos.gub.uy/dataset/x/resource/aaaa/download/inia_gras_anr2012.csv',
        },
        {
          name: 'ANR por grilla - 2026',
          format: 'CSV',
          url: 'https://catalogodatos.gub.uy/dataset/x/resource/2012ffff-0000-4000-8000-000000000000/download/inia_gras_anr2026.csv',
        },
      ],
    };
    const res = latestCsvResource(pkg, /inia_gras_anr\d{4}\.csv/i);
    expect(res?.name).toBe('ANR por grilla - 2026');
  });

  it('latestCsvResource filtra por formato y patrón, ignora KML/JSON', () => {
    const pkg: CkanPackage = {
      id: 'p2',
      name: 'pkg',
      resources: [
        { name: 'metadatos', format: 'JSON', url: 'https://x/metadatos.json' },
        { name: 'capa', format: 'KML', url: 'https://x/capa.kml' },
        { name: 'datos 2024', format: 'CSV', url: 'https://x/datos2024.csv' },
        { name: 'datos 2025', format: 'CSV', url: 'https://x/datos2025.csv' },
      ],
    };
    const res = latestCsvResource(pkg);
    expect(res?.name).toBe('datos 2025');
  });

  it('nearestIniaStation devuelve la estación más cercana', () => {
    // La Estanzuela está en el sur de Uruguay
    const { station, distance_km } = nearestIniaStation(-34.3, -57.6);
    expect(station.key).toBe('le');
    expect(distance_km).toBeLessThan(50);
    // Salto Grande en el norte
    const norte = nearestIniaStation(-31.0, -57.5);
    expect(norte.station.key).toBe('sg');
  });
});
