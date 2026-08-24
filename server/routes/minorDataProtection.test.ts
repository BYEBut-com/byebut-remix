/**
 * Minor Data Protection Routes Tests
 * COPPA/GDPR Compliance Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import minorDataProtectionRoutes from './minorDataProtection.js';

// Mock services
vi.mock('../services/minorDataDeletionService.js', () => ({
  requestMinorDataDeletion: vi.fn(),
  getMinorDeletionStatus: vi.fn(),
  cancelMinorDeletion: vi.fn(),
  setMinorRetentionPolicy: vi.fn(),
  getMinorsWithRetentionPolicies: vi.fn(),
  processPermanentMinorDeletions: vi.fn(),
}));

vi.mock('../services/auditLogger.js', () => ({
  auditLog: vi.fn(),
  extractIp: vi.fn(() => '127.0.0.1'),
}));

vi.mock('../services/supabaseClient.js', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(),
        })),
      })),
    })),
  },
}));

// Mock auth middleware
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: any, res: any, next: any) => {
    req.user = { id: 'test-user-id', email: 'test@example.com', role: 'user' };
    next();
  },
  requireAdmin: (req: any, res: any, next: any) => {
    req.user = { id: 'admin-id', email: 'admin@example.com', role: 'admin' };
    next();
  },
}));

describe('Minor Data Protection Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/minor-protection', minorDataProtectionRoutes);
    vi.clearAllMocks();
  });

  describe('POST /api/minor-protection/deletion/request', () => {
    it('should create deletion request for authenticated user', async () => {
      const { requestMinorDataDeletion } = await import('../services/minorDataDeletionService.js');
      
      vi.mocked(requestMinorDataDeletion).mockResolvedValue({
        success: true,
        deletionId: 'user-123',
        softDeletedAt: new Date().toISOString(),
        gracePeriodEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      });

      const response = await request(app)
        .post('/api/minor-protection/deletion/request')
        .send({
          requestedBy: 'user',
          reason: 'user_request',
          reasonDetails: 'User requested deletion',
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.deletionId).toBe('user-123');
    });

    it('should validate required fields', async () => {
      const response = await request(app)
        .post('/api/minor-protection/deletion/request')
        .send({
          requestedBy: 'user',
          // Missing reason
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('should validate requester type', async () => {
      const response = await request(app)
        .post('/api/minor-protection/deletion/request')
        .send({
          requestedBy: 'invalid_type',
          reason: 'user_request',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('should require requesterEmail for parent requests', async () => {
      const response = await request(app)
        .post('/api/minor-protection/deletion/request')
        .send({
          requestedBy: 'parent',
          reason: 'parent_request',
          // Missing requesterEmail
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });

    it('should require legalReference for legal authority requests', async () => {
      const response = await request(app)
        .post('/api/minor-protection/deletion/request')
        .send({
          requestedBy: 'legal_authority',
          reason: 'legal_requirement',
          // Missing legalReference
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/minor-protection/deletion/request/:userId', () => {
    it('should handle parent deletion request for child', async () => {
      const { requestMinorDataDeletion } = await import('../services/minorDataDeletionService.js');
      
      vi.mocked(requestMinorDataDeletion).mockResolvedValue({
        success: true,
        deletionId: 'child-123',
        softDeletedAt: new Date().toISOString(),
        gracePeriodEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      });

      const response = await request(app)
        .post('/api/minor-protection/deletion/request/child-123')
        .send({
          requesterEmail: 'parent@example.com',
          requesterRelation: 'father',
          reason: 'parent_request',
          reasonDetails: 'Father requesting deletion',
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });
  });

  describe('GET /api/minor-protection/deletion/status', () => {
    it('should return deletion status for current user', async () => {
      const { getMinorDeletionStatus } = await import('../services/minorDataDeletionService.js');

      vi.mocked(getMinorDeletionStatus).mockResolvedValue({
        success: true,
        status: {
          isMinor: true,
          softDeleted: false,
          canCancel: false,
        },
      });

      const response = await request(app)
        .get('/api/minor-protection/deletion/status');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      if (response.body.status) {
        expect(response.body.status.isMinor).toBe(true);
      }
    });
  });

  describe('POST /api/minor-protection/deletion/cancel', () => {
    it('should cancel deletion within grace period', async () => {
      const { cancelMinorDeletion } = await import('../services/minorDataDeletionService.js');
      
      vi.mocked(cancelMinorDeletion).mockResolvedValue({
        success: true,
      });

      const response = await request(app)
        .post('/api/minor-protection/deletion/cancel')
        .send({
          reason: 'Changed mind',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('POST /api/minor-protection/retention/set', () => {
    it('should set retention policy for minor', async () => {
      const { setMinorRetentionPolicy } = await import('../services/minorDataDeletionService.js');
      
      vi.mocked(setMinorRetentionPolicy).mockResolvedValue({
        success: true,
      });

      const response = await request(app)
        .post('/api/minor-protection/retention/set')
        .send({
          policy: 'minor_extended',
          reason: 'Parent choice',
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should validate policy type', async () => {
      const response = await request(app)
        .post('/api/minor-protection/retention/set')
        .send({
          policy: 'invalid_policy',
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /api/minor-protection/admin/process-deletions', () => {
    it('should process permanent deletions (admin only)', async () => {
      const { processPermanentMinorDeletions } = await import('../services/minorDataDeletionService.js');
      
      vi.mocked(processPermanentMinorDeletions).mockResolvedValue({
        success: true,
        processedCount: 5,
      });

      // Create admin-specific app with admin middleware
      const adminApp = express();
      adminApp.use(express.json());
      
      // Mock admin middleware for this test
      adminApp.use((req: any, res: any, next: any) => {
        req.user = { id: 'admin-id', email: 'admin@example.com', role: 'admin' };
        next();
      });
      
      adminApp.use('/api/minor-protection', minorDataProtectionRoutes);

      const response = await request(adminApp)
        .post('/api/minor-protection/admin/process-deletions');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.processedCount).toBe(5);
    });
  });

  describe('GET /api/minor-protection/admin/compliance-status', () => {
    it('should return compliance status (admin only)', async () => {
      const { getMinorsWithRetentionPolicies } = await import('../services/minorDataDeletionService.js');

      vi.mocked(getMinorsWithRetentionPolicies).mockResolvedValue({
        success: true,
        minors: [
          {
            userId: 'minor-1',
            email: 'minor@example.com',
            displayName: 'Minor User',
            birthDate: '2010-01-01',
            policy: 'minor_extended',
            retentionUntil: '2025-01-01',
            actionRequired: 'none',
          },
        ],
      });

      // Mock supabaseAdmin for this test
      const { supabaseAdmin } = await import('../services/supabaseClient.js');
      const queryBuilder: any = {
        eq: vi.fn(() => queryBuilder),
        single: vi.fn().mockResolvedValue({
          data: { id: 'admin-id', email: 'admin@example.com', role: 'admin' },
          error: null,
        }),
        then: (onFulfilled?: any) => Promise.resolve({ data: 0, count: 0, error: null }).then(onFulfilled),
      };
      vi.mocked(supabaseAdmin.from as any).mockReturnValue({
        select: vi.fn(() => queryBuilder),
      });

      // Create admin-specific app
      const adminApp = express();
      adminApp.use(express.json());

      adminApp.use((req: any, res: any, next: any) => {
        req.user = { id: 'admin-id', email: 'admin@example.com', role: 'admin' };
        next();
      });

      adminApp.use('/api/minor-protection', minorDataProtectionRoutes);

      const response = await request(adminApp)
        .get('/api/minor-protection/admin/compliance-status');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.compliance).toBeDefined();
    });
  });
});
