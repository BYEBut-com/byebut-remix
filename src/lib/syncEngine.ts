/**
 * ByeBut Remix - Local-First Sync Engine
 * 
 * Responsibilities:
 * - Monitors online/offline network connectivity.
 * - Flushes pending mutations from IndexedDB offline queue when network reconnects.
 * - Respects storage_mode: 'local' (blocks background sync for privacy/Plan Ceibal).
 */

import { localDB, LocalSyncQueueItem } from './localDatabase';

export interface SyncStatus {
  isOnline: boolean;
  pendingQueueLength: number;
  lastSyncedAt: string | null;
  isSyncing: boolean;
}

type SyncStatusListener = (status: SyncStatus) => void;

class SyncEngine {
  private isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private isSyncing: boolean = false;
  private lastSyncedAt: string | null = null;
  private listeners: Set<SyncStatusListener> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleOnline());
      window.addEventListener('offline', () => this.handleOffline());
    }
  }

  /**
   * Subscribe to sync status updates
   */
  subscribe(listener: SyncStatusListener): () => void {
    this.listeners.add(listener);
    this.notifyStatus();
    return () => this.listeners.delete(listener);
  }

  private notifyStatus(): void {
    localDB.getSyncQueue().then((queue) => {
      const status: SyncStatus = {
        isOnline: this.isOnline,
        pendingQueueLength: queue.length,
        lastSyncedAt: this.lastSyncedAt,
        isSyncing: this.isSyncing,
      };
      this.listeners.forEach((listener) => listener(status));
    });
  }

  private handleOnline(): void {
    this.isOnline = true;
    this.notifyStatus();
    this.flushQueue();
  }

  private handleOffline(): void {
    this.isOnline = false;
    this.notifyStatus();
  }

  /**
   * Flushes offline queue items to Cloud API if online and mode permits
   */
  async flushQueue(): Promise<void> {
    const storageMode = localDB.getStorageMode();

    // Zero-Trust / Plan Ceibal Privacy Mode: Never sync to cloud
    if (storageMode === 'local') {
      return;
    }

    if (!this.isOnline || this.isSyncing) {
      return;
    }

    this.isSyncing = true;
    this.notifyStatus();

    try {
      const queue = await localDB.getSyncQueue();
      if (queue.length === 0) {
        this.isSyncing = false;
        this.notifyStatus();
        return;
      }

      for (const item of queue) {
        try {
          const success = await this.executeSyncItem(item);
          if (success) {
            await localDB.removeFromSyncQueue(item.id);
          }
        } catch (err) {
          console.warn(`[SyncEngine] Failed to sync item ${item.id}:`, err);
        }
      }

      this.lastSyncedAt = new Date().toISOString();
    } finally {
      this.isSyncing = false;
      this.notifyStatus();
    }
  }

  private async executeSyncItem(item: LocalSyncQueueItem): Promise<boolean> {
    try {
      const response = await fetch(item.endpoint, {
        method: item.method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(item.payload),
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  /**
   * Force manual sync trigger
   */
  async forceSync(): Promise<void> {
    await this.flushQueue();
  }
}

export const syncEngine = new SyncEngine();
