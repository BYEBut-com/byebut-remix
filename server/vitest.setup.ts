/**
 * Vitest Setup File
 * Configures mocks for Supabase, email service, and analytics
 */

import { vi } from 'vitest';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Cargar .env.test para tests
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env.test') });

// Asegurar que DATABASE_URL esté configurado
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/byebut_test';
}

// Mock Supabase client with comprehensive method support
vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => {
    let mockData = {};
    
    return {
      from: vi.fn((table) => {
        // Store table-specific mock data
        if (!mockData[table]) {
          mockData[table] = [];
        }
        
        return {
          select: vi.fn(() => ({
            eq: vi.fn((field, value) => {
              // Support chaining by returning an object that also has eq
              const filterConditions = [{ field, value }];
              
              const chainable = {
                eq: vi.fn((field2, value2) => {
                  filterConditions.push({ field: field2, value: value2 });
                  return chainable;
                }),
                single: vi.fn(() => {
                  let filtered = mockData[table];
                  filterConditions.forEach(({ field, value }) => {
                    filtered = filtered.filter(item => item[field] === value);
                  });
                  const item = filtered[0] || null;
                  return Promise.resolve({ data: item, error: null });
                }),
                data: vi.fn(() => {
                  let filtered = mockData[table];
                  filterConditions.forEach(({ field, value }) => {
                    filtered = filtered.filter(item => item[field] === value);
                  });
                  return Promise.resolve({ data: filtered, error: null });
                }),
              };
              
              return chainable;
            }),
            gte: vi.fn(() => ({
              data: vi.fn(() => Promise.resolve({ data: mockData[table], error: null })),
            })),
            lte: vi.fn(() => ({
              data: vi.fn(() => Promise.resolve({ data: mockData[table], error: null })),
            })),
            in: vi.fn(() => ({
              data: vi.fn(() => Promise.resolve({ data: mockData[table], error: null })),
            })),
            order: vi.fn(() => ({
              data: vi.fn(() => Promise.resolve({ data: mockData[table], error: null })),
            })),
            limit: vi.fn(() => ({
              data: vi.fn(() => Promise.resolve({ data: mockData[table], error: null })),
            })),
          })),
          insert: vi.fn((data) => ({
            select: vi.fn(() => ({
              single: vi.fn(() => {
                if (Array.isArray(data)) {
                  mockData[table] = [...mockData[table], ...data];
                } else {
                  mockData[table] = [...mockData[table], data];
                }
                return Promise.resolve({ data: Array.isArray(data) ? data[0] : data, error: null });
              }),
              data: vi.fn(() => {
                if (Array.isArray(data)) {
                  mockData[table] = [...mockData[table], ...data];
                } else {
                  mockData[table] = [...mockData[table], data];
                }
                return Promise.resolve({ data: Array.isArray(data) ? data : [data], error: null });
              }),
            })),
          })),
          upsert: vi.fn((data) => ({
            select: vi.fn(() => ({
              single: vi.fn(() => {
                const existingIndex = mockData[table].findIndex(item => item.id === data.id);
                if (existingIndex >= 0) {
                  mockData[table][existingIndex] = { ...mockData[table][existingIndex], ...data };
                } else {
                  mockData[table] = [...mockData[table], data];
                }
                return Promise.resolve({ data: data, error: null });
              }),
            })),
          })),
          update: vi.fn((data) => ({
            eq: vi.fn((field, value) => ({
              select: vi.fn(() => ({
                single: vi.fn(() => {
                  const index = mockData[table].findIndex(item => item[field] === value);
                  if (index >= 0) {
                    mockData[table][index] = { ...mockData[table][index], ...data };
                    return Promise.resolve({ data: mockData[table][index], error: null });
                  }
                  return Promise.resolve({ data: null, error: null });
                }),
              })),
            })),
          })),
          delete: vi.fn(() => ({
            eq: vi.fn(() => Promise.resolve({ data: null, error: null })),
          })),
        };
      }),
      auth: {
        getUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })),
      },
      rpc: vi.fn(() => Promise.resolve({ data: 0, error: null })),
    };
  }),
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