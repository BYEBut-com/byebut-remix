/**
 * Carbon Demo — calculadora pública CBAM para la landing /carbon.
 *
 * Sin auth, rate limit por IP. NO es un mock: devuelve una estimación
 * referencial calculada con factores públicos de intensidad de emisiones
 * embebidas y el precio de referencia del EU ETS. La salida se etiqueta
 * explícitamente como estimación — el producto real (footprint por
 * producto con factores declarados) vive en carbonOrg.ts.
 *
 * Endpoints (montados en /api/v1/carbon/demo por routes/loader.ts,
 * ANTES de los routers /carbon que exigen auth):
 *   GET  /options   - sectores CBAM + factores de referencia + defaults
 *   POST /calculate - {sector, quantity, clean_energy_pct} → estimación
 */

import { Router, Request, Response } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import logger from '../services/logger.js';

const router = Router();

// ─── Factores de referencia públicos ────────────────────────────────────────
// Intensidades embebidas típicas por unidad (tCO2e/t producto, o tCO2e/MWh
// para electricidad). Orden de magnitud alineado a benchmarks públicos
// EU/industria — NO son valores CBAM oficiales por instalación; la demo lo
// declara en `methodology` para no mentir.
const SECTORS: Record<
  string,
  {
    label: string;
    unit: 't' | 'mwh';
    unit_label: string;
    intensity_tco2e_per_unit: number;
    min_qty: number;
    max_qty: number;
    step_qty: number;
    default_qty: number;
  }
> = {
  cement: {
    label: 'Cemento',
    unit: 't',
    unit_label: 'toneladas/año',
    intensity_tco2e_per_unit: 0.65,
    min_qty: 100,
    max_qty: 1_000_000,
    step_qty: 100,
    default_qty: 50_000,
  },
  steel: {
    label: 'Acero',
    unit: 't',
    unit_label: 'toneladas/año',
    intensity_tco2e_per_unit: 2.0,
    min_qty: 100,
    max_qty: 1_000_000,
    step_qty: 100,
    default_qty: 30_000,
  },
  aluminium: {
    label: 'Aluminio',
    unit: 't',
    unit_label: 'toneladas/año',
    intensity_tco2e_per_unit: 1.8,
    min_qty: 50,
    max_qty: 500_000,
    step_qty: 50,
    default_qty: 20_000,
  },
  fertilisers: {
    label: 'Fertilizantes',
    unit: 't',
    unit_label: 'toneladas/año',
    intensity_tco2e_per_unit: 1.6,
    min_qty: 100,
    max_qty: 500_000,
    step_qty: 100,
    default_qty: 40_000,
  },
  hydrogen: {
    label: 'Hidrógeno',
    unit: 't',
    unit_label: 'toneladas/año',
    intensity_tco2e_per_unit: 10.0,
    min_qty: 10,
    max_qty: 100_000,
    step_qty: 10,
    default_qty: 5_000,
  },
  electricity: {
    label: 'Electricidad',
    unit: 'mwh',
    unit_label: 'MWh/año',
    intensity_tco2e_per_unit: 0.4,
    min_qty: 1000,
    max_qty: 10_000_000,
    step_qty: 1000,
    default_qty: 100_000,
  },
};

// Precio de referencia del EU ETS (€/tCO2) y tipo de cambio — declarados
// como referencia pública, no cotización en vivo.
const EU_ETS_PRICE_EUR_PER_TCO2 = 85;
const EUR_USD_REFERENCE = 1.08;

const demoLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(req as any),
  message: { error: 'DEMO_LIMIT', message: 'Demostración limitada a 30 consultas por hora.' },
  handler: (_req, res) => {
    res.status(429).json({
      error: 'DEMO_LIMIT',
      message: 'Demostración limitada. Registrate para el producto completo.',
    });
  },
});

const CalculateSchema = z
  .object({
    sector: z.string().max(40),
    quantity: z.number().finite().positive(),
    clean_energy_pct: z.number().min(0).max(100).default(0),
  })
  .strict();

router.get('/options', (_req: Request, res: Response): void => {
  res.json({
    success: true,
    sectors: Object.entries(SECTORS).map(([id, s]) => ({
      id,
      label: s.label,
      unit: s.unit,
      unit_label: s.unit_label,
      min_qty: s.min_qty,
      max_qty: s.max_qty,
      step_qty: s.step_qty,
      default_qty: s.default_qty,
    })),
    references: {
      eu_ets_price_eur_per_tco2: EU_ETS_PRICE_EUR_PER_TCO2,
      eur_usd_reference: EUR_USD_REFERENCE,
      note: 'Precio de referencia público del EU ETS — no es cotización en vivo.',
    },
    disclaimer:
      'Estimación referencial con factores públicos de intensidad. No constituye declaración CBAM ni verificación.',
  });
});

router.post('/calculate', demoLimiter, (req: Request, res: Response) => {
  try {
    const body = CalculateSchema.parse(req.body ?? {});
    const sector = SECTORS[body.sector];
    if (!sector) {
      res.status(400).json({ error: 'SECTOR_UNKNOWN', message: 'Sector no válido.' });
      return;
    }
    const qty = Math.min(sector.max_qty, Math.max(sector.min_qty, body.quantity));
    const cleanPct = Math.min(100, Math.max(0, body.clean_energy_pct));

    const gross_tco2e = qty * sector.intensity_tco2e_per_unit;
    const net_tco2e = gross_tco2e * (1 - cleanPct / 100);
    const cost_eur = net_tco2e * EU_ETS_PRICE_EUR_PER_TCO2;
    const cost_usd = cost_eur * EUR_USD_REFERENCE;

    res.json({
      success: true,
      sector: body.sector,
      sector_label: sector.label,
      quantity: qty,
      quantity_unit: sector.unit === 'mwh' ? 'MWh' : 't',
      clean_energy_pct: cleanPct,
      intensity_tco2e_per_unit: sector.intensity_tco2e_per_unit,
      gross_tco2e: Math.round(gross_tco2e * 100) / 100,
      net_tco2e: Math.round(net_tco2e * 100) / 100,
      cbam_cost_eur: Math.round(cost_eur),
      cbam_cost_usd: Math.round(cost_usd),
      cbam_cost_usd_per_unit:
        qty > 0 ? Math.round((cost_usd / qty) * 100) / 100 : 0,
      references: {
        eu_ets_price_eur_per_tco2: EU_ETS_PRICE_EUR_PER_TCO2,
        eur_usd_reference: EUR_USD_REFERENCE,
      },
      methodology:
        'Estimación referencial: cantidad × intensidad embebida típica pública × (1 − % energía limpia) × precio EU ETS de referencia. No es declaración CBAM.',
    });
  } catch (error) {
    logger.error('[CarbonDemo] calculate failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'No se pudo calcular.' });
  }
});

export default router;
