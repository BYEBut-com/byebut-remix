import { describe, expect, it } from 'vitest';
import { calculateFeedbackStats, type FeedbackItem } from './useFeedbackLoop';

function feedback(type: FeedbackItem['type'], feature = 'completion'): FeedbackItem {
  return {
    id: `${feature}-${type}`,
    timestamp: 1,
    type,
    context: { feature },
  };
}

describe('calculateFeedbackStats', () => {
  it('calculates prediction accuracy and helpfulness using only their own votes', () => {
    const stats = calculateFeedbackStats([
      feedback('suggestion_accepted'),
      feedback('suggestion_rejected'),
      feedback('prediction_correct'),
      feedback('prediction_correct'),
      feedback('prediction_incorrect'),
      feedback('helpful'),
      feedback('helpful'),
      feedback('not_helpful'),
    ]);

    expect(stats).toMatchObject({
      total: 8,
      accepted: 1,
      rejected: 1,
      accuracy: 2 / 3,
      helpfulness: 1 / 3,
    });
    expect(stats.byFeature.completion).toEqual({
      total: 8,
      accuracy: 2 / 3,
      helpfulness: 1 / 3,
    });
  });

  it('keeps suggestion decisions separate from prediction accuracy', () => {
    const stats = calculateFeedbackStats([
      feedback('prediction_correct'),
      feedback('prediction_incorrect'),
      feedback('helpful'),
    ]);

    expect(stats.accepted).toBe(0);
    expect(stats.rejected).toBe(0);
    expect(stats.accuracy).toBe(0.5);
    expect(stats.helpfulness).toBe(1);
  });

  it('returns zero for unobserved categories and calculates per-feature rates', () => {
    const stats = calculateFeedbackStats([
      feedback('suggestion_accepted', 'completion'),
      feedback('helpful', 'completion'),
      feedback('not_helpful', 'completion'),
      feedback('prediction_incorrect', 'prediction'),
    ]);

    expect(stats.accuracy).toBe(0);
    expect(stats.helpfulness).toBe(0);
    expect(stats.byFeature.completion).toEqual({
      total: 3,
      accuracy: 0,
      helpfulness: 0,
    });
    expect(stats.byFeature.prediction).toEqual({
      total: 1,
      accuracy: 0,
      helpfulness: 0,
    });
  });
});
