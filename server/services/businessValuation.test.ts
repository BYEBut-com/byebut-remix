import { describe, expect, it } from 'vitest';
import {
  buildBrokerAISuite,
  computeBusinessValuation,
  findComparableDeals,
} from './businessValuation.js';

describe('businessValuation', () => {
  it('returns pre_revenue honesty flag when revenue and profit are 0', () => {
    const res = computeBusinessValuation({
      asset_type: 'saas',
      annual_revenue_usd: 0,
      monthly_net_profit_usd: 0,
      owner_addbacks_annual_usd: 0,
      age_years: 1,
      has_trademark_or_ip: false,
      single_channel_risk: false,
      currency: 'USD',
    });
    expect(res.status).toBe('pre_revenue');
    expect(res.evidence).toBe('pre_revenue');
    expect(res.valuation_usd).toBeNull();
  });

  it('computes SaaS valuation band using Flippa benchmark prior and adjustments', () => {
    const res = computeBusinessValuation({
      business_name: 'EcoMetrics SaaS',
      asset_type: 'saas',
      niche: 'ESG',
      annual_revenue_usd: 300000,
      monthly_net_profit_usd: 12000,
      owner_addbacks_annual_usd: 16000,
      age_years: 4,
      growth_yoy_pct: 60,
      churn_rate_pct: 4,
      annual_plans_pct: 70,
      owner_hours_per_week: 10,
      has_trademark_or_ip: true,
      single_channel_risk: false,
      currency: 'USD',
    });
    expect(res.status).toBe('ok');
    expect(res.valuation_usd).not.toBeNull();
    expect(res.valuation_usd!.low).toBeLessThan(res.valuation_usd!.mid);
    expect(res.valuation_usd!.mid).toBeLessThan(res.valuation_usd!.high);
    expect(res.adjustments.length).toBeGreaterThan(0);
    expect(res.readiness_score).toBeGreaterThan(60);
    expect(res.evidence).toBe('low'); // n=3 in SaaS benchmark
  });

  it('finds k-NN comparable deals with z-normalized distance', () => {
    const comps = findComparableDeals(
      {
        asset_type: 'ecommerce',
        annual_revenue_usd: 500000,
        monthly_net_profit_usd: 15000,
        owner_addbacks_annual_usd: 0,
        age_years: 4,
        has_trademark_or_ip: false,
        single_channel_risk: false,
        currency: 'USD',
      },
      3
    );
    expect(comps.status).toBe('ok');
    expect(comps.n_neighbors).toBe(3);
    expect(comps.nearest_distance).not.toBeNull();
    expect(comps.neighbors.length).toBe(3);
  });

  it('builds BrokerAI suite with P&L, CIM, and hash-chained Data Room', () => {
    const suite = buildBrokerAISuite({
      business_name: 'Atlas Apps',
      asset_type: 'ios_app',
      annual_revenue_usd: 400000,
      monthly_net_profit_usd: 15000,
      owner_addbacks_annual_usd: 20000,
      age_years: 3,
      churn_rate_pct: 5,
      has_trademark_or_ip: true,
      single_channel_risk: false,
      currency: 'USD',
    });
    expect(suite.success).toBe(true);
    expect(suite.pnl.sde_normalized_usd).toBe(200000);
    expect(suite.cim.title).toContain('Atlas Apps');
    expect(suite.data_room.hash_chain_seal.seal_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(suite.data_room.checklist.length).toBe(6);
  });
});
