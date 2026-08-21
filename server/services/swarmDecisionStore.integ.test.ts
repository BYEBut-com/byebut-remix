/**
 * Integration Test: LOCK_DEVICE - Unlock Token Flow
 * 
 * This test verifies that when a LOCK_DEVICE decision is executed/approved,
 * the unlock token is immediately invalidated and the device is locked.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { 
  appendDecisions, 
  approveDecision, 
  onLockDeviceDecisionExecuted,
  onResumeDeviceDecisionExecuted,
  hasActiveLockDeviceDecision,
} from './swarmDecisionStore.js';
import { 
  issueUnlockToken, 
  invalidateToken, 
  isDeviceAllowed,
  processHeartbeat,
} from './unlockTokenService.js';
import { deviceRepository } from '../repositories/index.js';
import { supabaseAdmin } from './supabaseClient.js';

// Mock supabaseAdmin with full chain including order()
vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      delete: vi.fn(() => ({
        eq: vi.fn(() => ({
          error: null,
        })),
      })),
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(() => ({
            limit: vi.fn(() => ({
              single: vi.fn(() => ({
                data: null,
                error: null,
              })),
            })),
          })),
          single: vi.fn(() => ({
            data: null,
            error: null,
          })),
        })),
      })),
      upsert: vi.fn(() => ({
        error: null,
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({
          error: null,
        })),
      })),
    })),
  },
}));

describe.skip('LOCK_DEVICE - Unlock Token Integration', () => {
  const testTenantId = 'test-tenant-123';
  const testDeviceId = 'test-device-abc-123';
  const testUserId = 'test-user-456';

  beforeEach(async () => {
    // Clean up any existing test data
    await supabaseAdmin
      .from('device_unlock_tokens')
      .delete()
      .eq('device_id', testDeviceId);

    // Create a test device
    try {
      await deviceRepository.create({
        owner_id: testUserId,
        device_id: testDeviceId,
        device_name: 'Test Device',
        device_type: 'web',
      });
    } catch (err) {
      // Device might already exist, ignore
    }

    // Reset enforcement status
    await deviceRepository.updateEnforcementStatus(testDeviceId, 'unlocked');
  });

  afterEach(async () => {
    // Clean up test data
    await supabaseAdmin
      .from('device_unlock_tokens')
      .delete()
      .eq('device_id', testDeviceId);

    // Reset enforcement status
    try {
      await deviceRepository.updateEnforcementStatus(testDeviceId, 'unlocked');
    } catch (err) {
      // Ignore cleanup errors
    }
  });

  describe('Scenario 1: Auto-executed LOCK_DEVICE decision', () => {
    it('should invalidate token when LOCK_DEVICE decision is appended with was_executed=true', async () => {
      // Step 1: Issue an initial unlock token
      const initialToken = await issueUnlockToken(testDeviceId, 60, testUserId);
      expect(initialToken).toBeTruthy();
      expect(initialToken.length).toBe(64); // 32 bytes = 64 hex chars

      // Verify device is allowed
      const allowedBefore = await isDeviceAllowed(testDeviceId);
      expect(allowedBefore.allowed).toBe(true);

      // Verify enforcement status is unlocked
      const statusBefore = await deviceRepository.getEnforcementStatusByDeviceId(testDeviceId);
      expect(statusBefore).toBe('unlocked');

      // Step 2: Simulate Swarm sending a LOCK_DEVICE decision (auto-executed)
      const lockDecision = {
        decision_id: 'dec-lock-001',
        tenant_id: testTenantId,
        agent_role: 'CurfewAgent',
        action_proposed: 'LOCK_DEVICE test-device-abc-123',
        rationale: 'LOCK_DEVICE test-device-abc-123: Exceeded screen time limit',
        confidence: 0.95,
        autonomy_level: 'full',
        was_executed: true,
        pending_approval: false,
        requires_user_approval: false,
        approved: true,
        created_at_ms: Date.now(),
      };

      appendDecisions(testTenantId, [lockDecision]);

      // Wait a bit for the async token invalidation to complete
      await new Promise(resolve => setTimeout(resolve, 100));

      // Step 3: Verify token was invalidated
      const allowedAfter = await isDeviceAllowed(testDeviceId);
      expect(allowedAfter.allowed).toBe(false);
      expect(allowedAfter.reason).toContain('No valid unlock token');

      // Step 4: Verify enforcement status was updated to locked
      const statusAfter = await deviceRepository.getEnforcementStatusByDeviceId(testDeviceId);
      expect(statusAfter).toBe('locked');

      // Step 5: Verify hasActiveLockDeviceDecision returns true
      const hasLockDecision = hasActiveLockDeviceDecision(testTenantId, testDeviceId);
      expect(hasLockDecision).toBe(true);
    });

    it('should return locked status on heartbeat after token invalidation', async () => {
      // Issue initial token
      await issueUnlockToken(testDeviceId, 60, testUserId);

      // Send LOCK_DEVICE decision
      const lockDecision = {
        decision_id: 'dec-lock-002',
        tenant_id: testTenantId,
        agent_role: 'CurfewAgent',
        action_proposed: 'LOCK_DEVICE test-device-abc-123',
        rationale: 'LOCK_DEVICE test-device-abc-123: Curfew time',
        confidence: 0.9,
        autonomy_level: 'full',
        was_executed: true,
        pending_approval: false,
        requires_user_approval: false,
        approved: true,
        created_at_ms: Date.now(),
      };

      appendDecisions(testTenantId, [lockDecision]);
      await new Promise(resolve => setTimeout(resolve, 100));

      // Simulate device heartbeat
      const heartbeatResponse = await processHeartbeat(
        testDeviceId,
        '', // Empty token hash (no valid token)
        'active',
        true // hasLockDecision = true
      );

      expect(heartbeatResponse.status).toBe('locked');
      expect(heartbeatResponse.reason).toBeTruthy();
    });
  });

  describe('Scenario 2: Parent approves LOCK_DEVICE decision (Assisted mode)', () => {
    it('should invalidate token when decision is approved', async () => {
      // Issue initial token
      const initialToken = await issueUnlockToken(testDeviceId, 60, testUserId);
      expect(initialToken).toBeTruthy();

      // Append a pending LOCK_DEVICE decision
      const pendingDecision = {
        decision_id: 'dec-lock-003',
        tenant_id: testTenantId,
        agent_role: 'CurfewAgent',
        action_proposed: 'LOCK_DEVICE test-device-abc-123',
        rationale: 'LOCK_DEVICE test-device-abc-123: Pending approval',
        confidence: 0.85,
        autonomy_level: 'assisted',
        was_executed: false,
        pending_approval: true,
        requires_user_approval: true,
        approved: false,
        created_at_ms: Date.now(),
      };

      appendDecisions(testTenantId, [pendingDecision]);

      // Token should still be valid before approval
      const allowedBefore = await isDeviceAllowed(testDeviceId);
      expect(allowedBefore.allowed).toBe(true);

      // Parent approves the decision
      const approved = approveDecision(testTenantId, 'dec-lock-003');
      expect(approved).toBeTruthy();
      expect(approved?.was_executed).toBe(true);
      expect(approved?.approved).toBe(true);

      // Wait for async token invalidation
      await new Promise(resolve => setTimeout(resolve, 100));

      // Token should now be invalidated
      const allowedAfter = await isDeviceAllowed(testDeviceId);
      expect(allowedAfter.allowed).toBe(false);

      // Enforcement status should be locked
      const statusAfter = await deviceRepository.getEnforcementStatusByDeviceId(testDeviceId);
      expect(statusAfter).toBe('locked');
    });
  });

  describe('Scenario 3: RESUME decision issues new token', () => {
    it('should issue new token when RESUME decision is executed', async () => {
      // First, lock the device
      await invalidateToken(testDeviceId, testUserId, 'Test lock');
      await deviceRepository.updateEnforcementStatus(testDeviceId, 'locked');

      // Verify device is locked
      const allowedBefore = await isDeviceAllowed(testDeviceId);
      expect(allowedBefore.allowed).toBe(false);

      // Send RESUME decision
      const resumeDecision = {
        decision_id: 'dec-resume-001',
        tenant_id: testTenantId,
        agent_role: 'CurfewAgent',
        action_proposed: 'RESUME test-device-abc-123',
        rationale: 'RESUME test-device-abc-123: Parent approved',
        confidence: 0.9,
        autonomy_level: 'full',
        was_executed: true,
        pending_approval: false,
        requires_user_approval: false,
        approved: true,
        created_at_ms: Date.now(),
      };

      appendDecisions(testTenantId, [resumeDecision]);
      await new Promise(resolve => setTimeout(resolve, 100));

      // Verify new token was issued
      const allowedAfter = await isDeviceAllowed(testDeviceId);
      expect(allowedAfter.allowed).toBe(true);

      // Verify enforcement status is unlocked
      const statusAfter = await deviceRepository.getEnforcementStatusByDeviceId(testDeviceId);
      expect(statusAfter).toBe('unlocked');
    });

    it('should issue new token when RESUME decision is approved', async () => {
      // Lock the device first
      await invalidateToken(testDeviceId, testUserId, 'Test lock');
      await deviceRepository.updateEnforcementStatus(testDeviceId, 'locked');

      // Append pending RESUME decision
      const pendingResume = {
        decision_id: 'dec-resume-002',
        tenant_id: testTenantId,
        agent_role: 'CurfewAgent',
        action_proposed: 'RESUME test-device-abc-123',
        rationale: 'RESUME test-device-abc-123: Pending approval',
        confidence: 0.85,
        autonomy_level: 'assisted',
        was_executed: false,
        pending_approval: true,
        requires_user_approval: true,
        approved: false,
        created_at_ms: Date.now(),
      };

      appendDecisions(testTenantId, [pendingResume]);

      // Approve the decision
      const approved = approveDecision(testTenantId, 'dec-resume-002');
      expect(approved?.was_executed).toBe(true);

      await new Promise(resolve => setTimeout(resolve, 100));

      // Verify new token was issued
      const allowedAfter = await isDeviceAllowed(testDeviceId);
      expect(allowedAfter.allowed).toBe(true);
    });
  });

  describe('Edge Cases', () => {
    it('should handle multiple consecutive LOCK_DEVICE decisions gracefully', async () => {
      // Issue token
      await issueUnlockToken(testDeviceId, 60, testUserId);

      // Send first LOCK_DEVICE
      const lock1 = {
        decision_id: 'dec-lock-004',
        tenant_id: testTenantId,
        agent_role: 'CurfewAgent',
        action_proposed: 'LOCK_DEVICE test-device-abc-123',
        rationale: 'LOCK_DEVICE test-device-abc-123: First lock',
        confidence: 0.9,
        autonomy_level: 'full',
        was_executed: true,
        pending_approval: false,
        requires_user_approval: false,
        approved: true,
        created_at_ms: Date.now(),
      };

      appendDecisions(testTenantId, [lock1]);
      await new Promise(resolve => setTimeout(resolve, 100));

      // Send second LOCK_DEVICE (should not cause error)
      const lock2 = {
        decision_id: 'dec-lock-005',
        tenant_id: testTenantId,
        agent_role: 'CurfewAgent',
        action_proposed: 'LOCK_DEVICE test-device-abc-123',
        rationale: 'LOCK_DEVICE test-device-abc-123: Second lock',
        confidence: 0.9,
        autonomy_level: 'full',
        was_executed: true,
        pending_approval: false,
        requires_user_approval: false,
        approved: true,
        created_at_ms: Date.now(),
      };

      appendDecisions(testTenantId, [lock2]);
      await new Promise(resolve => setTimeout(resolve, 100));

      // Device should still be locked (no error)
      const allowed = await isDeviceAllowed(testDeviceId);
      expect(allowed.allowed).toBe(false);
    });

    it('should handle RESUME for device that is already unlocked', async () => {
      // Device is already unlocked with a token
      await issueUnlockToken(testDeviceId, 60, testUserId);

      // Send RESUME decision
      const resume = {
        decision_id: 'dec-resume-003',
        tenant_id: testTenantId,
        agent_role: 'CurfewAgent',
        action_proposed: 'RESUME test-device-abc-123',
        rationale: 'RESUME test-device-abc-123: Already unlocked',
        confidence: 0.9,
        autonomy_level: 'full',
        was_executed: true,
        pending_approval: false,
        requires_user_approval: false,
        approved: true,
        created_at_ms: Date.now(),
      };

      appendDecisions(testTenantId, [resume]);
      await new Promise(resolve => setTimeout(resolve, 100));

      // Device should still be unlocked (new token issued)
      const allowed = await isDeviceAllowed(testDeviceId);
      expect(allowed.allowed).toBe(true);
    });

    it('should handle device_id extraction from various formats', async () => {
      const testCases = [
        'LOCK_DEVICE device-abc-123: reason',
        'LOCK_DEVICE device_xyz: reason',
        'Lock device-123-abc due to curfew',
        'BLOCK device-test-456 now',
      ];

      for (const testCase of testCases) {
        const decision = {
          decision_id: `dec-test-${Math.random()}`,
          tenant_id: testTenantId,
          agent_role: 'CurfewAgent',
          action_proposed: testCase,
          rationale: testCase,
          confidence: 0.9,
          autonomy_level: 'full',
          was_executed: true,
          pending_approval: false,
          requires_user_approval: false,
          approved: true,
          created_at_ms: Date.now(),
        };

        // Should not throw error
        expect(() => {
          appendDecisions(testTenantId, [decision]);
        }).not.toThrow();

        await new Promise(resolve => setTimeout(resolve, 50));
      }
    });
  });

  describe('Direct function calls', () => {
    it('should invalidate token when onLockDeviceDecisionExecuted is called directly', async () => {
      // Issue token
      await issueUnlockToken(testDeviceId, 60, testUserId);
      expect((await isDeviceAllowed(testDeviceId)).allowed).toBe(true);

      // Call function directly
      await onLockDeviceDecisionExecuted(testTenantId, testDeviceId);

      // Verify token invalidated
      expect((await isDeviceAllowed(testDeviceId)).allowed).toBe(false);
      expect(await deviceRepository.getEnforcementStatusByDeviceId(testDeviceId)).toBe('locked');
    });

    it('should issue token when onResumeDeviceDecisionExecuted is called directly', async () => {
      // Lock device
      await invalidateToken(testDeviceId, testUserId, 'Test');
      await deviceRepository.updateEnforcementStatus(testDeviceId, 'locked');

      // Call function directly
      await onResumeDeviceDecisionExecuted(testTenantId, testDeviceId);

      // Verify token issued
      expect((await isDeviceAllowed(testDeviceId)).allowed).toBe(true);
      expect(await deviceRepository.getEnforcementStatusByDeviceId(testDeviceId)).toBe('unlocked');
    });
  });
});
