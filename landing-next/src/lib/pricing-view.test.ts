import { describe, it, expect } from 'vitest';
import { getPricingTables, audienceForSegment } from '@/lib/pricing-view';

describe('pricing-view', () => {
  it('returns 4 audiences', () => {
    const tables = getPricingTables(null, 'USD');
    expect(tables.map((t) => t.audience)).toEqual(['families', 'schools', 'organizations', 'esg']);
  });
  it('family plans show chargeable prices (FAMILY_PRICING SSOT)', () => {
    const fam = getPricingTables(null, 'USD').find((t) => t.audience === 'families')!;
    expect(fam.plans.length).toBe(3);
    expect(fam.plans.map((p) => p.price)).toEqual(['$0', '$6.99', '$9.99']);
  });
  it('UYU uses native family prices', () => {
    const fam = getPricingTables(null, 'UYU').find((t) => t.audience === 'families')!;
    expect(fam.plans[1].price).toContain('290'); // FAMILY_PRICING.basic.monthlyUYU
    expect(fam.plans[2].price).toContain('390'); // FAMILY_PRICING.premium.monthlyUYU
  });
  it('schools plans from SSOT', () => {
    const sch = getPricingTables('schools', 'USD').find((t) => t.audience === 'schools')!;
    expect(sch.plans.length).toBe(4);
    expect(sch.plans[1].price).toBe('$25');
  });
  it('organizations has seat tiers', () => {
    const org = getPricingTables('enterprise', 'USD').find((t) => t.audience === 'organizations')!;
    expect(org.seatTiers!.length).toBe(4);
    expect(org.seatTiers![0].monthlyPerSeat).toContain('$10');
    expect(org.segmentModels!.length).toBeGreaterThan(0);
  });
  it('audience mapping', () => {
    expect(audienceForSegment('families')).toBe('families');
    expect(audienceForSegment('schools')).toBe('schools');
    expect(audienceForSegment('enterprise')).toBe('organizations');
    expect(audienceForSegment('esg')).toBe('esg');
    expect(audienceForSegment(null)).toBe('families');
  });
});
