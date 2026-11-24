/**
 * ByeBut Backend - CO2 Tracker Routes
 *
 * CO2 calculation endpoints with proper validation and error handling.
 * Proxies calculations to Rust sidecar — fail-closed (no fabricated fallback).
 *
 * Endpoints:
 *   POST /api/co2/calculate         - Direct CO2 calculation (alias kept for compat)
 *   POST /api/v1/co2/calculate      - CO2 calculation from screen time parameters
 *   POST /api/v1/co2/telemetry      - Real-time telemetry ingestion + metric persistence
 */

import express, { Request, Response } from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import { validateBody, rules } from '../middleware/validation.js';
import { rustBridge as defaultRustBridge } from '../index.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { SidecarUnavailableError, CircuitBreakerOpenError } from '../services/rustBridge.js';
import { RustSidecarBridge } from '../services/rustBridge.js';
import { getEmissionFactor } from '../services/emissionFactors.js';

const router = express.Router();

// Permite inyección en tests sin evaluar defaultRustBridge al momento de importar el módulo
let customRustBridge: any = null;
function getRustBridge() {
  return customRustBridge || defaultRustBridge;
}

// El cálculo CO2 vive en rust-sidecar-core (:8091, scope /api/v1/co2),
// NO en el L1 (:8080) donde el handler existe pero el tracker no está
// inicializado (500 "application data is not configured").
const CO2_SIDECAR_PATH = '/api/v1/co2/calculate-savings';
let coreBridge: RustSidecarBridge | null = null;
function getCo2Bridge() {
  if (customRustBridge) return customRustBridge;
  if (!coreBridge) {
    coreBridge = new RustSidecarBridge(
      process.env.RUST_SIDECAR_CORE_URL || 'http://127.0.0.1:8091'
    );
  }
  return coreBridge;
}

// Allowed device types (mirrors Rust DeviceType enum)
const DEVICE_TYPES = ['smartphone', 'tablet', 'laptop', 'desktop', 'smart_tv', 'server'] as const;
type DeviceType = (typeof DEVICE_TYPES)[number];

// CO2 threshold for Swarm alert (kg per session)
const CO2_ALERT_THRESHOLD_KG = 0.5;

/**
 * POST /api/co2/calculate  (legacy alias)
 * POST /api/v1/co2/calculate
 * Calculate CO2 avoided from reduced screen time — delegates to Rust sidecar.
 */
router.post(
  '/calculate',
  validateBody([
    rules.positiveNumber('screen_time_hours'),
    rules.enum('device_type', [...DEVICE_TYPES], true),
    rules.number('energy_efficiency', false, 0, 1),
    rules.number('carbon_intensity', false, 0, 2),
    rules.string('grid_region', false, 1, 64),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const { screen_time_hours, device_type, energy_efficiency, carbon_intensity, grid_region } =
      req.body;

    const emissionFactor = await getEmissionFactor(grid_region || 'global');
    const result = await getCo2Bridge().calculateCO2({
      screen_time_hours,
      device_type: device_type as DeviceType,
      energy_efficiency: energy_efficiency ?? 0.065,
      carbon_intensity: carbon_intensity ?? emissionFactor.factor_kg_co2e_per_kwh,
    }, CO2_SIDECAR_PATH);

    res.json({
      ...result,
      emission_factor: {
        kg_co2e_per_kwh: emissionFactor.factor_kg_co2e_per_kwh,
        region: emissionFactor.region,
        source: emissionFactor.source,
        methodology: emissionFactor.methodology,
        scope: emissionFactor.scope,
      },
    });
  })
);

/**
 * POST /api/v1/co2/telemetry
 * Real-time telemetry ingestion from device-agent.
 *
 * Behaviour (fail-closed):
 *   - Delegates CO2 calc to Rust sidecar.
 *   - If sidecar unavailable → 503 SidecarUnavailableError (never fabricates numbers).
 *   - If circuit breaker open → 503 CircuitBreakerOpenError.
 *   - If DB unavailable → logs warning, still returns sidecar result (no 500 for DB).
 *   - Emits Swarm alert when avoided_kg exceeds threshold.
 *
 * Body:
 *   device_id        string  (required) — canonical device_id from devices_unified
 *   session_duration_seconds  number (required, >0)
 *   device_type      string  (required) — see DEVICE_TYPES
 *   energy_efficiency         number (optional, 0–1)
 *   carbon_intensity          number (optional, 0–2)
 *   user_id          string  (optional) — from auth token preferred; body fallback
 */
router.post(
  '/telemetry',
  validateBody([
    rules.string('device_id', true, 1, 128),
    rules.positiveNumber('session_duration_seconds'),
    rules.enum('device_type', [...DEVICE_TYPES], true),
    rules.number('energy_efficiency', false, 0, 1),
    rules.number('carbon_intensity', false, 0, 2),
    rules.string('user_id', false, 1, 128),
    rules.string('grid_region', false, 1, 64),
    // Idempotency key opcional por evento — evita doble conteo en retries.
    rules.string('dedup_key', false, 8, 128),
  ]),
  asyncHandler(async (req: Request, res: Response) => {
    const {
      device_id,
      session_duration_seconds,
      device_type,
      energy_efficiency,
      carbon_intensity,
      user_id: bodyUserId,
      grid_region,
      dedup_key,
    } = req.body;

    // Prefer user_id from verified auth token (set by auth middleware), fallback to body
    const userId: string | undefined =
      (req as Request & { user?: { id?: string } }).user?.id ?? bodyUserId;

    // Convert seconds to hours for the sidecar
    const screen_time_hours = session_duration_seconds / 3600;

    // ── Factor de emisión con procedencia (emission_factors / fallback doc.) ──
    const emissionFactor = await getEmissionFactor(grid_region || 'global');
    const effectiveIntensity = carbon_intensity ?? emissionFactor.factor_kg_co2e_per_kwh;

    // ── Rust sidecar call (fail-closed) ──────────────────────────────────────
    let co2Result;
    try {
      co2Result = await getCo2Bridge().calculateCO2({
        screen_time_hours,
        device_type: device_type as DeviceType,
        energy_efficiency: energy_efficiency ?? 0.065,
        carbon_intensity: effectiveIntensity,
      }, CO2_SIDECAR_PATH);
    } catch (err) {
      if (err instanceof SidecarUnavailableError || err instanceof CircuitBreakerOpenError) {
        res.status(503).json({
          error: err.name,
          message: err.message,
          detail: 'CO2 telemetry unavailable — Rust sidecar is down. No data fabricated.',
        });
        return;
      }
      throw err; // unexpected — let asyncHandler bubble to 500
    }

    // ── Persist to carbon_metrics (best-effort — never 500 on DB miss) ───────
    let persistedId: string | null = null;
    if (supabaseAdmin) {
      try {
        const { data, error } = await supabaseAdmin
          .from('carbon_metrics')
          .insert({
            device_id,
            user_id: userId ?? null,
            session_duration_seconds,
            device_type,
            screen_time_hours,
            energy_efficiency_kwh: energy_efficiency ?? 0.065,
            carbon_intensity_kg_per_kwh: effectiveIntensity,
            scope: 'scope_2',
            emission_factor_kg_per_kwh: emissionFactor.factor_kg_co2e_per_kwh,
            emission_factor_source: carbon_intensity != null ? 'client_supplied' : emissionFactor.source,
            avoided_kg: co2Result.avoided_kg,
            avoided_tons: co2Result.avoided_tons,
            equivalent_trees: co2Result.equivalent_trees_planted,
            equivalent_car_km: co2Result.equivalent_car_km,
            calculation_method: co2Result.calculation_method,
            dedup_key: dedup_key ?? null,
          })
          .select('id')
          .single();

        if (error) {
          // 23505 = dedup_key duplicada → evento ya registrado: responder
          // éxito idempotente sin re-contar la reducción ni re-emitir alertas.
          if ((error as { code?: string }).code === '23505' && dedup_key) {
            console.info('[co2/telemetry] dedup hit:', dedup_key);
            const { data: existing } = await supabaseAdmin
              .from('carbon_metrics')
              .select('id, avoided_kg, avoided_tons')
              .eq('dedup_key', dedup_key)
              .maybeSingle();
            res.json({
              device_id,
              session_duration_seconds,
              screen_time_hours,
              device_type,
              co2_savings: {
                avoided_kg: existing?.avoided_kg ?? 0,
                avoided_tons: existing?.avoided_tons ?? 0,
                calculation_method: 'deduplicated',
              },
              metric_id: existing?.id ?? null,
              deduplicated: true,
              emission_factor: {
                kg_co2e_per_kwh: emissionFactor.factor_kg_co2e_per_kwh,
                region: emissionFactor.region,
                source: carbon_intensity != null ? 'client_supplied' : emissionFactor.source,
                methodology: emissionFactor.methodology,
                scope: 'scope_2',
              },
              timestamp: new Date().toISOString(),
            });
            return;
          }
          console.warn('[co2/telemetry] DB insert warning (non-fatal):', error.message);
        } else {
          persistedId = data?.id ?? null;
        }
      } catch (dbErr) {
        console.warn('[co2/telemetry] DB unavailable (non-fatal):', dbErr);
      }
    }

    // ── Swarm alert when CO2 threshold exceeded ───────────────────────────────
    if (co2Result.avoided_kg >= CO2_ALERT_THRESHOLD_KG) {
      try {
        await getRustBridge().dispatchSwarmEvent(userId ?? 'system', {
          event_type: 'co2_threshold_exceeded',
          device_id,
          avoided_kg: co2Result.avoided_kg,
          threshold_kg: CO2_ALERT_THRESHOLD_KG,
          timestamp: Date.now(),
        });
      } catch (swarmErr) {
        // Swarm alert failure is non-fatal
        console.warn('[co2/telemetry] Swarm dispatch failed (non-fatal):', swarmErr);
      }
    }

    // ── Respond with real-time metrics ───────────────────────────────────────
    res.json({
      device_id,
      session_duration_seconds,
      screen_time_hours,
      device_type,
      co2_savings: co2Result,
      metric_id: persistedId,
      emission_factor: {
        kg_co2e_per_kwh: emissionFactor.factor_kg_co2e_per_kwh,
        region: emissionFactor.region,
        source: carbon_intensity != null ? 'client_supplied' : emissionFactor.source,
        methodology: emissionFactor.methodology,
        scope: 'scope_2',
      },
      timestamp: new Date().toISOString(),
    });
  })
);

/**
 * Test-only export: permite que los tests reemplacen la instancia de rustBridge
 * Uso en tests:
 *   const { __setRustBridgeForTest } = await import('../../routes/co2.js');
 *   __setRustBridgeForTest(mockBridge);
 *
 * Esto es SOLO para testing de integración y NO debe usarse en producción.
 */
export function __setRustBridgeForTest(bridge: typeof defaultRustBridge): void {
  customRustBridge = bridge;
}

export default router;
