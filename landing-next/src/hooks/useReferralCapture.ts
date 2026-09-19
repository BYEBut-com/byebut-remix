'use client';

import { useEffect, useState } from 'react';

const REFERRAL_STORAGE_KEY = 'byebut_ref_code';
const REFERRAL_EXPIRY_DAYS = 30;

function isExpired(timestamp: number): boolean {
  const expiryMs = REFERRAL_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
  return Date.now() - timestamp > expiryMs;
}

/**
 * useReferralCapture
 *
 * Detects ?ref=CODIGO in URL params, persists it in localStorage with TTL,
 * and returns the active referral code for use in registration.
 *
 * Safe for SSR (checks typeof window).
 */
export function useReferralCapture(): { referralCode: string | null; clearReferral: () => void } {
  const [referralCode, setReferralCode] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // 1. Try to read from URL params first (highest priority)
    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('ref');

    if (urlCode && urlCode.trim().length >= 4) {
      const normalized = urlCode.trim().toUpperCase();
      const payload = JSON.stringify({ code: normalized, ts: Date.now() });
      localStorage.setItem(REFERRAL_STORAGE_KEY, payload);
      // Also set as accessible cookie (7 days) for server-side reads
      document.cookie = `byebut_ref_code=${normalized}; path=/; max-age=${7 * 24 * 3600}; SameSite=Lax`;
      setReferralCode(normalized);
      return;
    }

    // 2. Try localStorage with expiry check
    const stored = localStorage.getItem(REFERRAL_STORAGE_KEY);
    if (stored) {
      try {
        const { code, ts } = JSON.parse(stored);
        if (!isExpired(ts) && code && code.length >= 4) {
          setReferralCode(code);
          return;
        }
        // Expired – remove
        localStorage.removeItem(REFERRAL_STORAGE_KEY);
      } catch {
        localStorage.removeItem(REFERRAL_STORAGE_KEY);
      }
    }

    // 3. Try cookie fallback
    const match = document.cookie.match(/byebut_ref_code=([^;]+)/);
    if (match) {
      setReferralCode(match[1]);
    }
  }, []);

  const clearReferral = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(REFERRAL_STORAGE_KEY);
      document.cookie = 'byebut_ref_code=; path=/; max-age=0';
    }
    setReferralCode(null);
  };

  return { referralCode, clearReferral };
}
