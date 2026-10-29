/**
 * Type definitions for ByeBut SDK
 */

export interface SDKConfig {
  apiKey: string;
  organizationId: string;
  environment?: 'development' | 'staging' | 'production';
  apiBaseUrl?: string;
  timeout?: number;
}

export interface BrandingConfig {
  brandName: string;
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor: string;
  accentColor: string;
  supportEmail: string;
  supportPhone?: string;
  privacyPolicyUrl?: string;
  termsUrl?: string;
  features: BrandingFeatures;
  customCss?: string;
}

export interface BrandingFeatures {
  carbonCredits: boolean;
  swarmAI: boolean;
  parentalControls: boolean;
  enterpriseSso: boolean;
  publicApi: boolean;
  customReports: boolean;
  deviceEnforcement: boolean;
}

export interface Device {
  id: string;
  name: string;
  platform: 'windows' | 'macos' | 'linux' | 'android' | 'ios';
  status: 'active' | 'paused' | 'inactive';
  lastSeen: string;
  createdAt: string;
}

export interface CreateDeviceInput {
  name: string;
  platform: Device['platform'];
  metadata?: Record<string, unknown>;
}

export interface Schedule {
  id: string;
  deviceId: string;
  name: string;
  type: 'curfew' | 'screen_time' | 'app_block';
  startTime: string;
  endTime: string;
  days: number[];
  isActive: boolean;
}

export interface CreateScheduleInput {
  deviceId: string;
  name: string;
  type: Schedule['type'];
  startTime: string;
  endTime: string;
  days: number[];
}

export interface UsageReport {
  deviceId: string;
  date: string;
  totalScreenTime: number;
  appUsage: AppUsage[];
  co2Saved: number;
  focusScore: number;
}

export interface AppUsage {
  appName: string;
  duration: number;
  category: string;
}

export interface WidgetConfig {
  containerId: string;
  organizationId: string;
  apiKey: string;
  widgetType: 'device-list' | 'schedule-manager' | 'usage-report' | 'full-dashboard';
  theme?: 'light' | 'dark' | 'auto';
  language?: 'en' | 'es' | 'pt';
  height?: string;
  width?: string;
}

export interface SDKResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface OrganizationMetrics {
  orgId: string;
  date: string;
  totalDevices: number;
  activeDevices: number;
  totalScreenTime: number;
  co2Saved: number;
  averageFocusScore: number;
}
