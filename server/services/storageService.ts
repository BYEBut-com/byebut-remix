/**
 * Storage Service - Abstracción para storage modes (local/cloud/hybrid)
 * 
 * Implementa la lógica de almacenamiento según el storage_mode del dispositivo:
 * - local: SQLite real (implementado 2026-09-04) + Redis opcional como cache
 * - cloud: Todo a Supabase (comportamiento actual)
 * - hybrid: Buffer en Redis + sync periódica a Supabase
 * 
 * Updated: 2026-09-04 - SQLite real implementation for local mode
 */

import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import Database from 'better-sqlite3';
import * as path from 'path';
import * as fs from 'fs';

// Redis es opcional - solo se usa en hybrid/local modes
let Redis: any = null;

async function loadRedis() {
  try {
    // @ts-ignore ioredis is optional dependency
    const ioredisModule = await import('ioredis');
    Redis = ioredisModule.default || ioredisModule.Redis;
  } catch (e) {
    // Redis no disponible, storage local/hybrid no funcionarán
    logger.warn('ioredis not installed, local/hybrid storage modes unavailable');
  }
}

// Call loadRedis at module init
loadRedis().catch(err => logger.error('Failed to load Redis', err));

// SQLite database for local storage
let localDb: Database.Database | null = null;

function getLocalDb(): Database.Database {
  if (!localDb) {
    const dbDir = path.join(process.cwd(), 'data', 'local_storage');
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    
    const dbPath = path.join(dbDir, 'telemetry.db');
    localDb = new Database(dbPath);
    
    // Create table if not exists
    localDb.exec(`
      CREATE TABLE IF NOT EXISTS telemetry (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        device_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        cpu_usage REAL,
        memory_usage REAL,
        network_status TEXT,
        metadata TEXT,
        timestamp DATETIME NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      
      CREATE INDEX IF NOT EXISTS idx_device_id ON telemetry(device_id);
      CREATE INDEX IF NOT EXISTS idx_timestamp ON telemetry(timestamp);
    `);
    
    logger.info('SQLite local storage initialized', { dbPath });
  }
  
  return localDb;
}

export type StorageMode = 'local' | 'cloud' | 'hybrid';

export interface TelemetryData {
  device_id: string;
  user_id: string;
  cpu_usage?: number;
  memory_usage?: number;
  network_status?: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface StorageConfig {
  mode: StorageMode;
  redisClient?: any; // Redis from ioredis (optional)
  syncIntervalMs?: number; // Para hybrid mode
}

export class StorageService {
  private config: StorageConfig;
  private syncTimers: Map<string, NodeJS.Timeout> = new Map();

  constructor(config: StorageConfig) {
    this.config = {
      syncIntervalMs: 15 * 60 * 1000, // 15 min default
      ...config,
    };
  }

  /**
   * Guarda telemetría según el storage mode
   */
  async saveTelemetry(data: TelemetryData): Promise<void> {
    const { mode } = this.config;

    try {
      switch (mode) {
        case 'local':
          await this.saveToLocal(data);
          break;
        case 'cloud':
          await this.saveToCloud(data);
          break;
        case 'hybrid':
          await this.saveToHybrid(data);
          break;
        default:
          throw new Error(`Unknown storage mode: ${mode}`);
      }
    } catch (error) {
      logger.error('StorageService.saveTelemetry error', { mode, error });
      throw error;
    }
  }

  /**
   * Recupera telemetría según storage mode
   */
  async retrieveTelemetry(deviceId: string, limit: number = 100): Promise<TelemetryData[]> {
    const { mode } = this.config;

    try {
      switch (mode) {
        case 'local':
          return await this.retrieveFromLocal(deviceId, limit);
        case 'cloud':
          return await this.retrieveFromCloud(deviceId, limit);
        case 'hybrid':
          return await this.retrieveFromHybrid(deviceId, limit);
        default:
          throw new Error(`Unknown storage mode: ${mode}`);
      }
    } catch (error) {
      logger.error('StorageService.retrieveTelemetry error', { mode, deviceId, error });
      throw error;
    }
  }

  /**
   * LOCAL MODE: SQLite real + Redis opcional como cache
   */
  private async saveToLocal(data: TelemetryData): Promise<void> {
    // Primary storage: SQLite
    const db = getLocalDb();
    
    const stmt = db.prepare(`
      INSERT INTO telemetry (device_id, user_id, cpu_usage, memory_usage, network_status, metadata, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      data.device_id,
      data.user_id,
      data.cpu_usage,
      data.memory_usage,
      data.network_status,
      data.metadata ? JSON.stringify(data.metadata) : null,
      data.timestamp.toISOString()
    );
    
    // Optional: Cache in Redis if available
    if (this.config.redisClient) {
      const key = `telemetry:local:${data.device_id}`;
      const payload = JSON.stringify(data);
      
      await this.config.redisClient.lpush(key, payload);
      await this.config.redisClient.ltrim(key, 0, 99); // Keep last 100 in cache
      await this.config.redisClient.expire(key, 60 * 60); // 1 hour cache TTL
    }
    
    logger.debug('Telemetry saved to local SQLite', { deviceId: data.device_id });
  }

  private async retrieveFromLocal(deviceId: string, limit: number): Promise<TelemetryData[]> {
    // Primary: SQLite
    const db = getLocalDb();
    
    const stmt = db.prepare(`
      SELECT device_id, user_id, cpu_usage, memory_usage, network_status, metadata, timestamp
      FROM telemetry
      WHERE device_id = ?
      ORDER BY timestamp DESC
      LIMIT ?
    `);
    
    const rows = stmt.all(deviceId, limit);
    
    const results = rows.map((row: any) => ({
      device_id: row.device_id,
      user_id: row.user_id,
      cpu_usage: row.cpu_usage,
      memory_usage: row.memory_usage,
      network_status: row.network_status,
      timestamp: new Date(row.timestamp),
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined,
    }));
    
    // Optional: Enhance with Redis cache if available
    if (this.config.redisClient && results.length < limit) {
      const key = `telemetry:local:${deviceId}`;
      const rawData = await this.config.redisClient.lrange(key, 0, limit - results.length - 1);
      
      const cachedData = rawData.map((item: string) => JSON.parse(item));
      const combined = [...results, ...cachedData];
      
      // Dedup by timestamp
      const unique = Array.from(
        new Map(combined.map((item) => [item.timestamp.toISOString(), item])).values()
      );
      
      return unique.slice(0, limit);
    }
    
    return results;
  }

  /**
   * CLOUD MODE: Directo a Supabase
   */
  private async saveToCloud(data: TelemetryData): Promise<void> {
    const { error } = await supabaseAdmin
      .from('device_telemetry')
      .insert({
        device_id: data.device_id,
        user_id: data.user_id,
        cpu_usage: data.cpu_usage,
        memory_usage: data.memory_usage,
        network_status: data.network_status,
        metadata: data.metadata,
        created_at: data.timestamp.toISOString(),
      });

    if (error) {
      throw new Error(`Cloud storage error: ${error.message}`);
    }
  }

  private async retrieveFromCloud(deviceId: string, limit: number): Promise<TelemetryData[]> {
    const { data, error } = await supabaseAdmin
      .from('device_telemetry')
      .select('*')
      .eq('device_id', deviceId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      throw new Error(`Cloud retrieval error: ${error.message}`);
    }

    return (data || []).map((row) => ({
      device_id: row.device_id,
      user_id: row.user_id,
      cpu_usage: row.cpu_usage,
      memory_usage: row.memory_usage,
      network_status: row.network_status,
      timestamp: new Date(row.created_at),
      metadata: row.metadata,
    }));
  }

  /**
   * HYBRID MODE: Buffer en Redis + sync periódica a Supabase
   */
  private async saveToHybrid(data: TelemetryData): Promise<void> {
    // 1. Guardar en buffer (Redis)
    await this.saveToLocal(data);

    // 2. Iniciar sync timer si no existe
    if (!this.syncTimers.has(data.device_id)) {
      this.startSyncTimer(data.device_id);
    }
  }

  private async retrieveFromHybrid(deviceId: string, limit: number): Promise<TelemetryData[]> {
    // Prioridad: Local (más reciente) + Cloud (histórico)
    const localData = await this.retrieveFromLocal(deviceId, limit);
    const cloudData = await this.retrieveFromCloud(deviceId, limit);

    // Merge y dedup por timestamp
    const combined = [...localData, ...cloudData];
    const unique = Array.from(
      new Map(combined.map((item) => [item.timestamp.toISOString(), item])).values()
    );

    return unique.slice(0, limit);
  }

  /**
   * Sync timer para hybrid mode
   */
  private startSyncTimer(deviceId: string): void {
    const timer = setInterval(async () => {
      try {
        await this.syncHybridData(deviceId);
      } catch (error) {
        logger.error('Hybrid sync error', { deviceId, error });
      }
    }, this.config.syncIntervalMs);

    this.syncTimers.set(deviceId, timer);

    logger.info('Hybrid sync timer started', {
      deviceId,
      intervalMs: this.config.syncIntervalMs,
    });
  }

  /**
   * Sincroniza buffer local → cloud (hybrid mode)
   */
  private async syncHybridData(deviceId: string): Promise<void> {
    if (!this.config.redisClient) return;

    const key = `telemetry:local:${deviceId}`;
    const batch = await this.config.redisClient.lrange(key, 0, 99); // Sync 100 at a time

    if (batch.length === 0) return;

    const records = batch.map((item: string) => {
      const data: TelemetryData = JSON.parse(item);
      return {
        device_id: data.device_id,
        user_id: data.user_id,
        cpu_usage: data.cpu_usage,
        memory_usage: data.memory_usage,
        network_status: data.network_status,
        metadata: data.metadata,
        created_at: data.timestamp.toISOString(),
      };
    });

    const { error } = await supabaseAdmin.from('device_telemetry').insert(records);

    if (error) {
      logger.error('Hybrid sync to cloud failed', { deviceId, error });
      return;
    }

    // Remove synced items from buffer
    await this.config.redisClient.ltrim(key, batch.length, -1);

    logger.info('Hybrid sync completed', {
      deviceId,
      recordsSynced: batch.length,
    });
  }

  /**
   * Cleanup: detiene sync timers y cierra SQLite
   */
  cleanup(): void {
    for (const [deviceId, timer] of this.syncTimers.entries()) {
      clearInterval(timer);
      logger.info('Sync timer stopped', { deviceId });
    }
    this.syncTimers.clear();
    
    // Close SQLite connection
    if (localDb) {
      localDb.close();
      localDb = null;
      logger.info('SQLite local storage closed');
    }
  }
}

/**
 * Factory: crea StorageService basado en device storage_mode
 */
export function createStorageService(
  mode: StorageMode,
  redisClient?: any
): StorageService {
  return new StorageService({
    mode,
    redisClient,
    syncIntervalMs: parseInt(process.env.SYNC_INTERVAL_MS || '900000', 10), // 15 min
  });
}
