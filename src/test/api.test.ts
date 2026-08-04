/**
 * API Client Tests
 *
 * Tests centralized API client functionality.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as apiModule from '../lib/api';

// Mock Supabase
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      refreshSession: vi.fn(),
    },
  },
}));

describe('API Client', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('has devices API methods', () => {
    expect(apiModule.devicesApi).toBeDefined();
    expect(apiModule.devicesApi.list).toBeInstanceOf(Function);
    expect(apiModule.devicesApi.register).toBeInstanceOf(Function);
    expect(apiModule.devicesApi.pause).toBeInstanceOf(Function);
    expect(apiModule.devicesApi.resume).toBeInstanceOf(Function);
  });

  it('has swarm API methods', () => {
    expect(apiModule.swarmApi).toBeDefined();
    expect(apiModule.swarmApi.getDecisions).toBeInstanceOf(Function);
    expect(apiModule.swarmApi.approveDecision).toBeInstanceOf(Function);
    expect(apiModule.swarmApi.submitFeedback).toBeInstanceOf(Function);
  });

  it('has organizations API methods', () => {
    expect(apiModule.organizationsApi).toBeDefined();
    expect(apiModule.organizationsApi.list).toBeInstanceOf(Function);
    expect(apiModule.organizationsApi.create).toBeInstanceOf(Function);
  });

  it('has payments API methods', () => {
    expect(apiModule.paymentsApi).toBeDefined();
    expect(apiModule.paymentsApi.getConfig).toBeInstanceOf(Function);
    expect(apiModule.paymentsApi.createSubscriptionPlan).toBeInstanceOf(Function);
  });

  it('has me API methods for GDPR', () => {
    expect(apiModule.meApi).toBeDefined();
    expect(apiModule.meApi.export).toBeInstanceOf(Function);
    expect(apiModule.meApi.requestDeletion).toBeInstanceOf(Function);
    expect(apiModule.meApi.deletionStatus).toBeInstanceOf(Function);
    expect(apiModule.meApi.cancelDeletion).toBeInstanceOf(Function);
  });

  it('exports default API object', () => {
    expect(apiModule.default).toBeDefined();
    expect(apiModule.default.devices).toBe(apiModule.devicesApi);
    expect(apiModule.default.swarm).toBe(apiModule.swarmApi);
    expect(apiModule.default.organizations).toBe(apiModule.organizationsApi);
  });
});
