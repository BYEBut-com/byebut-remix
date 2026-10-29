import { describe, expect, it, vi, beforeEach } from 'vitest';
import { retrySubmitLead, sendLeadToCRM, LeadData } from './crmIntegration';

describe('crmIntegration - retrySubmitLead', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (typeof window !== 'undefined') {
      localStorage.clear();
    }
  });

  const mockLead: LeadData = {
    email: 'cto@enterprise.com',
    name: 'Carlos Mendoza',
    company: 'Enterprise Inc',
    role: 'CTO',
    segment: 'corporate',
    source: 'enterprise_contact_page',
    interests: ['corporate', 'enterprise-startup', '50-200'],
    demoFeaturesViewed: ['live_demo_requested'],
    timestamp: new Date().toISOString(),
  };

  it('safely retains lead locally even if CRM is disabled', async () => {
    // When CRM is disabled (default in test environment)
    const result = await retrySubmitLead(mockLead, 2, 10);

    expect(result.storedLocally).toBe(true);
    // Even if CRM is disabled, local retention guarantees 0% lead loss
    const stored = JSON.parse(localStorage.getItem('byebut_corporate_leads') || '[]');
    expect(stored.length).toBeGreaterThan(0);
    expect(stored[0].email).toBe('cto@enterprise.com');
  });

  it('handles multiple leads in local retention queue', async () => {
    const lead1: LeadData = { ...mockLead, email: 'lead1@corp.com' };
    const lead2: LeadData = { ...mockLead, email: 'lead2@school.edu', segment: 'schools' };

    await retrySubmitLead(lead1, 1, 10);
    await retrySubmitLead(lead2, 1, 10);

    const stored = JSON.parse(localStorage.getItem('byebut_corporate_leads') || '[]');
    expect(stored.length).toBe(2);
    expect(stored[0].email).toBe('lead1@corp.com');
    expect(stored[1].email).toBe('lead2@school.edu');
  });
});
