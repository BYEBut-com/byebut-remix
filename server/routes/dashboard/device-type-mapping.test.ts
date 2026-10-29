import { describe, expect, it } from 'vitest';
import { RegisterDeviceSchema, toCanonicalDeviceType } from '../../schemas/dashboard.js';

describe('device onboarding type compatibility', () => {
  it.each([
    ['phone', 'phone'],
    ['tablet', 'tablet'],
    ['computer', 'laptop'],
    ['smart_tv', 'tv'],
    ['console', 'other'],
    ['laptop', 'laptop'],
    ['tv', 'tv'],
    ['other', 'other'],
  ] as const)('maps %s to canonical device type %s', (input, expected) => {
    const parsed = RegisterDeviceSchema.parse({
      session_token: 'session-token',
      device_uuid: 'hardware-device',
      device_type: input,
    });

    expect(toCanonicalDeviceType(parsed.device_type)).toBe(expected);
  });
});
