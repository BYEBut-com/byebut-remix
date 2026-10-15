import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./logger.js', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('./supabaseClient.js', () => ({
  supabaseAdmin: {
    rpc: vi.fn(),
  },
}));

import { executeRPC, executeAtomic } from './transactionHelper.js';
import { supabaseAdmin } from './supabaseClient.js';

describe('TransactionHelper', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('executeRPC', () => {
    it('should execute RPC function successfully', async () => {
      const mockResult = { success: true, device_id: 'laptop-123' };
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: mockResult,
        error: null,
      });

      const result = await executeRPC('register_device_with_consent', {
        p_device_id: 'laptop-123',
        p_user_id: 'user-uuid',
      });

      expect(supabaseAdmin.rpc).toHaveBeenCalledWith('register_device_with_consent', {
        p_device_id: 'laptop-123',
        p_user_id: 'user-uuid',
      });
      expect(result).toEqual(mockResult);
    });

    it('should throw error when RPC function fails', async () => {
      const mockError = { message: 'Function not found', code: '42883' };
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: null,
        error: mockError,
      });

      await expect(executeRPC('nonexistent_function', {})).rejects.toThrow(
        'RPC nonexistent_function failed: Function not found'
      );
    });

    it('should throw error when RPC call throws unexpected error', async () => {
      (supabaseAdmin.rpc as any).mockRejectedValue(new Error('Network error'));

      await expect(executeRPC('register_device_with_consent', {})).rejects.toThrow('Network error');
    });

    it('should handle RPC with complex return type', async () => {
      interface ComplexResult {
        success: boolean;
        device_id: string;
        device_uuid: string;
        storage_mode: string;
        consent_required: boolean;
        consent_check_passed: boolean;
        message: string;
      }

      const mockResult: ComplexResult = {
        success: true,
        device_id: 'laptop-123',
        device_uuid: 'uuid-123',
        storage_mode: 'cloud',
        consent_required: true,
        consent_check_passed: true,
        message: 'Device registered',
      };

      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: mockResult,
        error: null,
      });

      const result = await executeRPC<ComplexResult>('register_device_with_consent', {});

      expect(result).toEqual(mockResult);
      expect(result.device_id).toBe('laptop-123');
    });

    it('should log error details when RPC fails', async () => {
      const mockError = {
        message: 'CONSENT_REQUIRED',
        code: 'P0001',
        details: 'User has not given consent',
      };
      (supabaseAdmin.rpc as any).mockResolvedValue({
        data: null,
        error: mockError,
      });

      const { logger } = await import('./logger.js');

      await expect(executeRPC('register_device_with_consent', {})).rejects.toThrow();

      expect(logger.error).toHaveBeenCalledWith(
        '[TransactionHelper] RPC function register_device_with_consent failed',
        {
          error: 'CONSENT_REQUIRED',
          code: 'P0001',
          details: 'User has not given consent',
        }
      );
    });
  });

  describe('executeAtomic', () => {
    it('should execute atomic operation successfully', async () => {
      const mockOperation = vi.fn().mockResolvedValue({ result: 'success' });
      const { logger } = await import('./logger.js');

      const result = await executeAtomic(mockOperation, 'test-operation');

      expect(mockOperation).toHaveBeenCalled();
      expect(logger.info).toHaveBeenCalledWith(
        '[TransactionHelper] Starting atomic operation: test-operation'
      );
      expect(logger.info).toHaveBeenCalledWith(
        '[TransactionHelper] Atomic operation completed: test-operation'
      );
      expect(result).toEqual({ result: 'success' });
    });

    it('should throw error when atomic operation fails', async () => {
      const mockError = new Error('Operation failed');
      const mockOperation = vi.fn().mockRejectedValue(mockError);
      const { logger } = await import('./logger.js');

      await expect(executeAtomic(mockOperation, 'failing-operation')).rejects.toThrow(
        'Operation failed'
      );

      expect(logger.error).toHaveBeenCalledWith(
        '[TransactionHelper] Atomic operation failed: failing-operation',
        {
          error: 'Operation failed',
        }
      );
    });

    it('should log operation name for debugging', async () => {
      const mockOperation = vi.fn().mockResolvedValue({ data: 123 });
      const { logger } = await import('./logger.js');

      await executeAtomic(mockOperation, 'register-device-atomic');

      expect(logger.info).toHaveBeenCalledWith(
        '[TransactionHelper] Starting atomic operation: register-device-atomic'
      );
    });

    it('should handle non-Error objects in error logging', async () => {
      const mockOperation = vi.fn().mockRejectedValue('String error');
      const { logger } = await import('./logger.js');

      await expect(executeAtomic(mockOperation, 'string-error-operation')).rejects.toThrow();

      expect(logger.error).toHaveBeenCalledWith(
        '[TransactionHelper] Atomic operation failed: string-error-operation',
        {
          error: 'String error',
        }
      );
    });
  });
});
