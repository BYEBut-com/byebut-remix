import { describe, expect, it } from 'vitest';
import { readLatestBedsAttestation } from './verificationData';

describe('readLatestBedsAttestation', () => {
  it('selects the most recent valid entry regardless of response order', () => {
    const result = readLatestBedsAttestation({
      success: true,
      data: {
        attestations: [
          {
            hash: 'older-hash',
            created_at: 1700000000,
            finality: 'single_node',
            payload: { sessions: 2 },
          },
          {
            hash: 'newer-hash',
            created_at: 1700000001,
            finality: 'single_node',
            payload: { sessions: 3 },
          },
        ],
      },
    });

    expect(result).toEqual({
      hash: 'newer-hash',
      createdAt: 1700000001,
      finality: 'single_node',
      payload: { sessions: 3 },
    });
  });

  it('ignores malformed entries and returns null when none are valid', () => {
    expect(
      readLatestBedsAttestation({
        data: {
          attestations: [{ hash: 'invalid', created_at: Number.NaN, finality: '', payload: {} }],
        },
      })
    ).toBeNull();
  });
});
