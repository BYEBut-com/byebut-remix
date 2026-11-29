// BYEBUT PROPRIETARY - TRADE SECRET
// Copyright (c) 2026 ByeBut. All rights reserved.
// Unauthorized use, distribution, or modification is strictly prohibited.

/**
 * Vitest Setup File
 * Configures mocks for Supabase, email service, and analytics
 */

import { vi } from 'vitest';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Import testing-library matchers for frontend tests
import '@testing-library/jest-dom';

// Cargar .env.test para tests
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env.test') });

// Asegurar que DATABASE_URL esté configurado
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/byebut_test';
}

// Dummy Supabase env for frontend tests (createClient is mocked below)
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??= 'test-anon-key';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';

// Mock Supabase client with comprehensive method support
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => {
    const mockData: Record<string, any[]> = {};

    return {
      from: vi.fn((table: string) => {
        if (!mockData[table]) {
          mockData[table] = [];
        }

        const createChainable = (
          filters: Array<{ type: string; field?: string; value?: any }> = []
        ) => {
          const chainable: any = {
            eq: vi.fn((field: string, value: any) =>
              createChainable([...filters, { type: 'eq', field, value }])
            ),
            neq: vi.fn((field: string, value: any) =>
              createChainable([...filters, { type: 'neq', field, value }])
            ),
            gt: vi.fn((field: string, value: any) =>
              createChainable([...filters, { type: 'gt', field, value }])
            ),
            gte: vi.fn((field: string, value: any) =>
              createChainable([...filters, { type: 'gte', field, value }])
            ),
            lt: vi.fn((field: string, value: any) =>
              createChainable([...filters, { type: 'lt', field, value }])
            ),
            lte: vi.fn((field: string, value: any) =>
              createChainable([...filters, { type: 'lte', field, value }])
            ),
            is: vi.fn((field: string, value: any) =>
              createChainable([...filters, { type: 'is', field, value }])
            ),
            in: vi.fn((field: string, value: any) =>
              createChainable([...filters, { type: 'in', field, value }])
            ),
            order: vi.fn(() => chainable),
            limit: vi.fn(() => chainable),
            single: vi.fn(() => {
              let filtered = mockData[table] || [];
              filters.forEach((f) => {
                if (f.type === 'eq' && f.field) {
                  filtered = filtered.filter((item) => item[f.field!] === f.value);
                }
              });
              const item = filtered[0] || null;
              return Promise.resolve({
                data: item,
                error: item ? null : { message: 'Row not found', code: 'PGRST116' },
              });
            }),
            maybeSingle: vi.fn(() => {
              let filtered = mockData[table] || [];
              filters.forEach((f) => {
                if (f.type === 'eq' && f.field) {
                  filtered = filtered.filter((item) => item[f.field!] === f.value);
                }
              });
              const item = filtered[0] || null;
              return Promise.resolve({ data: item, error: null });
            }),
            then: (onfulfilled: any) =>
              Promise.resolve({ data: mockData[table] || [], error: null }).then(onfulfilled),
          };
          return chainable;
        };

        return {
          select: vi.fn(() => createChainable()),
          insert: vi.fn((data: any) => ({
            select: vi.fn(() => ({
              single: vi.fn(() => {
                const inserted = Array.isArray(data) ? data[0] : data;
                mockData[table]!.push(inserted);
                return Promise.resolve({ data: inserted, error: null });
              }),
              maybeSingle: vi.fn(() => {
                const inserted = Array.isArray(data) ? data[0] : data;
                mockData[table]!.push(inserted);
                return Promise.resolve({ data: inserted, error: null });
              }),
            })),
            then: (onfulfilled: any) => {
              const inserted = Array.isArray(data) ? data : [data];
              mockData[table]!.push(...inserted);
              return Promise.resolve({ data: inserted, error: null }).then(onfulfilled);
            },
          })),
          upsert: vi.fn((data: any) => {
            if (Array.isArray(data)) {
              mockData[table]!.push(...data);
            } else {
              mockData[table]!.push(data);
            }
            return {
              select: vi.fn(() => ({
                single: vi.fn(() =>
                  Promise.resolve({ data: Array.isArray(data) ? data[0] : data, error: null })
                ),
                maybeSingle: vi.fn(() =>
                  Promise.resolve({ data: Array.isArray(data) ? data[0] : data, error: null })
                ),
              })),
              then: (onfulfilled: any) => Promise.resolve({ data, error: null }).then(onfulfilled),
            };
          }),
          update: vi.fn((data: any) => ({
            eq: vi.fn(() => ({
              select: vi.fn(() => ({
                single: vi.fn(() => Promise.resolve({ data, error: null })),
              })),
              then: (onfulfilled: any) => Promise.resolve({ data, error: null }).then(onfulfilled),
            })),
          })),
          delete: vi.fn(() => createChainable()),
        };
      }),
      auth: {
        getUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })),
        getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
        setSession: vi.fn(() =>
          Promise.resolve({ data: { session: null, user: null }, error: null })
        ),
        signInWithPassword: vi.fn(() =>
          Promise.resolve({ data: { session: null, user: null }, error: null })
        ),
        signInWithOAuth: vi.fn(() =>
          Promise.resolve({ data: { provider: 'google', url: null }, error: null })
        ),
        signInWithOtp: vi.fn(() => Promise.resolve({ data: {}, error: null })),
        signInWithIdToken: vi.fn(() =>
          Promise.resolve({ data: { session: null, user: null }, error: null })
        ),
        signUp: vi.fn(() => Promise.resolve({ data: { session: null, user: null }, error: null })),
        signOut: vi.fn(() => Promise.resolve({ error: null })),
        updateUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })),
        verifyOtp: vi.fn(() =>
          Promise.resolve({ data: { session: null, user: null }, error: null })
        ),
        resetPasswordForEmail: vi.fn(() => Promise.resolve({ data: {}, error: null })),
        onAuthStateChange: vi.fn(() => ({
          data: { subscription: { unsubscribe: vi.fn() } },
        })),
      },
      rpc: vi.fn(() =>
        Promise.resolve({
          data: [
            {
              success: true,
              code: '123456',
              expires_at: new Date().toISOString(),
              message: 'Code verified successfully',
            },
          ],
          error: null,
        })
      ),
    };
  }),
}));

// Mock email service
vi.mock('./services/emailService', () => ({
  sendDunningNotificationEmail: vi.fn(() => Promise.resolve({ success: true })),
  sendRetentionEmail: vi.fn(() => Promise.resolve({ sent: true })),
  sendEmail: vi.fn(() => Promise.resolve({ success: true })),
}));

// Mock Mercado Pago
vi.mock('./services/mercadoPago', () => ({
  createPayment: vi.fn(() => Promise.resolve({ id: 'test-payment', status: 'pending' })),
  retryPayment: vi.fn(() => Promise.resolve({ success: true })),
  // Default: sin preapproval autorizado → trialAutomation convierte a free
  // (comportamiento previo al auto-charge vía MP).
  findAuthorizedPreapprovalByEmail: vi.fn(() => Promise.resolve(null)),
}));
