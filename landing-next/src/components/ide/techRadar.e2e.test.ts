import { describe, expect, it } from 'vitest';

interface TechSignal {
  id: string;
  title: string;
  source: string;
  category: string;
  relevance: number;
  sentiment: 'bullish' | 'bearish' | 'neutral';
  engines: string[];
  summary: string;
  urgency: 'low' | 'medium' | 'high' | 'critical';
}

function computeMarketPulse(signals: TechSignal[]) {
  const bullish = signals.filter((s) => s.sentiment === 'bullish').length;
  const bearish = signals.filter((s) => s.sentiment === 'bearish').length;
  const total = signals.length || 1;
  const aiSignals = signals.filter((s) => s.category === 'ai-ml');
  const cryptoSignals = signals.filter((s) => s.category === 'web3-crypto');
  const regSignals = signals.filter((s) => s.category === 'regulations');

  return {
    techIndex: Math.round(((bullish - bearish + total) / (total * 2)) * 100),
    aiAdoption:
      aiSignals.length > 0
        ? Math.round(aiSignals.reduce((a, s) => a + s.relevance, 0) / aiSignals.length)
        : 50,
    cryptoSentiment:
      cryptoSignals.length > 0
        ? Math.round(
            cryptoSignals.reduce(
              (a, s) => a + (s.sentiment === 'bullish' ? s.relevance : 100 - s.relevance),
              0
            ) / cryptoSignals.length
          )
        : 50,
    regulatoryRisk:
      regSignals.length > 0
        ? Math.round(regSignals.reduce((a, s) => a + s.relevance, 0) / regSignals.length)
        : 30,
  };
}

function computeConvergenceIndex(
  signals: TechSignal[],
  pulse: ReturnType<typeof computeMarketPulse>
): number {
  if (signals.length === 0) return 0;
  const avgRelevance = signals.reduce((acc, s) => acc + s.relevance, 0) / signals.length;
  const pulseFactor = (pulse.techIndex + pulse.aiAdoption) / 2;
  const convergence = avgRelevance * 0.6 + pulseFactor * 0.4;
  return Math.round(convergence * 10) / 10;
}

describe('Tech Radar Signal Synchronization & Market Pulse', () => {
  it('correctly calculates bullish market pulse and high AI adoption', () => {
    const mockSignals: TechSignal[] = [
      {
        id: 'sig-001',
        title: 'Claude 3.7 Hybrid Reasoning',
        source: 'Anthropic',
        category: 'ai-ml',
        relevance: 96,
        sentiment: 'bullish',
        engines: ['code-analysis', 'predictions'],
        summary: 'Hybrid model',
        urgency: 'high',
      },
      {
        id: 'sig-002',
        title: 'Rust 1.86 Incremental Builds',
        source: 'Rust Blog',
        category: 'frameworks',
        relevance: 88,
        sentiment: 'bullish',
        engines: ['technology', 'workflow'],
        summary: 'Fast compiler',
        urgency: 'medium',
      },
      {
        id: 'sig-003',
        title: 'SEC Solana ETF Approval',
        source: 'Bloomberg Crypto',
        category: 'web3-crypto',
        relevance: 92,
        sentiment: 'bullish',
        engines: ['market', 'insights'],
        summary: 'Solana ETF approved',
        urgency: 'medium',
      },
      {
        id: 'sig-004',
        title: 'EU AI Act Enforcement',
        source: 'Official EU',
        category: 'regulations',
        relevance: 98,
        sentiment: 'neutral',
        engines: ['insights', 'market'],
        summary: 'Strict local processing rule',
        urgency: 'critical',
      },
    ];

    const pulse = computeMarketPulse(mockSignals);

    // 3 bullish, 0 bearish, 4 total: (3 - 0 + 4) / 8 = 7/8 = 87.5% -> round 88%
    expect(pulse.techIndex).toBe(88);
    expect(pulse.aiAdoption).toBe(96);
    expect(pulse.cryptoSentiment).toBe(92);
    expect(pulse.regulatoryRisk).toBe(98);

    const convergence = computeConvergenceIndex(mockSignals, pulse);
    expect(convergence).toBeGreaterThan(80);
    expect(convergence).toBeLessThanOrEqual(100);
  });

  it('adjusts regulatory risk and bearish market indicators safely', () => {
    const mockSignals: TechSignal[] = [
      {
        id: 'sig-005',
        title: 'JWT Zero-Day Exploit',
        source: 'CVE',
        category: 'security',
        relevance: 95,
        sentiment: 'bearish',
        engines: ['code-analysis', 'predictions'],
        summary: 'JWT token signing vulnerability',
        urgency: 'critical',
      },
      {
        id: 'sig-006',
        title: 'Crypto Crackdown Warning',
        source: 'SEC',
        category: 'web3-crypto',
        relevance: 80,
        sentiment: 'bearish',
        engines: ['market'],
        summary: 'Strict oversight',
        urgency: 'high',
      },
    ];

    const pulse = computeMarketPulse(mockSignals);
    // 0 bullish, 2 bearish, 2 total: (0 - 2 + 2) / 4 = 0%
    expect(pulse.techIndex).toBe(0);
    // Bearish crypto signal with relevance 80 -> sentiment score 100 - 80 = 20
    expect(pulse.cryptoSentiment).toBe(20);
    expect(pulse.aiAdoption).toBe(50); // Default baseline
  });
});
