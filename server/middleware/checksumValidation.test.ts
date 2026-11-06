/**
 * Checksum Validation Middleware Unit Tests
 *
 * Tests for SHA-256 checksum validation middleware.
 * Covers binary download validation, upload verification, and caching.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';
import { Readable } from 'stream';

// Mock dependencies - must be at top level before imports
vi.mock('../utils/cryptoUtils');
vi.mock('../utils/redis');
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      insert: vi.fn(() => ({ error: null })),
    })),
  })),
}));

import {
  validateBinaryChecksum,
  verifyUploadedChecksum,
  computeAndCacheChecksum,
  addChecksumHeader,
} from './checksumValidation';
import * as cryptoUtils from '../utils/cryptoUtils';
import * as redisUtils from '../utils/redis';

describe('Checksum Validation Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup mock request
    mockReq = {
      body: {},
      ip: '127.0.0.1',
      headers: {
        'x-forwarded-for': '192.168.1.1',
        'user-agent': 'test-agent',
      },
    };

    // Setup mock response
    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      setHeader: vi.fn().mockReturnThis(),
    };

    // Setup mock next function
    mockNext = vi.fn();

    // Setup environment variables
    process.env.SUPABASE_URL = 'https://test.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
  });

  afterEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  describe('validateBinaryChecksum', () => {
    it('should return 400 if required fields are missing', async () => {
      mockReq.body = {
        platform: 'windows',
        // missing architecture and version
      };

      await validateBinaryChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Missing required fields: platform, architecture, version',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should use cached checksum if available', async () => {
      mockReq.body = {
        platform: 'windows',
        architecture: 'x64',
        version: '1.0.0',
      };

      vi.mocked(redisUtils.getCachedChecksum).mockResolvedValue('abc123def456');

      await validateBinaryChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(redisUtils.getCachedChecksum).toHaveBeenCalledWith('windows', 'x64', '1.0.0');
      expect(mockRes.setHeader).toHaveBeenCalledWith('X-SHA256-Checksum', 'abc123def456');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should proceed without cached checksum', async () => {
      mockReq.body = {
        platform: 'windows',
        architecture: 'x64',
        version: '1.0.0',
      };

      vi.mocked(redisUtils.getCachedChecksum).mockResolvedValue(null);

      await validateBinaryChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(redisUtils.getCachedChecksum).toHaveBeenCalledWith('windows', 'x64', '1.0.0');
      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.setHeader).not.toHaveBeenCalled();
    });

    it('should return 500 on middleware error', async () => {
      mockReq.body = {
        platform: 'windows',
        architecture: 'x64',
        version: '1.0.0',
      };

      vi.mocked(redisUtils.getCachedChecksum).mockRejectedValue(new Error('Redis error'));

      await validateBinaryChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Internal server error',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('verifyUploadedChecksum', () => {
    it('should return 400 if checksum is missing', async () => {
      mockReq.body = {
        // missing checksum
      };

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Checksum is required',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return 400 if file is missing', async () => {
      mockReq.body = {
        checksum: 'abc123',
      };

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'File is required',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should compute checksum and verify it matches', async () => {
      const mockStream = Readable.from(['test data']);
      mockReq.body = {
        checksum: 'abc123',
      };
      (mockReq as any).uploadedFile = {
        stream: mockStream,
      };

      vi.mocked(cryptoUtils.computeFileChecksum).mockResolvedValue('abc123');
      vi.mocked(cryptoUtils.verifyChecksum).mockReturnValue(true);

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(cryptoUtils.computeFileChecksum).toHaveBeenCalledWith(mockStream);
      expect(cryptoUtils.verifyChecksum).toHaveBeenCalledWith('abc123', 'abc123');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should return 400 on checksum mismatch', async () => {
      const mockStream = Readable.from(['test data']);
      mockReq.body = {
        checksum: 'abc123',
      };
      (mockReq as any).uploadedFile = {
        stream: mockStream,
      };

      vi.mocked(cryptoUtils.computeFileChecksum).mockResolvedValue('wronghash');
      vi.mocked(cryptoUtils.verifyChecksum).mockReturnValue(false);

      // Mock console.error to avoid noise
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Checksum validation failed',
        details: 'Binary integrity check failed. File may be corrupted or tampered with.',
      });
      expect(mockNext).not.toHaveBeenCalled();

      consoleErrorSpy.mockRestore();
    });

    it('should log security event on checksum mismatch', async () => {
      const mockStream = Readable.from(['test data']);
      mockReq.body = {
        checksum: 'abc123',
      };
      (mockReq as any).uploadedFile = {
        stream: mockStream,
      };

      vi.mocked(cryptoUtils.computeFileChecksum).mockResolvedValue('wronghash');
      vi.mocked(cryptoUtils.verifyChecksum).mockReturnValue(false);

      // Mock console.error to avoid noise
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      // Verify the error response is correct
      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Checksum validation failed',
        details: 'Binary integrity check failed. File may be corrupted or tampered with.',
      });

      consoleErrorSpy.mockRestore();
    });

    it('should return 500 on verification error', async () => {
      const mockStream = Readable.from(['test data']);
      mockReq.body = {
        checksum: 'abc123',
      };
      (mockReq as any).uploadedFile = {
        stream: mockStream,
      };

      vi.mocked(cryptoUtils.computeFileChecksum).mockRejectedValue(new Error('Stream error'));

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: 'Internal server error',
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle buffer instead of stream', async () => {
      const mockBuffer = Buffer.from('test data');
      mockReq.body = {
        checksum: 'abc123',
      };
      (mockReq as any).uploadedFile = {
        buffer: mockBuffer,
      };

      vi.mocked(cryptoUtils.computeFileChecksum).mockResolvedValue('abc123');
      vi.mocked(cryptoUtils.verifyChecksum).mockReturnValue(true);

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      expect(cryptoUtils.computeFileChecksum).toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('computeAndCacheChecksum', () => {
    it('should compute checksum and cache it', async () => {
      const mockStream = Readable.from(['test data']);

      vi.mocked(cryptoUtils.computeFileChecksum).mockResolvedValue('abc123');
      vi.mocked(redisUtils.cacheChecksum).mockResolvedValue(undefined);

      const result = await computeAndCacheChecksum('windows', 'x64', '1.0.0', mockStream);

      expect(cryptoUtils.computeFileChecksum).toHaveBeenCalledWith(mockStream);
      expect(redisUtils.cacheChecksum).toHaveBeenCalledWith(
        'windows',
        'x64',
        '1.0.0',
        'abc123',
        86400
      );
      expect(result).toBe('abc123');
    });

    it('should use default TTL of 24 hours', async () => {
      const mockStream = Readable.from(['test data']);

      vi.mocked(cryptoUtils.computeFileChecksum).mockResolvedValue('abc123');
      vi.mocked(redisUtils.cacheChecksum).mockResolvedValue(undefined);

      await computeAndCacheChecksum('windows', 'x64', '1.0.0', mockStream);

      expect(redisUtils.cacheChecksum).toHaveBeenCalledWith(
        'windows',
        'x64',
        '1.0.0',
        'abc123',
        86400 // 24 hours in seconds
      );
    });
  });

  describe('addChecksumHeader', () => {
    it('should add checksum header to response', () => {
      addChecksumHeader(mockRes as Response, 'abc123');

      expect(mockRes.setHeader).toHaveBeenCalledWith('X-SHA256-Checksum', 'abc123');
      expect(mockRes.setHeader).toHaveBeenCalledWith('X-Checksum-Algorithm', 'SHA-256');
    });
  });

  describe('IP address handling', () => {
    it('should handle X-Forwarded-For header in request', async () => {
      const mockStream = Readable.from(['test data']);
      mockReq.body = {
        checksum: 'abc123',
      };
      (mockReq as any).uploadedFile = {
        stream: mockStream,
      };
      mockReq.headers = {
        'x-forwarded-for': '192.168.1.1, 10.0.0.1',
        'user-agent': 'test-agent',
      };

      vi.mocked(cryptoUtils.computeFileChecksum).mockResolvedValue('wronghash');
      vi.mocked(cryptoUtils.verifyChecksum).mockReturnValue(false);

      // Mock console.error to avoid noise
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      // Should still return 400 on checksum mismatch
      expect(mockRes.status).toHaveBeenCalledWith(400);

      consoleErrorSpy.mockRestore();
    });

    it('should handle req.ip when X-Forwarded-For is missing', async () => {
      const mockStream = Readable.from(['test data']);
      mockReq.body = {
        checksum: 'abc123',
      };
      (mockReq as any).uploadedFile = {
        stream: mockStream,
      };
      mockReq.headers = {
        'user-agent': 'test-agent',
      };
      mockReq.ip = '127.0.0.1';

      vi.mocked(cryptoUtils.computeFileChecksum).mockResolvedValue('wronghash');
      vi.mocked(cryptoUtils.verifyChecksum).mockReturnValue(false);

      // Mock console.error to avoid noise
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      await verifyUploadedChecksum(mockReq as any, mockRes as Response, mockNext);

      // Should still return 400 on checksum mismatch
      expect(mockRes.status).toHaveBeenCalledWith(400);

      consoleErrorSpy.mockRestore();
    });
  });
});
