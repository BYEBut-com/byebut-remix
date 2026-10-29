/**
 * E2E Test Fixtures for Enforcement Tests
 *
 * Provides setup helpers for child device enforcement tests:
 * - Authentication setup
 * - Child device registration
 * - Device linking
 */

import { APIRequestContext } from '@playwright/test';

const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3001';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface ChildDevice {
  device_id: string;
  device_token: string;
  registration_code: string;
  device_name: string;
  platform: string;
}

export class EnforcementFixtures {
  /**
   * Setup authentication for tests
   */
  static async setupAuth(
    request: APIRequestContext,
    email: string,
    password: string
  ): Promise<AuthTokens> {
    const response = await request.post(`${API_BASE_URL}/api/auth/login`, {
      data: { email, password },
    });

    if (!response.ok()) {
      throw new Error(`Auth setup failed: ${response.status()}`);
    }

    const data = await response.json();
    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
    };
  }

  /**
   * Register a test child device
   */
  static async registerChildDevice(
    request: APIRequestContext,
    deviceName: string = 'Test E2E Device',
    platform: string = 'windows'
  ): Promise<ChildDevice> {
    const response = await request.post(`${API_BASE_URL}/api/child-devices/register`, {
      data: {
        device_name: deviceName,
        platform: platform,
      },
    });

    if (!response.ok()) {
      throw new Error(`Device registration failed: ${response.status()}`);
    }

    return await response.json();
  }

  /**
   * Link a child device to parent account
   */
  static async linkChildDevice(
    request: APIRequestContext,
    accessToken: string,
    registrationCode: string
  ): Promise<{ success: boolean; device_id: string }> {
    const response = await request.post(`${API_BASE_URL}/api/child-devices/link`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      data: { registration_code: registrationCode },
    });

    if (!response.ok()) {
      throw new Error(`Device linking failed: ${response.status()}`);
    }

    return await response.json();
  }

  /**
   * Complete setup: auth + device registration + linking
   */
  static async setupComplete(
    request: APIRequestContext,
    email: string,
    password: string,
    deviceName?: string
  ): Promise<{
    auth: AuthTokens;
    device: ChildDevice;
  }> {
    // Setup authentication
    const auth = await this.setupAuth(request, email, password);

    // Register child device
    const device = await this.registerChildDevice(request, deviceName);

    // Link device to parent account
    await this.linkChildDevice(request, auth.accessToken, device.registration_code);

    return { auth, device };
  }

  /**
   * Cleanup test data
   */
  static async cleanup(
    request: APIRequestContext,
    accessToken: string,
    deviceId: string
  ): Promise<void> {
    await request.delete(`${API_BASE_URL}/api/child-devices/${deviceId}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  }

  /**
   * Create test user if doesn't exist
   */
  static async ensureTestUser(
    request: APIRequestContext,
    email: string,
    password: string
  ): Promise<void> {
    try {
      const response = await request.post(`${API_BASE_URL}/api/auth/register`, {
        data: { email, password },
      });

      if (response.ok()) {
        console.log('Test user created successfully');
      } else if (response.status() === 409) {
        console.log('Test user already exists');
      } else {
        console.warn('Could not ensure test user exists');
      }
    } catch (error) {
      console.warn('Error ensuring test user:', error);
    }
  }
}
