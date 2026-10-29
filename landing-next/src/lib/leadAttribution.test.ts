import { describe, expect, it } from 'vitest';
import { getLeadAttribution, summarizeLeadAttribution } from './leadAttribution';

describe('lead attribution', () => {
  it('extracts utm and campaign metadata from a url string', () => {
    const attribution = getLeadAttribution(
      '?utm_source=linkedin&utm_medium=social&utm_campaign=parent-wellbeing&utm_content=hero-cta&ref=family-guide'
    );

    expect(attribution.source).toBe('linkedin');
    expect(attribution.medium).toBe('social');
    expect(attribution.campaign).toBe('parent-wellbeing');
    expect(attribution.content).toBe('hero-cta');
    expect(attribution.referral).toBe('family-guide');
  });

  it('summarizes source data and creates a stable campaign map', () => {
    const summary = summarizeLeadAttribution([
      { source: 'linkedin', campaign: 'parent-wellbeing', count: 3 },
      { source: 'newsletter', campaign: 'family-guide', count: 2 },
      { source: 'linkedin', campaign: 'parent-wellbeing', count: 2 },
    ]);

    expect(summary.total).toBe(7);
    expect(summary.sources.linkedin).toBe(5);
    expect(summary.sources.newsletter).toBe(2);
    expect(summary.campaigns['parent-wellbeing']).toBe(5);
  });
});
