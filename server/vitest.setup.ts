/**
 * Vitest Setup File
 * Configures mocks for Supabase, email service, and analytics
 */

import { vi } from 'vitest';

// Mock Supabase client with comprehensive method support
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(() => Promise.resolve({ data: null, error: null })),
          data: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
        gte: vi.fn(() => ({
          data: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
        lte: vi.fn(() => ({
          data: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
        in: vi.fn(() => ({
          data: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
        order: vi.fn(() => ({
          data: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
        limit: vi.fn(() => ({
          data: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
      })),
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(() => Promise.resolve({ data: null, error: null })),
          data: vi.fn(() => Promise.resolve({ data: [], error: null })),
        })),
      })),
      upsert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(() => Promise.resolve({ data: null, error: null })),
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn(() => Promise.resolve({ data: null, error: null })),
          })),
        })),
      })),
      delete: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
      })),
    })),
    auth: {
      getUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })),
    },
  })),
}));

// Mock email service
vi.mock('./services/emailService', () => ({
  sendDunningNotificationEmail: vi.fn(() => Promise.resolve({ success: true })),
  sendRetentionEmail: vi.fn(() => Promise.resolve({ sent: true })),
  sendEmail: vi.fn(() => Promise.resolve({ success: true })),
}));

// Mock analytics
vi.mock('./services/analytics', () => ({
  trackEvent: vi.fn(() => Promise.resolve()),
  getUserBehavior: vi.fn(() => Promise.resolve([])),
}));

// Mock Mercado Pago
vi.mock('./services/mercadoPago', () => ({
  createPayment: vi.fn(() => Promise.resolve({ id: 'test-payment', status: 'pending' })),
  retryPayment: vi.fn(() => Promise.resolve({ success: true })),
}));