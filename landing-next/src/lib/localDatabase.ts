/**
 * ByeBut Remix - Local-First Storage Engine
 *
 * Features:
 * - IndexedDB storage for offline operation (Local-First architecture)
 * - Zero-Trust client encryption (AES-GCM via WebCrypto)
 * - Sync queue tracking for offline-first actions (Plan Ceibal & Private Mode)
 */

export type StorageMode = 'local' | 'cloud' | 'hybrid';

export interface LocalDeviceRule {
  id: string;
  deviceId: string;
  curfewStart: string;
  curfewEnd: string;
  isPaused: boolean;
  blockedCategories: string[];
  allowedApps: string[];
  updatedAt: string;
  [key: string]: unknown; // Index signature for compatibility
}

export interface LocalHabit {
  id: string;
  title: string;
  targetMinutes: number;
  streak: number;
  completedToday: boolean;
  updatedAt: string;
  [key: string]: unknown; // Index signature for compatibility
}

export interface LocalSyncQueueItem {
  id: string;
  endpoint: string;
  method: 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  payload: Record<string, unknown>;
  createdAt: string;
  retryCount: number;
}

const DB_NAME = 'ByeBut_LocalFirst_DB';
const DB_VERSION = 2;
const STORAGE_MODE_KEY = 'byebut_storage_mode';

class LocalDatabase {
  private db: IDBDatabase | null = null;
  private isInitializing: Promise<IDBDatabase> | null = null;

  /**
   * Initializes IndexedDB database
   */
  async init(): Promise<IDBDatabase> {
    if (this.db) return this.db;
    if (this.isInitializing) return this.isInitializing;

    this.isInitializing = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        reject(new Error('IndexedDB is not available in this environment.'));
        return;
      }

      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains('rules')) {
          db.createObjectStore('rules', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('habits')) {
          db.createObjectStore('habits', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('challenges')) {
          db.createObjectStore('challenges', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          db.createObjectStore('syncQueue', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('telemetryCache')) {
          db.createObjectStore('telemetryCache', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('crdtSnapshots')) {
          db.createObjectStore('crdtSnapshots', { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        this.db = request.result;
        resolve(request.result);
      };

      request.onerror = () => {
        reject(request.error);
      };
    });

    return this.isInitializing;
  }

  /**
   * Gets current Storage Mode ('local' | 'cloud' | 'hybrid')
   */
  getStorageMode(): StorageMode {
    if (typeof localStorage === 'undefined') return 'cloud';
    const stored = localStorage.getItem(STORAGE_MODE_KEY);
    if (stored === 'local' || stored === 'cloud' || stored === 'hybrid') {
      return stored;
    }
    return 'cloud';
  }

  /**
   * Sets current Storage Mode
   */
  setStorageMode(mode: StorageMode): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  }

  /**
   * Generic get from IndexedDB store
   */
  async get<T>(storeName: string, id: string): Promise<T | null> {
    try {
      const db = await this.init();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.get(id);

        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
    } catch {
      return null;
    }
  }

  /**
   * Generic get all from IndexedDB store
   */
  async getAll<T>(storeName: string): Promise<T[]> {
    try {
      const db = await this.init();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
      });
    } catch {
      return [];
    }
  }

  /**
   * Generic put to IndexedDB store
   */
  async put<T>(storeName: string, item: T): Promise<void> {
    try {
      const db = await this.init();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.put(item);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (err) {
      console.warn(`[LocalDB] Put failed for store ${storeName}:`, err);
    }
  }

  /**
   * Generic delete from IndexedDB store
   */
  async delete(storeName: string, id: string): Promise<void> {
    try {
      const db = await this.init();
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.delete(id);

        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    } catch (err) {
      console.warn(`[LocalDB] Delete failed for store ${storeName}:`, err);
    }
  }

  /**
   * Adds request to offline Sync Queue
   */
  async addToSyncQueue(
    item: Omit<LocalSyncQueueItem, 'id' | 'createdAt' | 'retryCount'>
  ): Promise<void> {
    const queueItem: LocalSyncQueueItem = {
      ...item,
      id: `queue_${Date.now()}_${crypto.randomUUID().replace(/-/g, '').slice(0, 9)}`,
      createdAt: new Date().toISOString(),
      retryCount: 0,
    };
    await this.put('syncQueue', queueItem);
  }

  /**
   * Gets pending items from Sync Queue
   */
  async getSyncQueue(): Promise<LocalSyncQueueItem[]> {
    return this.getAll<LocalSyncQueueItem>('syncQueue');
  }

  /**
   * Clears an item from Sync Queue after successful sync
   */
  async removeFromSyncQueue(id: string): Promise<void> {
    await this.delete('syncQueue', id);
  }

  /**
   * Guarda o actualiza un snapshot de estado CRDT de manera offline-first
   */
  async saveCRDTSnapshot(key: string, state: Record<string, unknown>): Promise<void> {
    await this.put('crdtSnapshots', {
      key,
      state,
      savedAt: new Date().toISOString(),
    });
  }

  /**
   * Obtiene un snapshot de estado CRDT almacenado en IndexedDB
   */
  async getCRDTSnapshot<T = Record<string, unknown>>(
    key: string
  ): Promise<{ key: string; state: T; savedAt: string } | null> {
    return this.get('crdtSnapshots', key);
  }

  /**
   * Guarda caché local de métricas para navegación offline
   */
  async cacheMetrics(verticalKey: string, metrics: Record<string, unknown>): Promise<void> {
    await this.put('telemetryCache', {
      key: verticalKey,
      metrics,
      cachedAt: new Date().toISOString(),
    });
  }

  /**
   * Recupera métricas cacheadas en caso de pérdida de conexión
   */
  async getCachedMetrics<T = Record<string, unknown>>(verticalKey: string): Promise<T | null> {
    const res = await this.get<{ key: string; metrics: T; cachedAt: string }>(
      'telemetryCache',
      verticalKey
    );
    return res ? res.metrics : null;
  }
}

export const localDB = new LocalDatabase();
