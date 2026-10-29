import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crmModule, { retrySubmitLead, sendLeadToCRM, LeadData } from '@/lib/lib/crmIntegration';

describe('CRM Integration - retrySubmitLead', () => {
  const mockLead: LeadData = {
    email: 'cto@enterprise.corp',
    name: 'Carlos Mendoza',
    company: 'Enterprise Corp',
    role: 'CTO',
    segment: 'corporate',
    source: 'enterprise_contact_page',
    interests: ['enterprise', 'enterprise-scaleup', '50-200'],
    demoFeaturesViewed: ['live_demo_requested', 'enterprise-scaleup'],
    timestamp: new Date().toISOString(),
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    if (typeof window !== 'undefined') {
      localStorage.clear();
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should succeed on the first attempt when CRM succeeds', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), { status: 200 })
    );

    const originalEnv = process.env.NEXT_PUBLIC_CRM_ENABLED;
    const originalProvider = process.env.NEXT_PUBLIC_CRM_PROVIDER;
    const originalEndpoint = process.env.NEXT_PUBLIC_CRM_ENDPOINT;

    process.env.NEXT_PUBLIC_CRM_ENABLED = 'true';
    process.env.NEXT_PUBLIC_CRM_PROVIDER = 'custom';
    process.env.NEXT_PUBLIC_CRM_ENDPOINT = 'https://crm.example.com/api/leads';

    try {
      const result = await retrySubmitLead(mockLead, 3, 10);

      expect(result.success).toBe(true);
      expect(result.attempts).toBe(1);
      expect(result.storedLocally).toBe(true);
    } finally {
      process.env.NEXT_PUBLIC_CRM_ENABLED = originalEnv;
      process.env.NEXT_PUBLIC_CRM_PROVIDER = originalProvider;
      process.env.NEXT_PUBLIC_CRM_ENDPOINT = originalEndpoint;
    }
  });

  it('should retry and succeed on subsequent attempt if initial attempt fails', async () => {
    // 1st attempt fails, 2nd attempt succeeds
    let attemptsCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      attemptsCount++;
      if (attemptsCount === 1) {
        return new Response(JSON.stringify({ error: 'Rate limited' }), { status: 429 });
      }
      return new Response(JSON.stringify({ id: 'crm_123' }), { status: 200 });
    });

    // Mock environment so CRM is enabled with custom endpoint
    const originalEnv = process.env.NEXT_PUBLIC_CRM_ENABLED;
    const originalProvider = process.env.NEXT_PUBLIC_CRM_PROVIDER;
    const originalEndpoint = process.env.NEXT_PUBLIC_CRM_ENDPOINT;

    process.env.NEXT_PUBLIC_CRM_ENABLED = 'true';
    process.env.NEXT_PUBLIC_CRM_PROVIDER = 'custom';
    process.env.NEXT_PUBLIC_CRM_ENDPOINT = 'https://crm.example.com/api/leads';

    try {
      const result = await retrySubmitLead(mockLead, 3, 10);

      expect(result.success).toBe(true);
      expect(result.attempts).toBe(2);
      expect(result.storedLocally).toBe(true);
    } finally {
      process.env.NEXT_PUBLIC_CRM_ENABLED = originalEnv;
      process.env.NEXT_PUBLIC_CRM_PROVIDER = originalProvider;
      process.env.NEXT_PUBLIC_CRM_ENDPOINT = originalEndpoint;
    }
  });

  it('should exhaust retries after 3 consecutive failures and retain lead safely', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(JSON.stringify({ error: 'Server error' }), { status: 500 });
    });

    const originalEnv = process.env.NEXT_PUBLIC_CRM_ENABLED;
    const originalProvider = process.env.NEXT_PUBLIC_CRM_PROVIDER;
    const originalEndpoint = process.env.NEXT_PUBLIC_CRM_ENDPOINT;

    process.env.NEXT_PUBLIC_CRM_ENABLED = 'true';
    process.env.NEXT_PUBLIC_CRM_PROVIDER = 'custom';
    process.env.NEXT_PUBLIC_CRM_ENDPOINT = 'https://crm.example.com/api/leads';

    try {
      const result = await retrySubmitLead(mockLead, 3, 10);

      expect(result.success).toBe(false);
      expect(result.attempts).toBe(3);
      expect(result.storedLocally).toBe(true);
      expect(result.error).toBeDefined();

      // Check localStorage retention
      if (typeof window !== 'undefined') {
        const stored = JSON.parse(localStorage.getItem('byebut_corporate_leads') || '[]');
        expect(stored.length).toBeGreaterThan(0);
        expect(stored[0].email).toBe('cto@enterprise.corp');
      }
    } finally {
      process.env.NEXT_PUBLIC_CRM_ENABLED = originalEnv;
      process.env.NEXT_PUBLIC_CRM_PROVIDER = originalProvider;
      process.env.NEXT_PUBLIC_CRM_ENDPOINT = originalEndpoint;
    }
  });

  it('should return storedLocally true even when CRM is disabled', async () => {
    const originalEnv = process.env.NEXT_PUBLIC_CRM_ENABLED;
    process.env.NEXT_PUBLIC_CRM_ENABLED = 'false';

    try {
      const result = await retrySubmitLead(mockLead, 3, 10);

      expect(result.attempts).toBe(3); // retried 3 times against disabled provider
      expect(result.storedLocally).toBe(true);
    } finally {
      process.env.NEXT_PUBLIC_CRM_ENABLED = originalEnv;
    }
  });
});
