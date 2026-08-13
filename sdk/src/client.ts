/**
 * HTTP Client for ByeBut SDK
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import type { SDKConfig, SDKResponse } from './types';

export class ByeButClient {
  private client: AxiosInstance;
  private apiKey: string;
  private organizationId: string;

  constructor(config: SDKConfig) {
    this.apiKey = config.apiKey;
    this.organizationId = config.organizationId;

    const baseUrl = config.apiBaseUrl || this.getDefaultBaseUrl(config.environment);

    this.client = axios.create({
      baseURL: baseUrl,
      timeout: config.timeout || 30000,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        'X-Tenant-ID': this.organizationId,
        'X-SDK-Version': '1.0.0',
      },
    });

    this.setupInterceptors();
  }

  private getDefaultBaseUrl(environment?: string): string {
    switch (environment) {
      case 'production':
        return 'https://api.byebut.com/api/v1';
      case 'staging':
        return 'https://staging-api.byebut.com/api/v1';
      case 'development':
      default:
        return 'http://localhost:3002/api/v1';
    }
  }

  private setupInterceptors(): void {
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        const sdkError: SDKResponse<never> = {
          success: false,
          error: {
            code: error.code || 'UNKNOWN_ERROR',
            message: error.message || 'An unknown error occurred',
            details: error.response?.data,
          },
        };
        return Promise.reject(sdkError);
      }
    );
  }

  async get<T>(path: string, params?: Record<string, unknown>): Promise<SDKResponse<T>> {
    try {
      const response = await this.client.get<T>(path, { params });
      return { success: true, data: response.data };
    } catch (error) {
      return this.handleError(error);
    }
  }

  async post<T>(path: string, data?: unknown): Promise<SDKResponse<T>> {
    try {
      const response = await this.client.post<T>(path, data);
      return { success: true, data: response.data };
    } catch (error) {
      return this.handleError(error);
    }
  }

  async put<T>(path: string, data?: unknown): Promise<SDKResponse<T>> {
    try {
      const response = await this.client.put<T>(path, data);
      return { success: true, data: response.data };
    } catch (error) {
      return this.handleError(error);
    }
  }

  async delete<T>(path: string): Promise<SDKResponse<T>> {
    try {
      const response = await this.client.delete<T>(path);
      return { success: true, data: response.data };
    } catch (error) {
      return this.handleError(error);
    }
  }

  private handleError(error: unknown): SDKResponse<never> {
    if (error && typeof error === 'object' && 'success' in error) {
      return error as SDKResponse<never>;
    }
    return {
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: 'Network request failed',
        details: error,
      },
    };
  }
}
