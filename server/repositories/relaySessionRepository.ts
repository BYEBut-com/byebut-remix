/**
 * ByeBut Backend - Relay Session Repository
 *
 * Data access layer for relay session operations using PostgreSQL connection pool.
 */

import { query } from '../services/dbPool.js';
import { NotFoundError } from '../middleware/errorHandler.js';

export interface RelaySession {
  id: string;
  session_id: string;
  owner_user_id: string;
  created_at: Date;
  expires_at: Date | null;
  device_ids: any; // JSONB
  messages_relayed: number;
  bytes_transferred: number;
  is_active: boolean;
  closed_at: Date | null;
}

export interface CreateRelaySessionInput {
  session_id: string;
  owner_user_id: string;
  device_ids: string[];
  expires_at?: Date;
}

export class RelaySessionRepository {
  /**
   * Find relay session by ID
   */
  async findById(id: string): Promise<RelaySession> {
    const result = await query<RelaySession>(
      'SELECT * FROM relay_sessions WHERE id = $1',
      [id]
    );

    if (result.length === 0) {
      throw new NotFoundError('Relay session not found', 'SESSION_NOT_FOUND');
    }

    const session = result[0];
    if (!session) {
      throw new NotFoundError('Relay session not found', 'SESSION_NOT_FOUND');
    }

    return session;
  }

  /**
   * Find relay session by session_id
   */
  async findBySessionId(sessionId: string): Promise<RelaySession | null> {
    const result = await query<RelaySession>(
      'SELECT * FROM relay_sessions WHERE session_id = $1',
      [sessionId]
    );

    return result[0] ?? null;
  }

  /**
   * Find all active sessions for a user
   */
  async findActiveByUserId(userId: string): Promise<RelaySession[]> {
    return query<RelaySession>(
      'SELECT * FROM relay_sessions WHERE owner_user_id = $1 AND is_active = true ORDER BY created_at DESC',
      [userId]
    );
  }

  /**
   * Create a new relay session
   */
  async create(input: CreateRelaySessionInput): Promise<RelaySession> {
    const expiresAt = input.expires_at ?? null;
    const result = await query<RelaySession>(
      `INSERT INTO relay_sessions (session_id, owner_user_id, device_ids, expires_at, messages_relayed, bytes_transferred, is_active)
       VALUES ($1, $2, $3, $4, 0, 0, true)
       RETURNING *`,
       [input.session_id, input.owner_user_id, JSON.stringify(input.device_ids), expiresAt]
    );

    const session = result[0];
    if (!session) {
      throw new NotFoundError('Failed to create relay session', 'SESSION_CREATE_FAILED');
    }

    return session;
  }

  /**
   * Update session stats
   */
  async updateStats(sessionId: string, messagesRelayed: number, bytesTransferred: number): Promise<RelaySession> {
    const result = await query<RelaySession>(
      `UPDATE relay_sessions 
       SET messages_relayed = messages_relayed + $1, bytes_transferred = bytes_transferred + $2
       WHERE session_id = $3
       RETURNING *`,
      [messagesRelayed, bytesTransferred, sessionId]
    );

    if (result.length === 0) {
      throw new NotFoundError('Relay session not found', 'SESSION_NOT_FOUND');
    }

    const session = result[0];
    if (!session) {
      throw new NotFoundError('Relay session not found', 'SESSION_NOT_FOUND');
    }

    return session;
  }

  /**
   * Close session
   */
  async closeSession(sessionId: string): Promise<RelaySession> {
    const result = await query<RelaySession>(
      `UPDATE relay_sessions 
       SET is_active = false, closed_at = NOW()
       WHERE session_id = $1
       RETURNING *`,
      [sessionId]
    );

    if (result.length === 0) {
      throw new NotFoundError('Relay session not found', 'SESSION_NOT_FOUND');
    }

    const session = result[0];
    if (!session) {
      throw new NotFoundError('Relay session not found', 'SESSION_NOT_FOUND');
    }

    return session;
  }

  /**
   * Check if user owns session
   */
  async isOwnedByUser(sessionId: string, userId: string): Promise<boolean> {
    const result = await query<{ count: number }>(
      'SELECT COUNT(*) as count FROM relay_sessions WHERE session_id = $1 AND owner_user_id = $2',
      [sessionId, userId]
    );

    return (result[0]?.count ?? 0) > 0;
  }

  /**
   * Cleanup expired sessions
   */
  async cleanupExpiredSessions(): Promise<number> {
    const result = await query<{ count: number }>(
      `UPDATE relay_sessions 
       SET is_active = false, closed_at = NOW()
       WHERE is_active = true AND expires_at IS NOT NULL AND expires_at < NOW()
       RETURNING COUNT(*) as count`
    );

    return result[0]?.count || 0;
  }
}

export const relaySessionRepository = new RelaySessionRepository();
