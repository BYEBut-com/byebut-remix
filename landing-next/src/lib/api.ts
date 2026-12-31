/**
 * ByeBut Remix - Centralized API Client
 *
 * Handles all HTTP communication with the backend server.
 * Automatically attaches Supabase auth tokens.
 *
 * PATH CONVENTION: All paths MUST start with /api/. The prefix is removed
 * only when API_BASE_URL is the same-origin /api rewrite.
 */

import { supabase } from './supabase';
import { useAuthStore } from '@/contexts/auth-store';
import {
  ClientCircuitBreaker,
  DEFAULT_FAST_TIMEOUT_MS,
  OfflineOutboxQueue,
  generateIdempotencyKey,
  type CircuitState,
  type OutboxFlushResult,
} from './resilience';
import type { AppSegmentType } from '../types';
import type { SwarmAutonomyLevel, SwarmDecision } from '../types/swarm';
// Local development defaults to Express; deployments may configure a backend URL.
const API_BASE_URL =
  process.env.NODE_ENV === 'production'
    ? process.env.NEXT_PUBLIC_API_URL || '/api'
    : process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3102';

export function buildApiUrl(path: string, baseUrl = API_BASE_URL): string {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');
  const normalizedPath =
    normalizedBaseUrl === '/api' && (path === '/api' || path.startsWith('/api/'))
      ? path.slice(4)
      : path;

  return `${normalizedBaseUrl}${normalizedPath}`;
}

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ApiResponse<T = unknown> {
  data: T | null;
  error: string | null;
  status: number;
  queued?: boolean;
  idempotencyKey?: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  organization_type:
    'school' | 'school_district' | 'corporate' | 'non_profit' | 'government' | 'family_center';
  email: string;
  phone?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  branding_config: Record<string, unknown>;
  enterprise_config: Record<string, unknown>;
  plan_type: 'free' | 'basic' | 'pro' | 'enterprise' | 'custom';
  billing_email?: string;
  billing_cycle?: 'monthly' | 'yearly';
  is_active: boolean;
  is_verified: boolean;
  subscription_status: 'active' | 'trial' | 'past_due' | 'cancelled' | 'expired';
  created_at: string;
  updated_at: string;
  trial_ends_at?: string;
  subscription_renews_at?: string;

  // Campos computados/calculados (no en DB)
  total_members?: number;
  active_users_30d?: number;
}

export interface Device {
  id: string;
  device_id: string;
  device_name: string;
  name?: string;
  device_type?: 'android' | 'ios' | 'web' | 'desktop' | 'windows' | 'macos' | 'linux';
  status?: string;
  owner_user_id?: string;
  owner_id?: string;
  child_id?: string;
  organization_id?: string;
  public_key?: string;
  device_fingerprint?: string;
  last_seen_at: string | null;
  ip_address?: string;
  user_agent?: string;
  enforcement_status: 'pending' | 'active' | 'disabled' | 'error';
  enforcement_enabled: boolean;
  last_enforcement_check?: string;
  registered_at: string;
  created_at: string;
  updated_at: string;
  is_active: boolean;
}

export interface DeviceEnforcementStatus {
  device_id: string;
  device_name: string;
  is_active: boolean;
  is_paused: boolean;
  curfew_active: boolean;
  curfew_start: string;
  curfew_end: string;
  current_time: string;
  next_curfew_at: string;
  until: string | null;
  last_seen_at: string | null;
  enforcement_type: 'signal_only';
}

export interface ChildDevice {
  id: string;
  parent_user_id: string;
  device_id: string;
  device_name: string;
  platform: 'windows' | 'mac' | 'android' | 'ios';
  registration_code: string;
  registered_at: string;
  linked_at: string | null;
  is_active: boolean;
  last_heartbeat_at: string | null;
  enforcement_status: 'active' | 'paused';
  last_enforcement_update: string;
  os_version?: string;
  agent_version?: string;
  block_all?: boolean;
  allowed_domains?: string[];
  blocked_domains?: string[];
  effective_status?: 'active' | 'paused' | 'offline';
}

export interface DeviceCommand {
  id: string;
  type: 'pause' | 'resume' | 'set_curfew' | 'unlock';
  status: 'pending' | 'delivered' | 'acked' | 'failed' | 'expired';
  params: Record<string, unknown>;
  created_at: string;
  delivered_at?: string | null;
  acked_at?: string | null;
  error?: string | null;
}

// ─── Auth Token Helper ──────────────────────────────────────────────────────

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const storeSession = useAuthStore.getState().session;
  // La sesión del store puede tener el access_token vencido (snapshot en
  // memoria). Si está expirada preferimos supabase.auth.getSession(), que
  // refresca el token automáticamente antes de responder.
  const storeTokenUsable =
    storeSession?.access_token &&
    (!storeSession.expires_at || storeSession.expires_at * 1000 > Date.now() + 30_000);

  if (storeTokenUsable) {
    headers.Authorization = `Bearer ${storeSession.access_token}`;
    return headers;
  }

  // Use the backend-issued session token when present; the httpOnly cookie is
  // also sent by authenticatedFetch for same-site requests.
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token) {
      headers['Authorization'] = `Bearer ${data.session.access_token}`;
    }
  }

  return headers;
}

/**
 * True si hay una sesión usable (store o Supabase con token fresco).
 * Para que componentes públicos (IDE, avatar) no spameen 401 contra
 * endpoints autenticados cuando el visitante es anónimo.
 */
export async function hasAuthSession(): Promise<boolean> {
  const storeSession = useAuthStore.getState().session;
  if (
    storeSession?.access_token &&
    (!storeSession.expires_at || storeSession.expires_at * 1000 > Date.now() + 30_000)
  ) {
    return true;
  }
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    return !!data.session?.access_token;
  }
  return false;
}

export async function authenticatedFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(await getAuthHeaders());
  new Headers(options.headers).forEach((value, key) => headers.set(key, value));

  if (
    typeof FormData !== 'undefined' &&
    options.body instanceof FormData &&
    !new Headers(options.headers).has('Content-Type')
  ) {
    headers.delete('Content-Type');
  }

  return fetch(buildApiUrl(path), {
    ...options,
    headers,
    credentials: 'include',
  });
}

/**
 * Descarga un archivo autenticado (el <a href> plano no envía el Bearer token).
 * Fetchea el blob con authenticatedFetch y dispara la descarga vía object URL.
 */
export async function authenticatedDownload(
  path: string,
  fallbackName = 'download'
): Promise<void> {
  const res = await authenticatedFetch(path);
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new Error(data.error || data.message || `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = /filename="?([^";]+)"?/.exec(disposition);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = match?.[1] ?? fallbackName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ─── Token Refresh Helper ─────────────────────────────────────────────────────

async function refreshAuthToken(): Promise<boolean> {
  if (!supabase) return false;

  try {
    const { data, error } = await supabase.auth.refreshSession();
    if (error) {
      console.error('[API] Token refresh failed:', error.message);
      return false;
    }
    return !!data.session;
  } catch (error) {
    console.error('[API] Token refresh error:', error);
    return false;
  }
}

// ─── Generic Request Handler ────────────────────────────────────────────────

interface RequestOptions {
  tenantId?: string;
  timeout?: number; // ms
  retries?: number;
  skipAuthRefresh?: boolean;
  queryParams?: Record<string, string | number>;
  cache?: boolean; // Enable caching for GET requests
  cacheTTL?: number; // Custom cache TTL in milliseconds
  offlineQueue?: boolean; // Opt-in: enqueue failed mutations for idempotent replay
  idempotencyKey?: string; // Stable key sent as Idempotency-Key header
  fastFail?: boolean; // Use 800ms timeout and circuit-breaker gating
}

const apiCircuitBreaker = new ClientCircuitBreaker({
  failureThreshold: 3,
  successThreshold: 1,
  cooldownMs: 15_000,
});

const offlineOutbox = new OfflineOutboxQueue();

export function getApiCircuitState(): CircuitState {
  return apiCircuitBreaker.getState();
}

export function resetApiCircuitBreaker(): void {
  apiCircuitBreaker.reset();
}

export function getPendingOutboxCount(): number {
  return offlineOutbox.size();
}

export async function flushOfflineOutbox(): Promise<OutboxFlushResult> {
  return offlineOutbox.flush(async (entry) => {
    const res = await request(entry.method, entry.path, entry.body, {
      tenantId: entry.tenantId,
      idempotencyKey: entry.idempotencyKey,
      offlineQueue: false,
      retries: 0,
      timeout: DEFAULT_FAST_TIMEOUT_MS * 4,
    });
    return { status: res.status };
  });
}

if (typeof window !== 'undefined') {
  offlineOutbox.attachOnlineSync(async (entry) => {
    const res = await request(entry.method, entry.path, entry.body, {
      tenantId: entry.tenantId,
      idempotencyKey: entry.idempotencyKey,
      offlineQueue: false,
      retries: 0,
      timeout: DEFAULT_FAST_TIMEOUT_MS * 4,
    });
    return { status: res.status };
  });
}

interface RequestLog {
  timestamp: string;
  method: string;
  path: string;
  status: number;
  duration: number;
  error: string | undefined;
}

const requestLogs: RequestLog[] = [];
const MAX_LOGS = 50;

// Simple in-memory cache
export const apiCache = new Map<string, { data: unknown; timestamp: number; ttl: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes default TTL

function getResponseError(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const record = payload as Record<string, unknown>;
  const error = record['error'];
  if (typeof error === 'string' && error.trim()) {
    return error;
  }

  const message = record['message'];
  if (typeof message === 'string' && message.trim()) {
    return message;
  }

  return null;
}

function logRequest(log: RequestLog) {
  requestLogs.push(log);
  if (requestLogs.length > MAX_LOGS) {
    requestLogs.shift();
  }
}

export function getRequestLogs(): RequestLog[] {
  return [...requestLogs];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function requestWithTimeout(
  url: string,
  options: RequestInit,
  timeout: number
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response;
  } catch (error) {
    clearTimeout(timeoutId);
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`Request timeout after ${timeout}ms`);
    }
    throw error;
  }
}

export async function request<T = unknown>(
  method: string,
  path: string,
  body?: unknown,
  reqOptions?: RequestOptions
): Promise<ApiResponse<T>> {
  const startTime = Date.now();
  const timeout = reqOptions?.timeout ?? (reqOptions?.fastFail ? DEFAULT_FAST_TIMEOUT_MS : 30000);
  const maxRetries = reqOptions?.retries ?? (reqOptions?.offlineQueue ? 0 : 2);
  const isMutation = method !== 'GET' && method !== 'HEAD';
  const idempotencyKey =
    reqOptions?.idempotencyKey ??
    (reqOptions?.offlineQueue && isMutation ? generateIdempotencyKey() : undefined);
  let lastError: Error | null = null;

  const enqueueOffline = (): ApiResponse<T> | null => {
    if (!reqOptions?.offlineQueue || !isMutation || !idempotencyKey) {
      return null;
    }
    offlineOutbox.enqueue({
      idempotencyKey,
      method,
      path,
      body,
      tenantId: reqOptions.tenantId,
    });
    return {
      data: null,
      error: 'queued_offline',
      status: 202,
      queued: true,
      idempotencyKey,
    };
  };

  if (reqOptions?.offlineQueue && !apiCircuitBreaker.canRequest()) {
    const queued = enqueueOffline();
    if (queued) return queued;
    return {
      data: null,
      error: 'circuit_open',
      status: 503,
    };
  }

  // Check cache for GET requests
  if (method === 'GET' && reqOptions?.cache !== false) {
    const cacheKey = `${method}:${path}:${JSON.stringify(reqOptions?.queryParams || {})}`;
    const cached = apiCache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < (reqOptions?.cacheTTL || CACHE_TTL)) {
      console.log(`[API] Cache hit for ${path}`);
      return {
        data: cached.data as T,
        error: null,
        status: 200,
      };
    }
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const headers = await getAuthHeaders();
      if (reqOptions?.tenantId) {
        headers['X-Tenant-ID'] = reqOptions.tenantId;
      }
      if (idempotencyKey) {
        headers['Idempotency-Key'] = idempotencyKey;
      }

      // Build URL with query params
      let url = buildApiUrl(path);
      if (reqOptions?.queryParams) {
        const params = new URLSearchParams();
        Object.entries(reqOptions.queryParams).forEach(([key, value]) => {
          params.append(key, String(value));
        });
        const queryString = params.toString();
        if (queryString) {
          url += `?${queryString}`;
        }
      }

      const fetchOptions: RequestInit = {
        method,
        headers,
        // Envía la httpOnly session cookie al backend
        credentials: 'include',
      };

      if (body && method !== 'GET') {
        fetchOptions.body = JSON.stringify(body);
      }

      const response = await requestWithTimeout(url, fetchOptions, timeout);
      const duration = Date.now() - startTime;

      // Handle 401 - try to refresh token and retry once
      if (response.status === 401 && !reqOptions?.skipAuthRefresh && attempt === 0) {
        console.log('[API] 401 received, attempting token refresh...');
        const refreshed = await refreshAuthToken();
        if (refreshed) {
          // Retry with new token
          continue;
        }
      }

      let json: unknown;
      try {
        json = await response.json();
      } catch {
        json = null;
      }

      const logEntry: RequestLog = {
        timestamp: new Date().toISOString(),
        method,
        path,
        status: response.status,
        duration,
        error: !response.ok ? getResponseError(json) || 'Request failed' : undefined,
      };
      logRequest(logEntry);

      // Track circuit breaker health
      if (response.status >= 500) {
        apiCircuitBreaker.recordFailure();
      } else {
        apiCircuitBreaker.recordSuccess();
      }

      // Retry on 5xx errors with exponential backoff
      if (!response.ok && response.status >= 500 && attempt < maxRetries) {
        const backoffMs = Math.min(1000 * Math.pow(2, attempt), 5000);
        console.log(
          `[API] ${response.status} error, retrying in ${backoffMs}ms (attempt ${attempt + 1}/${maxRetries})`
        );
        await sleep(backoffMs);
        continue;
      }

      if (!response.ok && response.status >= 500) {
        const queued = enqueueOffline();
        if (queued) return queued;
      }

      // Store successful GET requests in cache
      if (method === 'GET' && response.ok && reqOptions?.cache !== false) {
        const cacheKey = `${method}:${path}:${JSON.stringify(reqOptions?.queryParams || {})}`;
        apiCache.set(cacheKey, {
          data: json as T,
          timestamp: Date.now(),
          ttl: reqOptions?.cacheTTL || CACHE_TTL,
        });
      }

      return {
        data: json as T,
        error: response.ok ? null : getResponseError(json) || 'Request failed',
        status: response.status,
      };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error('Unknown error');
      apiCircuitBreaker.recordFailure();

      // Retry on network errors with exponential backoff
      if (attempt < maxRetries) {
        const backoffMs = Math.min(1000 * Math.pow(2, attempt), 5000);
        console.log(
          `[API] Network error, retrying in ${backoffMs}ms (attempt ${attempt + 1}/${maxRetries})`,
          lastError.message
        );
        await sleep(backoffMs);
        continue;
      }
    }
  }

  const queued = enqueueOffline();
  if (queued) return queued;

  // All retries exhausted
  const duration = Date.now() - startTime;
  logRequest({
    timestamp: new Date().toISOString(),
    method,
    path,
    status: 0,
    duration,
    error: lastError?.message || 'Request failed after retries',
  });

  return {
    data: null,
    error: lastError?.message || 'Request failed after retries',
    status: 0,
  };
}

// ─── Auth API ───────────────────────────────────────────────────────────────

export interface BackendAuthPayload {
  message: string;
  userId: string;
  email: string;
  displayName?: string;
  token?: string | null;
  refreshToken?: string | null;
  expiresAt?: string | null;
}

export const authApi = {
  register: (email: string, password: string, displayName?: string) =>
    request<BackendAuthPayload>('POST', '/api/auth/register', {
      email,
      password,
      displayName,
    }),

  login: (email: string, password: string) =>
    request<BackendAuthPayload>('POST', '/api/auth/login', {
      email,
      password,
    }),

  me: () => request<{ user: any }>('GET', '/api/auth/me'),

  logout: () => request<{ message: string }>('POST', '/api/auth/logout'),

  refresh: () => request<{ session: any }>('POST', '/api/auth/refresh'),
};

// ─── Organizations API ──────────────────────────────────────────────────────

export const organizationsApi = {
  list: () => request<{ organizations: Organization[] }>('GET', '/api/organizations'),

  get: (id: string) => request<{ organization: Organization }>('GET', `/api/organizations/${id}`),

  create: (data: {
    name: string;
    slug?: string;
    plan_tier?: string;
    industry?: string;
    size?: number;
    country?: string;
    timezone?: string;
    settings?: Record<string, unknown>;
  }) => request<{ organization: Organization }>('POST', '/api/organizations', data),

  update: (id: string, data: Partial<Organization>) =>
    request<{ organization: Organization }>('PUT', `/api/organizations/${id}`, data),

  delete: (id: string) => request<{ message: string }>('DELETE', `/api/organizations/${id}`),

  getMetrics: (id: string, from?: string, to?: string) =>
    request<{ metrics: any[] }>(
      'GET',
      `/api/organizations/${id}/metrics${from || to ? `?${new URLSearchParams({ from: from || '', to: to || '' }).toString()}` : ''}`
    ),

  getEsgReport: (id: string, period?: string) =>
    request<{ report: any }>(
      'GET',
      `/api/organizations/${id}/esg-report${period ? `?period=${period}` : ''}`
    ),

  inviteMember: (id: string, email: string, role: string) =>
    request<{ member: any }>('POST', `/api/organizations/${id}/members`, { email, role }),

  updateMemberRole: (id: string, userId: string, role: string) =>
    request<{ member: any }>('PUT', `/api/organizations/${id}/members/${userId}`, { role }),

  removeMember: (id: string, userId: string) =>
    request<{ message: string }>('DELETE', `/api/organizations/${id}/members/${userId}`),
};

// ─── Devices API ────────────────────────────────────────────────────────────

export const devicesApi = {
  list: () => request<{ devices: Device[] }>('GET', '/api/devices'),

  get: (id: string) => request<{ device: Device }>('GET', `/api/devices/${id}`),

  register: (data: { deviceId: string; deviceName?: string; deviceType?: string }) =>
    request<{ device: Device }>('POST', '/api/devices/register', data),

  update: (id: string, data: Partial<Device>) =>
    request<{ device: Device }>('PUT', `/api/devices/${id}`, data),

  pause: (id: string) =>
    request<{ device: Device; message: string; swarm_decisions?: SwarmDecision[] }>(
      'POST',
      `/api/devices/${id}/pause`
    ),

  resume: (id: string) =>
    request<{ device: Device; message: string; swarm_decisions?: SwarmDecision[] }>(
      'POST',
      `/api/devices/${id}/resume`
    ),

  unregister: (id: string) => request<{ message: string }>('DELETE', `/api/devices/${id}`),

  enforcementStatus: (id: string) =>
    request<DeviceEnforcementStatus>('GET', `/api/devices/${id}/enforcement-status`),
};

// ─── Child Devices API (for enforcement on minors' devices) ─────────────────────

export const childDevicesApi = {
  list: () => request<{ devices: ChildDevice[]; total: number }>('GET', '/api/child-devices/list'),

  get: (id: string) => request<{ device: ChildDevice }>('GET', `/api/child-devices/${id}`),

  linkByCode: (registrationCode: string) =>
    request<{ device: ChildDevice; message: string }>('POST', '/api/child-devices/link-by-code', {
      registration_code: registrationCode,
    }),

  link: (id: string, registrationCode: string) =>
    request<{ device: ChildDevice; message: string }>('POST', `/api/child-devices/${id}/link`, {
      registration_code: registrationCode,
    }),

  pause: (id: string) =>
    request<{ device: ChildDevice; message: string }>('POST', `/api/child-devices/${id}/pause`),

  resume: (id: string) =>
    request<{ device: ChildDevice; message: string }>('POST', `/api/child-devices/${id}/resume`),

  delete: (id: string) => request<{ message: string }>('DELETE', `/api/child-devices/${id}`),

  getScreenTime: (id: string, date?: string) =>
    request<{
      device_id: string;
      date: string;
      total_minutes: number;
      session_count: number;
      daily_limit_minutes: number | null;
      limit_exceeded: boolean;
      sessions: any[];
    }>(
      'GET',
      `/api/child-devices/${id}/screen-time`,
      undefined,
      date ? { queryParams: { date } } : undefined
    ),

  addExtraTime: (id: string) =>
    request<{
      device_id: string;
      extra_minutes: number;
      new_daily_limit: number;
      message: string;
    }>('POST', `/api/child-devices/${id}/add-extra-time`),

  enqueueCommand: (
    deviceId: string,
    type: 'pause' | 'resume' | 'set_curfew' | 'unlock',
    params: Record<string, unknown> = {}
  ) =>
    request<{ command: DeviceCommand }>('POST', `/api/child-devices/${deviceId}/commands`, {
      type,
      params,
    }),

  listCommands: (deviceId: string, limit = 10) =>
    request<{
      device_id: string;
      device_name: string;
      enforcement_status: string;
      last_seen_at: string | null;
      commands: DeviceCommand[];
    }>('GET', `/api/child-devices/${deviceId}/commands?limit=${limit}`),
};

// ─── Swarm API ──────────────────────────────────────────────────────────────

export const swarmApi = {
  getDecisions: (tenantId?: string) =>
    request<{ tenant_id: string; decisions: SwarmDecision[] }>(
      'GET',
      '/api/swarm/decisions',
      undefined,
      tenantId ? { tenantId } : undefined
    ),

  getHistory: (tenantId?: string, limit: number = 50, offset: number = 0) =>
    request<{
      tenant_id: string;
      total: number;
      limit: number;
      offset: number;
      decisions: SwarmDecision[];
    }>(
      'GET',
      `/api/swarm/decisions/history?limit=${limit}&offset=${offset}`,
      undefined,
      tenantId ? { tenantId } : undefined
    ),

  getAutonomy: (tenantId?: string) =>
    request<{ tenant_id: string; level: SwarmAutonomyLevel; description?: string }>(
      'GET',
      '/api/swarm/autonomy',
      undefined,
      tenantId ? { tenantId } : undefined
    ),

  approveDecision: (decisionId: string, tenantId?: string) =>
    request<{ status: string; decision_id: string; was_executed?: boolean }>(
      'POST',
      `/api/swarm/decisions/${decisionId}/approve`,
      undefined,
      tenantId ? { tenantId } : undefined
    ),

  submitFeedback: (decisionId: string, rating: number, tenantId?: string, comment?: string) =>
    request<{ status: string; decision_id: string; rating: number }>(
      'POST',
      `/api/swarm/decisions/${decisionId}/feedback`,
      { rating, comment },
      tenantId ? { tenantId } : undefined
    ),

  dispatch: (
    event: {
      event_type: string;
      user_id?: string;
      device_id?: string;
      action?: string;
    },
    tenantId?: string
  ) =>
    request<{ decisions?: SwarmDecision[] }>(
      'POST',
      '/api/swarm/dispatch',
      event,
      tenantId ? { tenantId } : undefined
    ),
};

// ─── Health Check ───────────────────────────────────────────────────────────

export const healthApi = {
  check: () => request<{ status: string; services: any }>('GET', '/api/health'),
  metrics: () =>
    request<{ timestamp: string; rust_sidecar: any; node: any }>('GET', '/api/metrics'),
};

// ─── Context Detection & RAG API ─────────────────────────────────────────────

export interface ContextDetectionRequest {
  description: string;
  metadata: Record<string, unknown>;
}

export interface ContextDetectionResponse {
  context_type: string;
  context_name: string;
  requires_b2b_contact: boolean;
  dashboard_config: {
    context_type: string;
    available_features: string[];
    pricing_model: {
      model_type: string;
      base_price: number;
      device_price: number;
      billing_cycle: string;
      max_devices_included: number;
    };
    kpi_categories: string[];
    theme: string;
  };
}

export interface PricingRequest {
  context_type: string;
  device_count: number;
  organization_size?: string;
}

export interface PricingResponse {
  context_type: string;
  device_count: number;
  setup_fee: number;
  monthly_device_cost: number;
  monthly_total_cost: number;
  annual_total_cost: number;
  billing_cycle: string;
  summary: string;
}

export interface RAGQueryRequest {
  query: string;
  context_type?: string;
  max_results?: number;
}

export interface RAGQueryResponse {
  query: string;
  context: string;
  documents: Array<{
    id: string;
    title: string;
    content: string;
    category: string;
    relevance_score: number;
  }>;
  insights: string;
}

export const contextApi = {
  // detect/getPricing eliminados: ningún consumidor los llamaba y pegaban a
  // endpoints inexistentes. La detección de contexto real es getDashboardConfig.
  getDashboardConfig: (contextType: string) =>
    request<ContextDetectionResponse['dashboard_config']>(
      'GET',
      `/api/context/dashboard/${contextType}`
    ),

  ragQuery: (data: RAGQueryRequest) =>
    request<RAGQueryResponse>('POST', '/api/context/rag-query', data),
};

// ─── Simulator API ──────────────────────────────────────────────────────────

export const simulatorApi = {
  getState: () => request<{ state: any }>('GET', '/api/simulator/state'),
  updateState: (updates: any) => request<{ state: any }>('PUT', '/api/simulator/state', updates),
  initialize: () =>
    request<{ message: string; state: any }>('POST', '/api/simulator/state/initialize'),

  getMembers: () => request<{ members: any[] }>('GET', '/api/simulator/members'),
  updateMember: (id: string, updates: any) =>
    request<{ member: any }>('PUT', `/api/simulator/members/${id}`, updates),

  getTransactions: (limit?: number) =>
    request<{ transactions: any[] }>('GET', `/api/simulator/transactions?limit=${limit || 50}`),

  getChallenges: () => request<{ challenges: any[] }>('GET', '/api/simulator/challenges'),
  createChallenge: (data: {
    title: string;
    description?: string;
    xp_reward?: number;
    duration_days?: number;
    category?: string;
  }) => request<{ challenge: any }>('POST', '/api/simulator/challenges', data),
  updateChallenge: (id: string, updates: any) =>
    request<{ challenge: any }>('PUT', `/api/simulator/challenges/${id}`, updates),
  deleteChallenge: (id: string) =>
    request<{ message: string }>('DELETE', `/api/simulator/challenges/${id}`),

  getHabits: () => request<{ habits: any[] }>('GET', '/api/simulator/habits'),
  claimHabit: (id: string) => request<{ habit: any }>('POST', `/api/simulator/habits/${id}/claim`),
  resetHabits: () => request<{ message: string }>('POST', '/api/simulator/habits/reset'),

  getRewards: () => request<{ rewards: any[] }>('GET', '/api/simulator/rewards'),
  createReward: (title: string, cost: number) =>
    request<{ reward: any }>('POST', '/api/simulator/rewards', { title, cost }),
  approveReward: (id: string) =>
    request<{ reward: any }>('POST', `/api/simulator/rewards/${id}/approve`),

  getMessages: () => request<{ messages: any[] }>('GET', '/api/simulator/messages'),
  createMessage: (data: {
    sender_role: 'padre' | 'hijo';
    title: string;
    text: string;
    badge?: string;
    coin_bonus?: number;
  }) => request<{ message: any }>('POST', '/api/simulator/messages', data),
  claimMessageCoins: (id: string) =>
    request<{ message: any }>('POST', `/api/simulator/messages/${id}/claim`),

  getQuests: () => request<{ quests: any[] }>('GET', '/api/simulator/quests'),
  updateQuest: (id: string, updates: any) =>
    request<{ quest: any }>('PUT', `/api/simulator/quests/${id}`, updates),
  completeQuest: (id: string, xp_reward?: number, coins_reward?: number) =>
    request<{ quest: any }>('POST', `/api/simulator/quests/${id}/complete`, {
      xp_reward,
      coins_reward,
    }),

  getMedals: () => request<{ medals: any[] }>('GET', '/api/simulator/medals'),
  claimMedal: (id: string) => request<{ medal: any }>('POST', `/api/simulator/medals/${id}/claim`),
  progressMedal: (id: string) =>
    request<{ medal: any }>('POST', `/api/simulator/medals/${id}/progress`),
  replyToMessage: (id: string, reply: string) =>
    request<{ message: any }>('POST', `/api/simulator/messages/${id}/reply`, { reply }),
};

// ─── Gamification API ───────────────────────────────────────────────────────

export const gamificationApi = {
  getState: (_deviceId?: string) => request<{ state: any }>('GET', '/api/simulator/state'),

  getRules: () => request<{ rules: any }>('GET', '/api/gamification/rules'),

  getLeaderboard: () => request<{ leaderboard: any[] }>('GET', '/api/gamification/leaderboard'),

  reportEvent: (data: {
    device_id: string;
    event_type:
      | 'screen_time_respected'
      | 'curfew_complied'
      | 'healthy_break_taken'
      | 'content_filtered'
      | 'positive_behavior';
    timestamp: string;
    data?: Record<string, any>;
  }) =>
    request<{
      success: boolean;
      reward_applied: boolean;
      xp_rewarded?: number;
      coins_rewarded?: number;
    }>('POST', '/api/gamification/events', data),

  getDeviceData: (deviceId: string) =>
    request<{ data: any }>('GET', `/api/gamification/device/${deviceId}`),

  claimMessage: (id: string) =>
    request<{ message: any }>('POST', `/api/simulator/messages/${id}/claim`),
  replyToMessage: (id: string, reply: string) =>
    request<{ message: any }>('POST', `/api/simulator/messages/${id}/reply`, { reply }),

  getQuests: () => request<{ quests: any[] }>('GET', '/api/simulator/quests'),
  updateQuest: (id: string, updates: any) =>
    request<{ quest: any }>('PUT', `/api/simulator/quests/${id}`, updates),
  completeQuest: (id: string, xp_reward?: number, coins_reward?: number) =>
    request<{ quest: any }>('POST', `/api/simulator/quests/${id}/complete`, {
      xp_reward,
      coins_reward,
    }),

  getMedals: () => request<{ medals: any[] }>('GET', '/api/simulator/medals'),
  progressMedal: (id: string) =>
    request<{ medal: any }>('POST', `/api/simulator/medals/${id}/progress`),
  claimMedal: (id: string) => request<{ medal: any }>('POST', `/api/simulator/medals/${id}/claim`),
};

// ─── Payments API (Mercado Pago) ──────────────────────────────────────────

export const paymentsApi = {
  getConfig: () =>
    request<{
      configured: boolean;
      publicKey: string;
      tiers: Array<{
        minSeats: number;
        maxSeats: number | null;
        usdMonthlyPerSeat: number;
        discountPct: number;
        name: string;
      }>;
      supportedCurrencies: string[];
      supportedSegments: string[];
    }>('GET', '/api/payments/config'),

  createSubscriptionPlan: (data: {
    reason: string;
    payerEmail: string;
    seats: number;
    amountPerSeat: number;
    totalAmount: number;
    currency: string;
    billingCycle: 'monthly' | 'annual';
    clientName: string;
    segment: AppSegmentType;
    taxId?: string;
  }) =>
    request<{ success: boolean; plan: any; pricing: any }>(
      'POST',
      '/api/payments/subscription-plan',
      data
    ),

  createCheckout: (data: {
    items: Array<{ title: string; quantity: number; unitPrice: number; currencyId: string }>;
    payerEmail: string;
    externalReference?: string;
  }) => request<{ success: boolean; preference: any }>('POST', '/api/payments/checkout', data),

  getSubscriptionStatus: (externalReference?: string) =>
    request<{ exists: boolean; subscription: any }>(
      'GET',
      '/api/payments/subscription/status',
      undefined,
      {
        ...(externalReference ? { queryParams: { external_reference: externalReference } } : {}),
      }
    ),

  createFamilySubscription: (data: {
    payerEmail: string;
    billingCycle: 'monthly' | 'annual';
    totalAmount: number;
    currency: string;
    externalReference?: string;
  }) =>
    request<{ success: boolean; plan: any; pricing: any }>(
      'POST',
      '/api/payments/family-subscription',
      data
    ),

  createFamilySubscriptionWithCardToken: (data: {
    payerEmail: string;
    billingCycle: 'monthly' | 'annual';
    currency: string;
    externalReference?: string;
    cardTokenId: string;
  }) =>
    request<{ success: boolean; plan: any; pricing: any }>(
      'POST',
      '/api/payments/family-subscription-with-card',
      data
    ),
};

// ─── Stripe API (International / USD) ──────────────────────────────────────
// ELIMINADO: ByeBut no usa Stripe. Los pagos son Mercado Pago / Pix / Solana Pay.

// ─── White Label API ─────────────────────────────────────────────────────────

export const whiteLabelApi = {
  getConfig: (tenantId: string) =>
    request<{ exists: boolean; config: any }>('GET', '/api/white-label/config', undefined, {
      tenantId,
    }),

  createConfig: (data: Record<string, unknown>, tenantId: string) =>
    request<{ success: boolean; config: any }>('POST', '/api/white-label/config', data, {
      tenantId,
    }),

  updateConfig: (data: Record<string, unknown>, tenantId: string) =>
    request<{ success: boolean; config: any }>('PUT', '/api/white-label/config', data, {
      tenantId,
    }),

  lookupByDomain: (host: string) =>
    request<{ found: boolean; brand: any }>(
      'GET',
      `/api/white-label/config/domain?host=${encodeURIComponent(host)}`
    ),
};

// ─── Analytics API ────────────────────────────────────────────────────────────

export const analyticsApi = {
  getConversionMetrics: () =>
    request<{ funnel: any; byProvider: any }>('GET', '/api/analytics/conversion'),
};

// ─── Consent API (GDPR Compliance) ────────────────────────────────────────

export interface ConsentRecord {
  id: string;
  consentType: string;
  label: string;
  documentVersion: string;
  acceptedAt: string;
  revokedAt?: string;
  additionalMetadata?: Record<string, any>;
}

export interface ConsentStatusResponse {
  consents: {
    active: ConsentRecord[];
    history: ConsentRecord[];
    summary: {
      totalActive: number;
      totalHistorical: number;
      allAccepted: boolean;
    };
  };
}

export const consentApi = {
  status: () => request<ConsentStatusResponse>('GET', '/api/consent/status'),

  accept: (
    consentType: string,
    documentVersion: string,
    additionalMetadata?: Record<string, any>
  ) =>
    request<{ message: string; consent: ConsentRecord }>('POST', '/api/consent/accept', {
      consentType,
      documentVersion,
      additionalMetadata,
    }),

  revoke: (consentType: string) =>
    request<{ message: string; consent: ConsentRecord }>('POST', '/api/consent/revoke', {
      consentType,
    }),

  oppose: (consentType: string, reason?: string) =>
    request<{ message: string; consent: ConsentRecord }>('POST', '/api/consent/oppose', {
      consentType,
      reason,
    }),
};

export const parentalConsentApi = {
  request: (
    parentEmail: string,
    parentName: string,
    consentMethod: 'email_verification' = 'email_verification'
  ) =>
    request<{ message: string; consent: { id: string; status: string } }>(
      'POST',
      '/api/v1/age-verification/parental-consent/request',
      { parentEmail, parentName, consentMethod }
    ),
};

// ─── Carbon Credentials API ───────────────────────────────────────────────────

export interface CarbonCredentials {
  id: string;
  organization_id: string;
  total_credits: number;
  available_credits: number;
  verified_credits: number;
  co2_avoided_kg: number;
  certification_level: 'bronze' | 'silver' | 'gold' | 'platinum';
  last_verified_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CarbonTransaction {
  id: string;
  organization_id: string;
  type: 'earned' | 'spent' | 'transferred';
  amount: number;
  co2_avoided_kg?: number;
  source?: string;
  verification_data?: Record<string, any>;
  status: 'pending' | 'verified' | 'rejected';
  created_at: string;
}

export interface CarbonReport {
  period: string;
  start_date: string;
  end_date: string;
  credentials: CarbonCredentials | null;
  period_stats: {
    credits_earned: number;
    co2_avoided_kg: number;
    transaction_count: number;
  };
  total_stats: {
    total_credits: number;
    available_credits: number;
    verified_credits: number;
    total_co2_avoided_kg: number;
  };
}

export const carbonApi = {
  getCredentials: () =>
    request<{ credentials: CarbonCredentials }>('GET', '/api/carbon/credentials'),

  createCredits: (data: {
    co2_avoided_kg: number;
    source?: string;
    verification_data?: Record<string, any>;
  }) =>
    request<{ transaction: CarbonTransaction; credits_earned: number }>(
      'POST',
      '/api/carbon/credits',
      data
    ),

  getTransactions: (params?: { limit?: number; offset?: number; type?: string }) =>
    request<{ transactions: CarbonTransaction[] }>(
      'GET',
      `/api/carbon/transactions${params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : ''}`
    ),

  getReport: (period: '7d' | '30d' | '90d' = '30d') =>
    request<{ report: CarbonReport }>('GET', `/api/carbon/report?period=${period}`),

  verify: (data: { organization_id: string; verification_code: string }) =>
    request<{ verified: boolean; verified_at: string; credits_verified: number }>(
      'POST',
      '/api/carbon/verify',
      data
    ),
};

// ─── Me API (GDPR Data Portability & Deletion) ────────────────────────────

export interface DeletionRequest {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'rejected';
  requestedAt: string;
  effectiveDeletionAt?: string;
  processedAt?: string;
  daysRemaining?: number;
  gracePeriodDays?: number;
  note?: string;
}

export const meApi = {
  export: () => request<Record<string, any>>('GET', '/api/me/export'),

  requestDeletion: (reason?: string) =>
    request<{ message: string; deletionRequest: DeletionRequest }>(
      'POST',
      '/api/me/request-deletion',
      {
        reason,
      }
    ),

  deletionStatus: () =>
    request<{ hasActiveRequest: boolean; deletionRequest: DeletionRequest | null }>(
      'GET',
      '/api/me/deletion-status'
    ),

  cancelDeletion: () => request<{ message: string }>('POST', '/api/me/cancel-deletion'),
};

// ─── Screen Time API ───────────────────────────────────────────────────────────

export interface ScreenTimeSession {
  id: string;
  child_device_id: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  active_window?: string;
  app_name?: string;
  created_at: string;
}

export interface ScreenTimeToday {
  date: string;
  total_minutes: number;
  session_count: number;
  daily_limit_minutes: number | null;
  limit_exceeded: boolean;
  sessions: ScreenTimeSession[];
}

export interface ScreenTimeHistory {
  device_id: string;
  period: {
    start_date: string;
    end_date: string;
    days: number;
  };
  statistics: {
    total_minutes: number;
    avg_minutes_per_day: number;
    limit_exceeded_days: number;
    total_sessions: number;
  };
  daily_data: Array<{
    id: string;
    child_device_id: string;
    date: string;
    total_minutes: number;
    session_count: number;
    daily_limit_minutes: number | null;
    limit_exceeded: boolean;
    created_at: string;
    updated_at: string;
  }>;
}

export const screenTimeApi = {
  reportSession: (
    deviceId: string,
    session: {
      start_time: string;
      end_time: string;
      duration_minutes: number;
      active_window?: string;
      app_name?: string;
    }
  ) =>
    request<{ success: boolean; session_id: string; message: string }>(
      'POST',
      '/api/screen-time/session',
      {
        device_id: deviceId,
        ...session,
      }
    ),

  getToday: (deviceId: string) =>
    request<ScreenTimeToday>('GET', `/api/screen-time/${deviceId}/today`),

  getHistory: (deviceId: string, days: number = 7) =>
    request<ScreenTimeHistory>('GET', `/api/screen-time/${deviceId}/history?days=${days}`),

  getSummary: (deviceId: string, date?: string) =>
    request<ScreenTimeToday>(
      'GET',
      `/api/screen-time/${deviceId}/summary${date ? `?date=${date}` : ''}`
    ),
};

// ─── Schools API ───────────────────────────────────────────────────────────────

export interface SchoolInstitution {
  id: string;
  name: string;
  studentCount: number;
  country: string;
  plan: string;
}

export interface SchoolClassroom {
  id: string;
  name: string;
  teacherName: string;
  activeSession: boolean;
  sessionStartedAt: string | null;
  devicesOnline: number;
  devicesTotal: number;
}

export interface SchoolWeeklyReport {
  totalSessions: number;
  totalMinutes: number;
  totalDevices: number;
  period: {
    from: string;
    to: string;
  };
}

export interface SchoolDashboard {
  institution: SchoolInstitution;
  classrooms: SchoolClassroom[];
  weeklyReport: SchoolWeeklyReport;
  pendingAlerts: number;
}

export const schoolsApi = {
  getDashboard: (institutionId: string) =>
    request<SchoolDashboard>('GET', `/api/schools/institutions/${institutionId}/dashboard`),

  createInstitution: (data: {
    name: string;
    country: string;
    studentCount?: number;
    plan?: string;
    contactEmail: string;
    contactPhone?: string;
  }) => request<{ institution: SchoolInstitution }>('POST', '/api/schools/institutions', data),

  createClassroom: (data: {
    institutionId: string;
    name: string;
    grade?: string;
    subject?: string;
  }) => request<{ classroom: SchoolClassroom }>('POST', '/api/schools/classrooms', data),
};

// ─── Enterprise Metrics API ─────────────────────────────────────────────────────

export interface EnterpriseWellbeingMetrics {
  organization_id: string;
  activeFocusHours: number;
  ergonomicPausasCompleted: number;
  avgWellbeingScore: number;
  totalEmployees: number;
  burnoutReductionRate: number;
  historicalData: any[];
}

export interface EnterpriseBurnoutRisk {
  organization_id: string;
  burnoutRisk: number;
  riskLevel: 'low' | 'medium' | 'high';
  avgStressLevel: number;
  avgSleepScore: number;
  avgWorkload: number;
  recommendations: string[];
  historicalData: any[];
}

export interface EnterpriseESG {
  organization_id: string;
  eScore: number;
  sScore: number;
  gScore: number;
  overallScore: number;
  carbonCredits: number;
  co2Avoided: number;
  lastReportDate: string | null;
  historicalData: any[];
}

export interface EnterpriseCompliance {
  organization_id: string;
  complianceIndex: number;
  dataRetentionCompliance: boolean;
  securityScore: number;
  privacyScore: number;
  lastAuditDate: string | null;
  openIssues: number;
  resolvedIssues: number;
}

export const enterpriseMetricsApi = {
  getWellbeing: (organizationId: string) =>
    request<EnterpriseWellbeingMetrics>(
      'GET',
      `/api/enterprise-metrics/${organizationId}/wellbeing`
    ),

  getBurnoutRisk: (organizationId: string) =>
    request<EnterpriseBurnoutRisk>('GET', `/api/enterprise-metrics/${organizationId}/burnout`),

  getESG: (organizationId: string) =>
    request<EnterpriseESG>('GET', `/api/enterprise-metrics/${organizationId}/esg`),

  getCompliance: (organizationId: string) =>
    request<EnterpriseCompliance>('GET', `/api/enterprise-metrics/${organizationId}/compliance`),
};

// ─── Downloads API ─────────────────────────────────────────────────────────────

export const downloadsApi = {
  getAvailable: () =>
    request<{
      success: boolean;
      data: {
        version: string;
        released_at: string;
        platforms: Record<string, any>;
      };
    }>('GET', '/api/downloads/info'),
};

export default {
  auth: authApi,
  organizations: organizationsApi,
  devices: devicesApi,
  childDevices: childDevicesApi,
  swarm: swarmApi,
  health: healthApi,
  simulator: simulatorApi,
  gamification: gamificationApi,
  payments: paymentsApi,
  whiteLabel: whiteLabelApi,
  analytics: analyticsApi,
  consent: consentApi,
  me: meApi,
  carbon: carbonApi,
  screenTime: screenTimeApi,
  schools: schoolsApi,
  enterpriseMetrics: enterpriseMetricsApi,
  downloads: downloadsApi,
};
