import { describe, it, expect, beforeEach } from 'vitest';
import { localDB } from '../localDatabase';
import { syncEngine } from '../syncEngine';

describe('LocalDatabase & SyncEngine (Local-First Architecture)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('should default to cloud storage mode', () => {
    const mode = localDB.getStorageMode();
    expect(mode).toBe('cloud');
  });

  it('should save and retrieve storage mode preference', () => {
    localDB.setStorageMode('local');
    expect(localDB.getStorageMode()).toBe('local');

    localDB.setStorageMode('hybrid');
    expect(localDB.getStorageMode()).toBe('hybrid');
  });

  it('should allow subscribing to sync engine status', async () => {
    let currentStatus: any = null;
    const unsubscribe = syncEngine.subscribe((status) => {
      currentStatus = status;
    });

    await new Promise((r) => setTimeout(r, 50));

    expect(currentStatus).not.toBeNull();
    expect(currentStatus?.isOnline).toBeDefined();

    unsubscribe();
  });
});
