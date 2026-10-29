/**
 * ByeBut SDK - Main SDK Class
 */

import { ByeButClient } from './client';
import type {
  SDKConfig,
  BrandingConfig,
  Device,
  CreateDeviceInput,
  Schedule,
  CreateScheduleInput,
  UsageReport,
  OrganizationMetrics,
  SDKResponse,
} from './types';

export class ByeButSDK {
  private client: ByeButClient;
  private organizationId: string;

  constructor(config: SDKConfig) {
    this.client = new ByeButClient(config);
    this.organizationId = config.organizationId;
  }

  /**
   * Get organization branding configuration
   */
  async getBranding(): Promise<SDKResponse<BrandingConfig>> {
    return this.client.get<BrandingConfig>('/white-label/config');
  }

  /**
   * Get branding by domain (public endpoint)
   */
  async getBrandingByDomain(domain: string): Promise<SDKResponse<BrandingConfig>> {
    return this.client.get<BrandingConfig>('/white-label/config/domain', { host: domain });
  }

  /**
   * List all devices for the organization
   */
  async listDevices(): Promise<SDKResponse<Device[]>> {
    return this.client.get<Device[]>('/devices');
  }

  /**
   * Create a new device
   */
  async createDevice(input: CreateDeviceInput): Promise<SDKResponse<Device>> {
    return this.client.post<Device>('/devices/register', input);
  }

  /**
   * Get device details
   */
  async getDevice(deviceId: string): Promise<SDKResponse<Device>> {
    return this.client.get<Device>(`/devices/${deviceId}`);
  }

  /**
   * Pause a device
   */
  async pauseDevice(deviceId: string): Promise<SDKResponse<Device>> {
    return this.client.post<Device>(`/devices/${deviceId}/pause`);
  }

  /**
   * Resume a device
   */
  async resumeDevice(deviceId: string): Promise<SDKResponse<Device>> {
    return this.client.post<Device>(`/devices/${deviceId}/resume`);
  }

  /**
   * Delete a device
   */
  async deleteDevice(deviceId: string): Promise<SDKResponse<void>> {
    return this.client.delete<void>(`/devices/${deviceId}`);
  }

  /**
   * List schedules for a device
   */
  async listSchedules(deviceId: string): Promise<SDKResponse<Schedule[]>> {
    return this.client.get<Schedule[]>(`/schedules/${deviceId}`);
  }

  /**
   * Create a new schedule
   */
  async createSchedule(input: CreateScheduleInput): Promise<SDKResponse<Schedule>> {
    return this.client.post<Schedule>('/schedules', input);
  }

  /**
   * Update a schedule
   */
  async updateSchedule(
    scheduleId: string,
    updates: Partial<CreateScheduleInput>
  ): Promise<SDKResponse<Schedule>> {
    return this.client.put<Schedule>(`/schedules/${scheduleId}`, updates);
  }

  /**
   * Delete a schedule
   */
  async deleteSchedule(scheduleId: string): Promise<SDKResponse<void>> {
    return this.client.delete<void>(`/schedules/${scheduleId}`);
  }

  /**
   * Get usage report for a device
   */
  async getUsageReport(deviceId: string, date?: string): Promise<SDKResponse<UsageReport>> {
    return this.client.get<UsageReport>(`/devices/${deviceId}/screen-time`, { date });
  }

  /**
   * Get organization metrics
   */
  async getOrganizationMetrics(
    from?: string,
    to?: string
  ): Promise<SDKResponse<OrganizationMetrics[]>> {
    return this.client.get<OrganizationMetrics[]>(`/organizations/${this.organizationId}/metrics`, {
      from,
      to,
    });
  }

  /**
   * Get ESG report for the organization
   */
  async getESGReport(period?: string): Promise<SDKResponse<unknown>> {
    return this.client.get<unknown>(`/organizations/${this.organizationId}/esg-report`, { period });
  }

  /**
   * Validate API key
   */
  async validateApiKey(): Promise<SDKResponse<{ valid: boolean; organizationId: string }>> {
    return this.client.get<{ valid: boolean; organizationId: string }>('/auth/validate');
  }
}
