import { beforeEach, describe, expect, it, vi } from 'vitest';
import { processUserRiskRecalculation } from './retention.js';
import { calculateChurnRisk } from '../../services/retentionService.js';

vi.mock('../../middleware/auth.js', () => ({
  requireAuth: (_req: any, _res: any, next: () => void) => next(),
  requireAdmin: (_req: any, _res: any, next: () => void) => next(),
}));

vi.mock('../../services/retentionService.js', () => ({
  calculateChurnRisk: vi.fn(),
  segmentUsersByRisk: vi.fn(),
  processRetentionCampaigns: vi.fn(),
  default: { RETENTION_SEQUENCES: [] },
}));

describe('Admin retention recalculation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts recalculations for all requested users in parallel batches', async () => {
    const started: string[] = [];
    const pending = new Map<string, () => void>();

    vi.mocked(calculateChurnRisk).mockImplementation(async (userId: string) => {
      started.push(userId);
      return await new Promise((resolve) => {
        pending.set(userId, () => {
          resolve({
            userId,
            riskLevel: 'low',
            riskScore: 0,
            factors: {
              engagementDrop: 0,
              paymentIssues: 0,
              supportTickets: 0,
              competitorActivity: 0,
              usageDecline: 0,
            },
            lastCalculated: new Date().toISOString(),
          });
        });
      });
    });

    const promise = processUserRiskRecalculation(['user-1', 'user-2']);

    await Promise.resolve();

    expect(started).toEqual(['user-1', 'user-2']);

    pending.get('user-1')?.();
    pending.get('user-2')?.();

    const result = await promise;

    expect(result.processed).toBe(2);
    expect(result.errors).toBe(0);
  });
});
