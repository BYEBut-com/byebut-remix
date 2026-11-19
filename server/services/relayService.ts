/**
 * ByeBut Backend - Relay Service
 *
 * Business logic layer for relay session operations.
 */

import { relaySessionRepository } from '../repositories/index.js';
import { deviceRepository } from '../repositories/index.js';
import { rustBridge } from '../index.js';
import { NotFoundError, BadRequestError, ForbiddenError } from '../middleware/errorHandler.js';
import { auditLog, extractIp } from './auditLogger.js';
import { supabaseAdmin } from './supabaseClient.js';
import { randomInt, randomUUID } from 'crypto';

export interface CreateRelaySessionInput {
  device_ids: string[];
  expires_at?: Date;
}

export interface RelaySessionStats {
  session_id: string;
  created_at: Date;
  device_count: number;
  messages_relayed: number;
  bytes_transferred: number;
  is_active: boolean;
}

export class RelayService {
  /**
   * Create a new relay session
   */
  async createSession(userId: string, input: CreateRelaySessionInput) {
    // Validate device IDs
    if (!input.device_ids || input.device_ids.length < 2) {
      throw new BadRequestError('At least 2 device IDs are required', 'INSUFFICIENT_DEVICES');
    }

    // Verify all devices belong to the user
    for (const deviceId of input.device_ids) {
      const device = await deviceRepository.findByDeviceId(deviceId);

      if (!device) {
        throw new NotFoundError(`Device ${deviceId} not found`, 'DEVICE_NOT_FOUND');
      }

      if (device.owner_id !== userId) {
        throw new ForbiddenError(
          `Device ${deviceId} does not belong to user`,
          'DEVICE_ACCESS_DENIED'
        );
      }
    }

    // Generate session ID
    const sessionId = `relay_${Date.now()}_${randomUUID().replace(/-/g, '').slice(0, 9)}`;

    // Create session in database
    const session = await relaySessionRepository.create({
      session_id: sessionId,
      owner_user_id: userId,
      device_ids: input.device_ids,
      expires_at: input.expires_at,
    });

    // Create session in Rust sidecar
    try {
      await rustBridge.createRelaySession(input.device_ids);
    } catch (error) {
      // Rollback database creation if Rust fails
      await relaySessionRepository.closeSession(sessionId);
      throw new Error('Failed to create relay session in Rust sidecar');
    }

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'relay_session_create',
      success: true,
      additionalMetadata: {
        session_id: sessionId,
        device_count: input.device_ids.length,
      },
    });

    return {
      session_id: sessionId,
      device_ids: input.device_ids,
      created_at: session.created_at,
      expires_at: session.expires_at,
    };
  }

  /**
   * Get session statistics
   */
  async getSessionStats(userId: string, sessionId: string): Promise<RelaySessionStats> {
    const session = await relaySessionRepository.findBySessionId(sessionId);

    if (!session) {
      throw new NotFoundError('Relay session not found', 'SESSION_NOT_FOUND');
    }

    // Verify ownership
    if (session.owner_user_id !== userId) {
      throw new ForbiddenError('Session does not belong to user', 'SESSION_ACCESS_DENIED');
    }

    // Get stats from Rust sidecar
    try {
      const rustStats = await rustBridge.getRelaySessionStats(sessionId);

      // Update database with latest stats
      await relaySessionRepository.updateStats(
        sessionId,
        rustStats.messages_relayed || 0,
        rustStats.bytes_transferred || 0
      );

      return {
        session_id: sessionId,
        created_at: session.created_at,
        device_count: session.device_ids.length,
        messages_relayed: rustStats.messages_relayed || session.messages_relayed,
        bytes_transferred: rustStats.bytes_transferred || session.bytes_transferred,
        is_active: session.is_active,
      };
    } catch (error) {
      // Fallback to database stats if Rust is unavailable
      return {
        session_id: sessionId,
        created_at: session.created_at,
        device_count: session.device_ids.length,
        messages_relayed: session.messages_relayed,
        bytes_transferred: session.bytes_transferred,
        is_active: session.is_active,
      };
    }
  }

  /**
   * Close a relay session
   */
  async closeSession(userId: string, sessionId: string) {
    const session = await relaySessionRepository.findBySessionId(sessionId);

    if (!session) {
      throw new NotFoundError('Relay session not found', 'SESSION_NOT_FOUND');
    }

    if (session.owner_user_id !== userId) {
      throw new ForbiddenError('Session does not belong to user', 'SESSION_ACCESS_DENIED');
    }

    await relaySessionRepository.closeSession(sessionId);

    // Audit log
    await auditLog(supabaseAdmin, {
      userId,
      eventType: 'relay_session_close',
      success: true,
      additionalMetadata: {
        session_id: sessionId,
      },
    });

    return { message: 'Session closed successfully' };
  }

  /**
   * List active sessions for user
   */
  async listActiveSessions(userId: string) {
    const sessions = await relaySessionRepository.findActiveByUserId(userId);

    return sessions.map((session) => ({
      session_id: session.session_id,
      created_at: session.created_at,
      device_count: session.device_ids.length,
      is_active: session.is_active,
      expires_at: session.expires_at,
    }));
  }

  /**
   * Cleanup expired sessions (scheduled job)
   */
  async cleanupExpiredSessions() {
    const count = await relaySessionRepository.cleanupExpiredSessions();
    return { cleaned_count: count };
  }
}

export const relayService = new RelayService();
