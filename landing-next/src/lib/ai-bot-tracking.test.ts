import { beforeEach, describe, expect, it } from 'vitest';
import {
  classifyAiSurface,
  detectAiAgent,
  getAiBotStats,
  isAiRelevantPath,
  recordAiBotHit,
  resetAiBotStats,
} from './ai-bot-tracking';

describe('ai-bot-tracking', () => {
  beforeEach(() => {
    resetAiBotStats();
  });

  it('detects known AI crawlers and categories', () => {
    expect(
      detectAiAgent('Mozilla/5.0 (compatible; GPTBot/1.0; +https://openai.com/gptbot)')
    ).toEqual({ agent: 'GPTBot', category: 'training' });
    expect(detectAiAgent('Mozilla/5.0 (compatible; PerplexityBot/1.0)')).toEqual({
      agent: 'PerplexityBot',
      category: 'search',
    });
    expect(detectAiAgent('ChatGPT-User/1.0')).toEqual({
      agent: 'ChatGPT-User',
      category: 'user_fetch',
    });
    expect(detectAiAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0')).toBeNull();
  });

  it('classifies AI relevant surfaces', () => {
    expect(classifyAiSurface('/llms.txt')).toBe('llms');
    expect(classifyAiSurface('/llms-full.txt')).toBe('llms');
    expect(classifyAiSurface('/robots.txt')).toBe('robots');
    expect(classifyAiSurface('/factcheck')).toBe('page');
    expect(isAiRelevantPath('/llms.txt')).toBe(true);
    expect(isAiRelevantPath('/pricing')).toBe(false);
  });

  it('records hits and returns snapshot stats', () => {
    recordAiBotHit({
      agent: 'GPTBot',
      pathname: '/llms.txt',
      now: new Date('2026-12-27T21:00:00.000Z'),
    });
    recordAiBotHit({
      agent: 'PerplexityBot',
      pathname: '/factcheck',
      now: new Date('2026-12-27T21:01:00.000Z'),
    });
    recordAiBotHit({
      agent: 'GPTBot',
      pathname: '/llms.txt',
      now: new Date('2026-12-27T21:02:00.000Z'),
    });

    expect(getAiBotStats()).toEqual({
      totalHits: 3,
      llmsHits: 2,
      byAgent: { GPTBot: 2, PerplexityBot: 1 },
      byPath: { '/llms.txt': 2, '/factcheck': 1 },
      lastSeenAt: '2026-12-27T21:02:00.000Z',
    });
  });
});
