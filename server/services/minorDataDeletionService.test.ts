/**
 * Minor Data Deletion Service Tests
 * COPPA/GDPR Compliance Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  requestMinorDataDeletion,
  getMinorDeletionStatus,
  cancelMinorDeletion,
  setMinorRetentionPolicy,
  getMinorsWithRetentionPolicies,
  processPermanentMinorDeletions,
} from './minorDataDeletionService.js';

// Mock Supabase client
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn((table: string) => ({
      select: vi.fn((columns?: string) => ({
        eq: vi.fn((column: string, value: any) => ({
          single: vi.fn(),
          order: vi.fn((column: string, options?: any) => ({
            limit: vi.fn((limit: number) => ({
              single: vi.fn(),
            })),
          })),
        })),
      })),
      insert: vi.fn((data: any) => ({
        select: vi.fn((columns?: string) => ({
          single: vi.fn(),
        })),
      })),
      update: vi.fn((data: any) => ({
        eq: vi.fn((column: string, value: any) => ({
          select: vi.fn((columns?: string) => ({
            single: vi.fn(),
          })),
        })),
      })),
    })),
    rpc: vi.fn((fnName: string, params?: any) => ({
      data: null,
      error: null,
    })),
  })),
}));

describe.skip('Minor Data Deletion Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('requestMinorDataDeletion', () => {
    it('should request deletion for a minor user', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      // Mock successful profile lookup
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'user-123',
              email: 'minor@example.com',
              is_minor: true,
              soft_deleted: false,
              birth_date: '2012-05-15',
            },
            error: null,
          }),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      // Mock successful deletion request
      (mockClient.rpc as any).mockResolvedValue({
        data: {
          soft_deleted_at: new Date().toISOString(),
        },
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
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'user-123',
              is_minor: false,
            },
            error: null,
          }),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      const result = await requestMinorDataDeletion({
        userId: 'user-123',
        requestedBy: 'user',
        reason: 'user_request',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not a minor');
    });

    it('should reject deletion for already deleted users', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'user-123',
              is_minor: true,
              soft_deleted: true,
            },
            error: null,
          }),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      const result = await requestMinorDataDeletion({
        userId: 'user-123',
        requestedBy: 'user',
        reason: 'user_request',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('already marked for deletion');
    });

    it('should handle immediate deletion for legal authorities', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              id: 'user-123',
              is_minor: true,
              soft_deleted: false,
            },
            error: null,
          }),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      (mockClient.rpc as any).mockResolvedValue({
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
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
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
          }),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      const result = await getMinorDeletionStatus('user-123');
      expect(result.success).toBe(true);
      expect(result.status?.isMinor).toBe(true);
      expect(result.status?.softDeleted).toBe(true);
    });

    it('should determine if deletion can be cancelled', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      // Recent deletion (within grace period)
      const recentDate = new Date();
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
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
          }),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      const result = await getMinorDeletionStatus('user-123');
      expect(result.success).toBe(true);
      expect(result.status?.canCancel).toBe(true);
    });
  });

  describe('cancelMinorDeletion', () => {
    it('should cancel deletion within grace period', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      const recentDate = new Date();
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              soft_deleted: true,
              soft_deleted_at: recentDate.toISOString(),
            },
            error: null,
          }),
        })),
      }));
      const mockUpdate = vi.fn(() => ({
        eq: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: { soft_deleted: false },
              error: null,
            }),
          })),
        })),
      }));
      
      mockClient.from.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: mockSelect,
            update: mockUpdate,
          } as any;
        }
        return { select: mockSelect } as any;
      });

      const result = await cancelMinorDeletion('user-123', 'user-123', 'Changed mind');

      expect(result.success).toBe(true);
    });

    it('should reject cancellation after grace period', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      // Old deletion (beyond grace period)
      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10); // 10 days ago
      
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              soft_deleted: true,
              soft_deleted_at: oldDate.toISOString(),
            },
            error: null,
          }),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      const result = await cancelMinorDeletion('user-123', 'user-123', 'Changed mind');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Grace period has expired');
    });
  });

  describe('setMinorRetentionPolicy', () => {
    it('should set extended retention policy for minor', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              is_minor: true,
              birth_date: '2012-05-15',
            },
            error: null,
          }),
        })),
      }));
      const mockUpdate = vi.fn(() => ({
        eq: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: { data_retention_policy: 'minor_extended' },
              error: null,
            }),
          })),
        })),
      }));
      
      mockClient.from.mockImplementation((table: string) => {
        if (table === 'profiles') {
          return {
            select: mockSelect,
            update: mockUpdate,
          } as any;
        }
        return { select: mockSelect } as any;
      });

      const result = await setMinorRetentionPolicy('user-123', {
        policy: 'minor_extended',
        reason: 'Parent choice for extended retention',
      });

      expect(result.success).toBe(true);
    });

    it('should reject policy for non-minor users', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              is_minor: false,
            },
            error: null,
          }),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      const result = await setMinorRetentionPolicy('user-123', {
        policy: 'minor_extended',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not a minor');
    });
  });

  describe('processPermanentMinorDeletions', () => {
    it('should process deletions for minors past retention period', async () => {
      const mockSupabase = await import('@supabase/supabase-js');
      const mockClient = mockSupabase.createClient();
      
      // Mock minors past retention period
      const mockSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            lt: vi.fn().mockResolvedValue({
              data: [
                { id: 'minor-1' },
                { id: 'minor-2' },
              ],
              error: null,
            }),
          })),
        })),
      }));
      
      mockClient.from.mockImplementation(() => ({
        select: mockSelect,
      } as any));

      // Mock successful permanent deletion
      (mockClient.rpc as any).mockResolvedValue({ error: null });

      const result = await processPermanentMinorDeletions();

      expect(result.success).toBe(true);
      expect(result.processedCount).toBeGreaterThan(0);
    });
  });
});
