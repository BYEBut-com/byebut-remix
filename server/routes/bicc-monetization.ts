/**
 * BICC-as-a-Service Monetization & Metering Routes
 *
 * Implements the commercial model defined in STRATEGIC_GAP_ANALYSIS_2026-10-28.md:
 * - Tiered Enterprise Subscriptions ($5k/mo, $15k/mo, $50k/mo)
 * - Pay-per-GB-month metering ($0.10/GB storage, $0.05/GB transfer, $0.02/GB prefetch)
 * - Cache statistics, savings calculator, and API key provisioning
 */

import { Router, Request, Response } from 'express';
import logger from '../services/logger.js';

const router = Router();

// Pricing Tiers definition from Strategic Gap Analysis 2026-10-28
export const BICC_TIERS = {
  tier_1: {
    id: 'tier_1',
    name: 'Starter Enterprise',
    price_usd_monthly: 5000,
    included_storage_gb: 50,
    sla_percentage: 99.9,
    support: '24/7 email + chat',
    features: [
      '50 GB intelligent compressed cache',
      '87.7% storage reduction guarantee',
      'ML Prefetch predictions',
      'CI/CD GitHub Actions & GitLab integration',
      'SOC 2 Type II audit trail',
    ],
  },
  tier_2: {
    id: 'tier_2',
    name: 'Growth Enterprise',
    price_usd_monthly: 15000,
    included_storage_gb: 200,
    sla_percentage: 99.95,
    support: '24/7 phone + Slack dedicated channel',
    features: [
      '200 GB intelligent compressed cache',
      'Multi-region replication (EU, US, APAC)',
      'Deterministic AST dependency graph caching',
      'Real-time cache invalidate triggers',
      'Dedicated IP licensing option',
    ],
  },
  tier_3: {
    id: 'tier_3',
    name: 'Scale Enterprise',
    price_usd_monthly: 50000,
    included_storage_gb: 1000,
    sla_percentage: 99.99,
    support: 'Dedicated Technical Account Manager',
    features: [
      '1 TB+ intelligent compressed cache',
      'Self-hosted VPC gateway connector',
      'Zero-latency edge acceleration (Tokio engine)',
      'Custom SLA with 10% penalty credit per 0.1% outage',
      'Direct Patent & Trade Secret license bundle',
    ],
  },
} as const;

export const BICC_USAGE_RATES = {
  storage_per_gb_month_usd: 0.1,
  transfer_per_gb_usd: 0.05,
  prefetch_prediction_per_gb_usd: 0.02,
} as const;

// In-memory tenant usage ledger for metering demo/prototype
interface TenantUsageRecord {
  tenant_id: string;
  tier_id: keyof typeof BICC_TIERS;
  cached_bytes_stored: number;
  transferred_bytes: number;
  prefetch_requests: number;
  build_time_saved_minutes: number;
  api_calls_count: number;
  registered_at: string;
}

const tenantLedger = new Map<string, TenantUsageRecord>();

// Seed default demo tenant
tenantLedger.set('tenant_demo', {
  tenant_id: 'tenant_demo',
  tier_id: 'tier_1',
  cached_bytes_stored: 24 * 1024 * 1024 * 1024, // 24 GB
  transferred_bytes: 85 * 1024 * 1024 * 1024, // 85 GB
  prefetch_requests: 1240,
  build_time_saved_minutes: 420.5, // ~7 hrs build time saved
  api_calls_count: 3410,
  registered_at: new Date(Date.now() - 14 * 86400000).toISOString(),
});

/**
 * GET /api/v1/bicc/tiers
 * Returns available commercial tiers, SLAs, and usage pricing
 */
router.get('/tiers', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    service: 'BICC-as-a-Service',
    version: '1.0.0',
    patent_status: 'Patent Pending / Trade Secret (Registry #15)',
    tiers: BICC_TIERS,
    pay_per_gb_rates: BICC_USAGE_RATES,
    guaranteed_reduction: '87.7% storage reduction, 27.5x build speed',
  });
});

/**
 * POST /api/v1/bicc/calculator
 * Calculates estimated monthly cost and build-time savings
 */
router.post('/calculator', (req: Request, res: Response) => {
  const repo_count = Math.max(1, Number(req.body?.repo_count ?? 10));
  const builds_per_day = Math.max(1, Number(req.body?.builds_per_day ?? 50));
  const avg_build_duration_min = Math.max(1, Number(req.body?.avg_build_duration_min ?? 12));
  const estimated_raw_cache_gb = Math.max(1, Number(req.body?.cache_size_gb ?? 150));

  // BICC efficiency model
  const compressed_cache_gb = Number((estimated_raw_cache_gb * 0.123).toFixed(2)); // 87.7% reduction
  const storage_savings_gb = Number((estimated_raw_cache_gb - compressed_cache_gb).toFixed(2));
  const new_build_duration_min = Number((avg_build_duration_min / 27.5).toFixed(2));
  const minutes_saved_per_build = Number(
    (avg_build_duration_min - new_build_duration_min).toFixed(2)
  );
  const monthly_minutes_saved = Number((minutes_saved_per_build * builds_per_day * 22).toFixed(1));

  // Recommend tier
  let recommended_tier = 'tier_1';
  if (compressed_cache_gb > 200) {
    recommended_tier = 'tier_3';
  } else if (compressed_cache_gb > 50) {
    recommended_tier = 'tier_2';
  }

  const selectedTier = BICC_TIERS[recommended_tier as keyof typeof BICC_TIERS];

  res.status(200).json({
    success: true,
    inputs: {
      repo_count,
      builds_per_day,
      avg_build_duration_min,
      estimated_raw_cache_gb,
    },
    bicc_impact: {
      compressed_cache_gb,
      storage_reduction_pct: 87.7,
      storage_savings_gb,
      original_build_time_min: avg_build_duration_min,
      accelerated_build_time_min: new_build_duration_min,
      speedup_factor: '27.5x',
      minutes_saved_per_build,
      monthly_engineer_hours_saved: Number((monthly_minutes_saved / 60).toFixed(1)),
    },
    recommendation: {
      tier: selectedTier.id,
      name: selectedTier.name,
      monthly_cost_usd: selectedTier.price_usd_monthly,
      sla: `${selectedTier.sla_percentage}%`,
      support: selectedTier.support,
    },
  });
});

/**
 * GET /api/v1/bicc/usage/:tenantId
 * Returns current tenant storage consumption, transfer, and invoice preview
 */
router.get('/usage/:tenantId', (req: Request, res: Response) => {
  const tenantId =
    (Array.isArray(req.params.tenantId) ? req.params.tenantId[0] : req.params.tenantId) ?? '';
  const tenant = tenantLedger.get(tenantId);

  if (!tenant) {
    return res.status(404).json({
      success: false,
      error: `Tenant '${tenantId}' not found. Register with POST /api/v1/bicc/provision`,
    });
  }

  const tier = BICC_TIERS[tenant.tier_id];
  const storage_gb = tenant.cached_bytes_stored / (1024 * 1024 * 1024);
  const transfer_gb = tenant.transferred_bytes / (1024 * 1024 * 1024);

  const overage_gb = Math.max(0, storage_gb - tier.included_storage_gb);
  const overage_charge = overage_gb * BICC_USAGE_RATES.storage_per_gb_month_usd;
  const transfer_charge = transfer_gb * BICC_USAGE_RATES.transfer_per_gb_usd;
  const total_invoice_usd = tier.price_usd_monthly + overage_charge + transfer_charge;

  res.status(200).json({
    success: true,
    tenant_id: tenant.tenant_id,
    tier: {
      id: tier.id,
      name: tier.name,
      base_price_monthly_usd: tier.price_usd_monthly,
      included_storage_gb: tier.included_storage_gb,
      sla: `${tier.sla_percentage}%`,
    },
    metering: {
      cached_storage_gb: Number(storage_gb.toFixed(2)),
      overage_gb: Number(overage_gb.toFixed(2)),
      transferred_gb: Number(transfer_gb.toFixed(2)),
      prefetch_requests_total: tenant.prefetch_requests,
      build_hours_saved: Number((tenant.build_time_saved_minutes / 60).toFixed(1)),
      api_calls_count: tenant.api_calls_count,
    },
    billing_preview_usd: {
      base_subscription: tier.price_usd_monthly,
      storage_overage: Number(overage_charge.toFixed(2)),
      data_transfer: Number(transfer_charge.toFixed(2)),
      total_due: Number(total_invoice_usd.toFixed(2)),
    },
  });

  return;
});

/**
 * POST /api/v1/bicc/provision
 * Provisions a new BICC-as-a-Service tenant subscription
 */
router.post('/provision', (req: Request, res: Response) => {
  const { tenant_id, tier_id } = req.body ?? {};

  if (!tenant_id || typeof tenant_id !== 'string') {
    return res.status(400).json({ success: false, error: 'tenant_id is required' });
  }

  const validTier =
    tier_id && tier_id in BICC_TIERS ? (tier_id as keyof typeof BICC_TIERS) : 'tier_1';

  const newRecord: TenantUsageRecord = {
    tenant_id,
    tier_id: validTier,
    cached_bytes_stored: 0,
    transferred_bytes: 0,
    prefetch_requests: 0,
    build_time_saved_minutes: 0,
    api_calls_count: 0,
    registered_at: new Date().toISOString(),
  };

  tenantLedger.set(tenant_id, newRecord);
  logger.info(`[BICC] Tenant provisioned: ${tenant_id} on ${validTier}`);

  res.status(201).json({
    success: true,
    message: 'BICC cache subscription provisioned successfully',
    tenant_id,
    tier: BICC_TIERS[validTier],
    // null: el gateway :4040 (rust-dev-core-gateway) NO expone /api/bicc/*
    // hoy — anunciar una URL muerta era peor que no anunciarla. Cuando el
    // endpoint exista en Rust, volver a poblar este campo.
    bicc_cache_endpoint: null,
  });

  return;
});

export default router;
