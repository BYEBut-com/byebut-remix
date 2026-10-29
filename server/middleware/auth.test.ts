/**
 * Auth Middleware Tests
 * Tests para middleware de autenticación JWT
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import {
  requireAccountAccess,
  requireAuth,
  optionalAuth,
  requireRole,
  requireAdmin,
} from './auth.js';

// Mock dependencies
vi.mock('../services/supabaseClient.js', () => ({
  verifySupabaseToken: vi.fn(),
  supabaseAdmin: {
    from: vi.fn(),
  },
}));

import { supabaseAdmin, verifySupabaseToken } from '../services/supabaseClient.js';

describe('Auth Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    mockReq = {
      headers: {},
    };
    mockRes = {
      status: vi.fn(() => mockRes as Response),
      json: vi.fn(() => mockRes as Response),
    };
    mockNext = vi.fn();

    vi.clearAllMocks();
  });

  describe('requireAuth middleware', () => {
    it('should allow request with valid token', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        aud: 'authenticated',
        role: 'user',
        app_metadata: {},
        user_metadata: {},
      };

      mockReq.headers = {
        authorization: 'Bearer valid-token',
      };

      (verifySupabaseToken as any).mockResolvedValue(mockUser);

      await requireAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.user).toEqual({
        id: mockUser.id,
        email: mockUser.email,
        aud: mockUser.aud,
        role: mockUser.role,
        app_metadata: mockUser.app_metadata,
        user_metadata: mockUser.user_metadata,
      });

    });

    it('should reject request without authorization header', async () => {
      await requireAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'UNAUTHORIZED',
          message: expect.stringContaining('Missing credentials'),
        })
      );
    });

    it('should reject request with invalid authorization header format', async () => {
      mockReq.headers = {
        authorization: 'InvalidFormat token',
      };

      await requireAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'UNAUTHORIZED',
        })
      );
    });

    it('should allow request when token is present in session cookie', async () => {
      mockReq.headers = {
        cookie: 'byebut_session=valid-token',
      };

      (verifySupabaseToken as any).mockResolvedValue({
        id: 'user-123',
        email: 'cookie@example.com',
        aud: 'authenticated',
        role: 'user',
        app_metadata: {},
        user_metadata: {},
      });

      await requireAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.user).toEqual(
        expect.objectContaining({
          id: 'user-123',
          email: 'cookie@example.com',
        })
      );
    });

    it('should reject request with invalid token', async () => {
      mockReq.headers = {
        authorization: 'Bearer invalid-token',
      };

      (verifySupabaseToken as any).mockResolvedValue(null);

      await requireAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'UNAUTHORIZED',
          message: expect.stringContaining('Invalid or expired token'),
        })
      );
    });

    it('should handle errors gracefully', async () => {
      mockReq.headers = {
        authorization: 'Bearer error-token',
      };

      (verifySupabaseToken as any).mockRejectedValue(new Error('Service error'));

      await requireAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'INTERNAL_ERROR',
        })
      );
    });

    it('should handle user with missing email', async () => {
      const mockUser = {
        id: 'user-123',
        aud: 'authenticated',
        role: 'user',
        app_metadata: {},
        user_metadata: {},
      };

      mockReq.headers = {
        authorization: 'Bearer valid-token',
      };

      (verifySupabaseToken as any).mockResolvedValue(mockUser);

      await requireAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.user?.email).toBe('');
    });
  });

  describe('requireAccountAccess middleware', () => {
    it('authorizes a query-string account only after confirming active membership', async () => {
      const accountId = '550e8400-e29b-41d4-a716-446655440001';
      const membershipQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({
          data: { member_role: 'owner', status: 'active' },
          error: null,
        }),
      };
      mockReq.user = {
        id: '550e8400-e29b-41d4-a716-446655440002',
        email: 'test@example.com',
      };
      mockReq.query = { account_id: accountId };
      mockReq.body = {};
      mockReq.params = {};
      vi.mocked(supabaseAdmin.from).mockReturnValue(membershipQuery as any);

      await requireAccountAccess()(mockReq as Request, mockRes as Response, mockNext);

      expect(supabaseAdmin.from).toHaveBeenCalledWith('account_members');
      expect(membershipQuery.eq).toHaveBeenCalledWith('account_id', accountId);
      expect(membershipQuery.eq).toHaveBeenCalledWith('user_id', mockReq.user.id);
      expect(membershipQuery.eq).toHaveBeenCalledWith('status', 'active');
      expect(mockReq.accountId).toBe(accountId);
      expect(mockNext).toHaveBeenCalledOnce();
    });

    it('rejects a query-string account without active membership', async () => {
      const membershipQuery = {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockResolvedValue({ data: null, error: new Error('not found') }),
      };
      mockReq.user = { id: 'user-123', email: 'test@example.com' };
      mockReq.query = { account_id: '550e8400-e29b-41d4-a716-446655440001' };
      mockReq.body = {};
      mockReq.params = {};
      vi.mocked(supabaseAdmin.from).mockReturnValue(membershipQuery as any);

      await requireAccountAccess()(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('optionalAuth middleware', () => {
    it('should attach user when valid token is present', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        aud: 'authenticated',
        role: 'user',
        app_metadata: {},
        user_metadata: {},
      };

      mockReq.headers = {
        authorization: 'Bearer valid-token',
      };

      (verifySupabaseToken as any).mockResolvedValue(mockUser);

      await optionalAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.user).toEqual({
        id: mockUser.id,
        email: mockUser.email,
        aud: mockUser.aud,
        role: mockUser.role,
        app_metadata: mockUser.app_metadata,
        user_metadata: mockUser.user_metadata,
      });
    });

    it('should continue without user when no authorization header', async () => {
      await optionalAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.user).toBeUndefined();
    });

    it('should continue without user when token is invalid', async () => {
      mockReq.headers = {
        authorization: 'Bearer invalid-token',
      };

      (verifySupabaseToken as any).mockResolvedValue(null);

      await optionalAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.user).toBeUndefined();
    });

    it('should continue without user when verification fails', async () => {
      mockReq.headers = {
        authorization: 'Bearer error-token',
      };

      (verifySupabaseToken as any).mockRejectedValue(new Error('Service error'));

      await optionalAuth(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.user).toBeUndefined();
    });
  });

  describe('requireRole middleware', () => {
    it('should allow user with required role', () => {
      mockReq.user = {
        id: 'user-123',
        email: 'admin@example.com',
        aud: 'authenticated',
        role: 'admin',
        app_metadata: {},
        user_metadata: {},
      };

      const middleware = requireRole('admin');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should allow user with one of multiple required roles', () => {
      mockReq.user = {
        id: 'user-123',
        email: 'moderator@example.com',
        aud: 'authenticated',
        role: 'moderator',
        app_metadata: {},
        user_metadata: {},
      };

      const middleware = requireRole('admin', 'moderator', 'editor');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject user without required role', () => {
      mockReq.user = {
        id: 'user-123',
        email: 'user@example.com',
        aud: 'authenticated',
        role: 'user',
        app_metadata: {},
        user_metadata: {},
      };

      const middleware = requireRole('admin');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'FORBIDDEN',
          message: expect.stringContaining('Requires one of roles'),
        })
      );
    });

    it('should reject request without user', () => {
      const middleware = requireRole('admin');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'UNAUTHORIZED',
        })
      );
    });

    it('should check role from app_metadata if role field is missing', () => {
      mockReq.user = {
        id: 'user-123',
        email: 'admin@example.com',
        aud: 'authenticated',
        role: '',
        app_metadata: { role: 'admin' },
        user_metadata: {},
      };

      const middleware = requireRole('admin');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should default to user role if both role and app_metadata.role are missing', () => {
      mockReq.user = {
        id: 'user-123',
        email: 'user@example.com',
        aud: 'authenticated',
        role: '',
        app_metadata: {},
        user_metadata: {},
      };

      const middleware = requireRole('admin');
      middleware(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(403);
    });
  });

  describe('requireAdmin middleware', () => {
    it('should allow admin user', () => {
      mockReq.user = {
        id: 'user-123',
        email: 'admin@example.com',
        aud: 'authenticated',
        role: 'admin',
        app_metadata: {},
        user_metadata: {},
      };

      requireAdmin(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });

    it('should reject non-admin user', () => {
      mockReq.user = {
        id: 'user-123',
        email: 'user@example.com',
        aud: 'authenticated',
        role: 'user',
        app_metadata: {},
        user_metadata: {},
      };

      requireAdmin(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'FORBIDDEN',
          message: 'Admin role required',
        })
      );
    });

    it('should reject request without user', () => {
      requireAdmin(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).not.toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: 'UNAUTHORIZED',
        })
      );
    });

    it('should check admin role from app_metadata', () => {
      mockReq.user = {
        id: 'user-123',
        email: 'admin@example.com',
        aud: 'authenticated',
        role: '',
        app_metadata: { role: 'admin' },
        user_metadata: {},
      };

      requireAdmin(mockReq as Request, mockRes as Response, mockNext);

      expect(mockNext).toHaveBeenCalled();
    });
  });
});
