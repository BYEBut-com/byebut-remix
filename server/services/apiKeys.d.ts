// Type declarations for apiKeys.js (JS service consumed by TS routes)

export interface CreatedApiKey {
  id: string;
  key: string;
  keyHash: string;
  organizationId: string;
  requestCount?: number;
  requestsThisMonth?: number;
  monthlyRequestLimit?: number | null;
  usageResetAt?: string | null;
  [key: string]: unknown;
}

export interface ApiKeyValidation {
  valid: boolean;
  quotaExceeded?: boolean;
  organizationId?: string;
  organization?: unknown;
  permissions?: string[];
  apiKeyId?: string;
  requestsThisMonth?: number;
  monthlyRequestLimit?: number | null;
  usageResetsAt?: string | null;
}

export interface ApiKeyListItem {
  id: string;
  organizationId: string;
  name: string;
  permissions: string[];
  isActive: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  requestCount?: number;
  requestsThisMonth?: number;
  monthlyRequestLimit?: number | null;
  monthlyCreditLimit?: number | null;
  creditsUsedThisMonth?: number;
  usageResetAt?: string | null;
  createdAt: string;
}

export function createApiKey(
  organizationId: string,
  name: string,
  permissions?: string[],
  monthlyRequestLimit?: number | null,
  monthlyCreditLimit?: number | null
): Promise<CreatedApiKey>;

export function validateApiKey(apiKey: string): Promise<ApiKeyValidation>;

export interface MediaforgeCreditResult {
  ok: boolean;
  reason?: 'credits_exceeded' | 'invalid_credits';
  creditsUsed?: number | null;
  creditLimit?: number | null;
  usageResetsAt?: string | null;
}

export function consumeMediaforgeCredits(
  apiKey: string,
  credits: number
): Promise<MediaforgeCreditResult>;

export function consumeApiKeyCredits(
  apiKey: string,
  credits: number
): Promise<MediaforgeCreditResult>;

export interface ApiKeyCreditBalance {
  creditsUsedThisMonth: number;
  monthlyCreditLimit: number | null;
}

export function getApiKeyCreditBalance(apiKey: string): Promise<ApiKeyCreditBalance | null>;

export function rotateApiKey(oldApiKey: string): Promise<CreatedApiKey>;

export function revokeApiKey(apiKey: string): Promise<unknown>;

export function listApiKeys(organizationId: string): Promise<ApiKeyListItem[]>;
