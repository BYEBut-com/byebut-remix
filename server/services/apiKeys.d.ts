// Type declarations for apiKeys.js (JS service consumed by TS routes)

export interface CreatedApiKey {
  id: string;
  key: string;
  keyHash: string;
  organizationId: string;
  [key: string]: unknown;
}

export interface ApiKeyValidation {
  valid: boolean;
  organizationId?: string;
  organization?: unknown;
  permissions?: string[];
}

export interface ApiKeyListItem {
  id: string;
  organizationId: string;
  name: string;
  permissions: string[];
  isActive: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

export function createApiKey(
  organizationId: string,
  name: string,
  permissions?: string[]
): Promise<CreatedApiKey>;

export function validateApiKey(apiKey: string): Promise<ApiKeyValidation>;

export function rotateApiKey(oldApiKey: string): Promise<CreatedApiKey>;

export function revokeApiKey(apiKey: string): Promise<unknown>;

export function listApiKeys(organizationId: string): Promise<ApiKeyListItem[]>;
