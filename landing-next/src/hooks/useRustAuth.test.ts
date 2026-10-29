import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRustAuth } from './useRustAuth';

const RUST_AUTH_UNAVAILABLE = 'Rust auth endpoints are not mounted in the active runtime';
const fetchMock = vi.fn();

describe('useRustAuth with the active runtime', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('marks password validation unavailable and does not report a Rust success', async () => {
    const { result } = renderHook(() => useRustAuth());
    let validation:
      | {
          available: false;
          isValid: false;
          strength: 0;
          errors: string[];
          suggestions: string[];
        }
      | undefined;

    await act(async () => {
      validation = await result.current.validatePassword('fixture');
    });

    expect(validation).toEqual({
      available: false,
      isValid: false,
      strength: 0,
      errors: [],
      suggestions: [
        `${RUST_AUTH_UNAVAILABLE}; the displayed strength is only a local estimate.`,
      ],
    });
    expect(result.current.error).toBe(RUST_AUTH_UNAVAILABLE);
    expect(result.current.isLoading).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns an unknown email-validation result instead of a simulated result', async () => {
    const { result } = renderHook(() => useRustAuth());
    let validation: boolean | null | undefined;

    await act(async () => {
      validation = await result.current.validateEmail('fixture@example.test');
    });

    expect(validation).toBeNull();
    expect(result.current.error).toBe(RUST_AUTH_UNAVAILABLE);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects Rust registration as unavailable without issuing a request', async () => {
    const { result } = renderHook(() => useRustAuth());

    await act(async () => {
      await expect(
        result.current.registerWithRust({
          email: 'fixture@example.test',
          password: 'fixture',
          fullName: 'Fixture',
          userType: 'family',
          country: 'UY',
        })
      ).rejects.toThrow(RUST_AUTH_UNAVAILABLE);
    });

    expect(result.current.error).toBe(RUST_AUTH_UNAVAILABLE);
    expect(result.current.isLoading).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
