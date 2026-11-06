import { describe, it, expect, vi, beforeEach } from 'vitest';
import { localDB } from './localDatabase';

describe('localDatabase (PWA Offline Storage)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('manages storage modes accurately', () => {
    localDB.setStorageMode('hybrid');
    expect(localDB.getStorageMode()).toBe('hybrid');

    localDB.setStorageMode('local');
    expect(localDB.getStorageMode()).toBe('local');
  });

  it('exposes CRDT and metric caching helper methods', () => {
    expect(typeof localDB.saveCRDTSnapshot).toBe('function');
    expect(typeof localDB.getCRDTSnapshot).toBe('function');
    expect(typeof localDB.cacheMetrics).toBe('function');
    expect(typeof localDB.getCachedMetrics).toBe('function');
    expect(typeof localDB.addToSyncQueue).toBe('function');
    expect(typeof localDB.getSyncQueue).toBe('function');
  });
});

