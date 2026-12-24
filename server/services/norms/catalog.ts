/**
 * Catálogo norms/ — registry de estándares + normas locales.
 * Los estándares viven en archivos por norma (iso-17025.ts, iso-9001.ts…)
 * para que bloques nuevos entren sin tocar el registry ni el engine.
 *
 * Nivel 1 (universal): cláusulas ISO → checks concretos.
 * Nivel 2 (local): norma nacional adoptada + certificador por país.
 *
 * Spec: docs/ESTRATEGIA_EVIDENCIA_VERIFICABLE_2026-12-21.md §3.1
 */

import type { LocalNorm, NormStandard } from './types.js';
import { ISO_17025 } from './catalog/iso-17025.js';
import { ISO_9001 } from './catalog/iso-9001.js';
import { ISO_14001 } from './catalog/iso-14001.js';
import { ISO_22000 } from './catalog/iso-22000.js';
import { ISO_45001 } from './catalog/iso-45001.js';

// ─── Nivel 2: normas locales por país ────────────────────────────────────────

export const LOCAL_NORMS: Record<string, LocalNorm> = {
  UY: {
    country: 'UY',
    norm_name: 'UNIT-ISO',
    certifier: 'UNIT/LSQA',
    iso_equivalent: 'ISO/IEC 17025',
  },
  AR: {
    country: 'AR',
    norm_name: 'IRAM-ISO',
    certifier: 'IRAM',
    iso_equivalent: 'ISO/IEC 17025',
  },
  BR: {
    country: 'BR',
    norm_name: 'ABNT NBR ISO',
    certifier: 'INMETRO',
    iso_equivalent: 'ISO/IEC 17025',
  },
  CO: {
    country: 'CO',
    norm_name: 'NTC-ISO',
    certifier: 'ICONTEC',
    iso_equivalent: 'ISO/IEC 17025',
  },
};

// ─── Registry de estándares ──────────────────────────────────────────────────

const STANDARDS: Record<string, NormStandard> = {
  [ISO_17025.id]: ISO_17025,
  [ISO_9001.id]: ISO_9001,
  [ISO_14001.id]: ISO_14001,
  [ISO_22000.id]: ISO_22000,
  [ISO_45001.id]: ISO_45001,
};

export function registerStandard(standard: NormStandard): void {
  STANDARDS[standard.id] = standard;
}

export function listStandards(): NormStandard[] {
  return Object.values(STANDARDS);
}

export function getStandard(id: string): NormStandard | null {
  return STANDARDS[id] ?? null;
}

export function getLocalNorm(country: string): LocalNorm | null {
  return LOCAL_NORMS[country.toUpperCase()] ?? null;
}
