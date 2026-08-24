/**
 * Minor Data Deletion Service Tests
 * COPPA/GDPR Compliance Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockSupabaseClient } = vi.hoisted(() => {
  const queryBuilder = {
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockResolvedValue({ data: null, error: null }),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockResolvedValue({ data: null, error: null }),
    eq: vi.fn().mockReturnThis(),
    lt: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: null, error: null }),
  };

  const client = {
    from: vi.fn(() => queryBuilder),
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    _builder: queryBuilder,
  };

  return { mockSupabaseClient: client };
});

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => mockSupabaseClient),
}));

vi.mock('./auditLogger.js', () => ({
  auditLog: vi.fn().mockResolvedValue(undefined),
  extractIp: vi.fn(() => '127.0.0.1'),
}));

import {
  requestMinorDataDeletion,
  getMinorDeletionStatus,
  cancelMinorDeletion,
  setMinorRetentionPolicy,
  getMinorsWithRetentionPolicies,
  processPermanentMinorDeletions,
} from './minorDataDeletionService.js';

describe('Minor Data Deletion Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabaseClient._builder.select.mockReturnThis();
    mockSupabaseClient._builder.update.mockReturnThis();
    mockSupabaseClient._builder.eq.mockReturnThis();
    mockSupabaseClient._builder.lt.mockReturnThis();
    mockSupabaseClient._builder.insert.mockResolvedValue({ data: null, error: null });
    mockSupabaseClient._builder.delete.mockResolvedValue({ data: null, error: null });
  });

  describe('requestMinorDataDeletion', () => {
    it('should request deletion for a minor user', async () => {
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          id: 'user-123',
          email: 'minor@example.com',
          is_minor: true,
          soft_deleted: false,
          birth_date: '2012-05-15',
        },
        error: null,
      });

      mockSupabaseClient.rpc.mockResolvedValueOnce({
        data: { soft_deleted_at: new Date().toISOString() },
        error: null,
      });

      const result = await requestMinorDataDeletion({
        userId: 'user-123',
        requestedBy: 'parent',
        requesterEmail: 'parent@example.com',
        reason: 'parent_request',
        reasonDetails: 'Parent requested deletion',
      });

      expect(result.success).toBe(true);
      expect(result.deletionId).toBe('user-123');
      expect(result.complianceNotes).toContain('Grace period');
    });

    it('should reject deletion for non-minor users', async () => {
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          id: 'user-123',
          is_minor: false,
        },
        error: null,
      });

      const result = await requestMinorDataDeletion({
        userId: 'user-123',
        requestedBy: 'user',
        reason: 'user_request',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not a minor');
    });

    it('should reject deletion for already deleted users', async () => {
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          id: 'user-123',
          is_minor: true,
          soft_deleted: true,
        },
        error: null,
      });

      const result = await requestMinorDataDeletion({
        userId: 'user-123',
        requestedBy: 'user',
        reason: 'user_request',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('already marked for deletion');
    });

    it('should handle immediate deletion for legal authorities', async () => {
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          id: 'user-123',
          is_minor: true,
          soft_deleted: false,
        },
        error: null,
      });

      mockSupabaseClient.rpc.mockResolvedValueOnce({
        data: { soft_deleted_at: new Date().toISOString() },
        error: null,
      });

      const result = await requestMinorDataDeletion({
        userId: 'user-123',
        requestedBy: 'legal_authority',
        reason: 'legal_requirement',
        legalReference: 'CASE-12345',
        immediate: true,
      });

      expect(result.success).toBe(true);
      expect(result.gracePeriodEndsAt).toBeNull();
    });
  });

  describe('getMinorDeletionStatus', () => {
    it('should return deletion status for a minor', async () => {
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          is_minor: true,
          soft_deleted: true,
          soft_deleted_at: new Date().toISOString(),
          deletion_requested_by: 'parent',
          deletion_reason: 'parent_request',
          data_retention_policy: 'minor_extended',
          data_retention_until: '2030-05-15',
        },
        error: null,
      });

      const result = await getMinorDeletionStatus('user-123');
      expect(result.success).toBe(true);
      expect(result.status?.isMinor).toBe(true);
      expect(result.status?.softDeleted).toBe(true);
    });

    it('should determine if deletion can be cancelled', async () => {
      const recentDate = new Date();
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          is_minor: true,
          soft_deleted: true,
          soft_deleted_at: recentDate.toISOString(),
          deletion_requested_by: 'user-123',
          deletion_reason: 'user_request',
          data_retention_policy: null,
          data_retention_until: null,
        },
        error: null,
      });

      const result = await getMinorDeletionStatus('user-123');
      expect(result.success).toBe(true);
      expect(result.status?.canCancel).toBe(true);
    });
  });

  describe('cancelMinorDeletion', () => {
    it('should cancel deletion within grace period', async () => {
      const recentDate = new Date();
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          soft_deleted: true,
          soft_deleted_at: recentDate.toISOString(),
        },
        error: null,
      });

      mockSupabaseClient._builder.eq.mockReturnValueOnce(mockSupabaseClient._builder);
      // update result
      (mockSupabaseClient._builder.eq as any).mockResolvedValueOnce({ error: null });

      const result = await cancelMinorDeletion('user-123', 'user-123', 'Changed mind');

      expect(result.success).toBe(true);
    });

    it('should reject cancellation after grace period', async () => {
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10);

      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          soft_deleted: true,
          soft_deleted_at: oldDate.toISOString(),
        },
        error: null,
      });

      const result = await cancelMinorDeletion('user-123', 'user-123', 'Changed mind');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Grace period has expired');
    });
  });

  describe('setMinorRetentionPolicy', () => {
    it('should set extended retention policy for minor', async () => {
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          is_minor: true,
          birth_date: '2012-05-15',
        },
        error: null,
      });

      mockSupabaseClient._builder.eq.mockReturnValueOnce(mockSupabaseClient._builder);
      (mockSupabaseClient._builder.eq as any).mockResolvedValueOnce({ error: null });

      const result = await setMinorRetentionPolicy('user-123', {
        policy: 'minor_extended',
        reason: 'Parent choice for extended retention',
      });

      expect(result.success).toBe(true);
    });

    it('should reject policy for non-minor users', async () => {
      mockSupabaseClient._builder.single.mockResolvedValueOnce({
        data: {
          is_minor: false,
        },
        error: null,
      });

      const result = await setMinorRetentionPolicy('user-123', {
        policy: 'minor_extended',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not a minor');
    });
  });

  describe('processPermanentMinorDeletions', () => {
    it('should process deletions for minors past retention period', async () => {
      // In processPermanentMinorDeletions:
      // supabase.from('profiles').select('id').eq('is_minor', true).eq('soft_deleted', true).lt('data_retention_until', ...)
      mockSupabaseClient._builder.lt.mockResolvedValueOnce({
        data: [
          { id: 'minor-1' },
          { id: 'minor-2' },
        ],
        error: null,
      });

      mockSupabaseClient.rpc.mockResolvedValue({ error: null });

      const result = await processPermanentMinorDeletions();

      expect(result.success).toBe(true);
      expect(result.processedCount).toBe(2);
    });
  });
});
