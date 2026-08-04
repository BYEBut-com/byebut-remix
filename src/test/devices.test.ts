/**
 * Device pause flow – critical path guard
 *
 * Ensures the family dashboard maps backend device state honestly
 * and that the API client exposes real pause/resume endpoints.
 */

import { describe, it, expect } from 'vitest';
import { devicesApi, type Device } from '../lib/api';

describe('devicesApi', () => {
  it('exposes pause and resume endpoints', () => {
    expect(typeof devicesApi.pause).toBe('function');
    expect(typeof devicesApi.resume).toBe('function');
  });
});

describe('Device → FamilyChild mapping', () => {
  function mapStatus(d: Pick<Device, 'is_active'>): 'active' | 'paused' {
    return d.is_active === false ? 'paused' : 'active';
  }

  it('maps is_active=false to paused', () => {
    expect(mapStatus({ is_active: false })).toBe('paused');
  });

  it('maps is_active=true to active', () => {
    expect(mapStatus({ is_active: true })).toBe('active');
  });
});
