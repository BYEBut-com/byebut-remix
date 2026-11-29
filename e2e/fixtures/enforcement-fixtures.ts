/**
 * E2E Backend Fixtures — ByeBut Remix
 *
 * Helpers contra la API REAL del backend Express (:3102 por defecto).
 *
 * Flujo canónico verificado contra el código (server/routes/*):
 *   1. POST /api/auth/register            → parent JWT (Supabase session token)
 *   2. POST /api/v1/consent/accept        → consentimientos requeridos para
 *      storage cloud/hybrid (privacy_policy, terms_of_service,
 *      parental_consent, data_sharing)
 *   3. POST /api/v1/devices/enrollment/start  → enrollment token + manual_code
 *   4. POST /api/v1/devices/enrollment/claim  → device JWT (sin auth, lo usa el agente)
 *   5. GET  /api/child-devices/list       → vista child_devices (parent JWT)
 *   6. POST /api/child-devices/:id/pause|resume → enforcement_status
 *   7. DELETE /api/child-devices/:id      → soft delete (is_active=false)
 *
 * NOTA: el flujo legacy `POST /api/child-devices/register` está deprecado
 * (responde 410) y `link-by-code` solo funciona con devices que tengan
 * `registration_code` en devices_unified — ningún endpoint público vigente
 * lo escribe, por eso los tests de link-by-code validan el camino de error.
 */

import { APIRequestContext } from '@playwright/test';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

export const API_BASE_URL =
  process.env.E2E_BACKEND_URL || process.env.API_BASE_URL || 'http://localhost:3102';
export const FRONTEND_URL =
  process.env.E2E_FRONTEND_URL || process.env.FRONTEND_URL || 'http://localhost:3100';

let counter = 0;
/** Id único por corrida para no chocar con datos de tests anteriores. */
export function uniqueId(prefix = 'e2e'): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}`;
}

export interface RegisteredUser {
  email: string;
  password: string;
  token: string;
  userId?: string;
}

/** Registro real: POST /api/auth/register devuelve { token, userId, ... }. */
export async function registerUser(
  request: APIRequestContext,
  overrides: { email?: string; password?: string; displayName?: string } = {}
): Promise<RegisteredUser> {
  const email = overrides.email || `${uniqueId('e2e-user')}@byebut-test.com`;
  const password = overrides.password || 'E2eTest123!';

  const response = await request.post(`${API_BASE_URL}/api/auth/register`, {
    data: {
      email,
      password,
      display_name: overrides.displayName || 'E2E Test User',
    },
  });

  if (!response.ok()) {
    throw new Error(`registerUser failed: ${response.status()} ${await response.text()}`);
  }

  const data = await response.json();
  return {
    email,
    password,
    token: data.token || data.access_token || data.session?.access_token,
    userId: data.userId || data.user?.id,
  };
}

/** Login real: POST /api/auth/login. Ojo: hay rate limit en /api/auth/*. */
export async function loginUser(
  request: APIRequestContext,
  email: string,
  password: string
): Promise<string> {
  const response = await request.post(`${API_BASE_URL}/api/auth/login`, {
    data: { email, password },
  });

  if (!response.ok()) {
    throw new Error(`loginUser failed: ${response.status()} ${await response.text()}`);
  }

  const data = await response.json();
  const token = data.token || data.access_token || data.session?.access_token;
  if (!token) throw new Error('loginUser: no token in response');
  return token;
}

const REQUIRED_CONSENTS = [
  'privacy_policy',
  'terms_of_service',
  'parental_consent',
  'data_sharing',
] as const;

/**
 * Acepta los consentimientos que /api/v1/devices/register exige para
 * storage cloud/hybrid (error CONSENT_REQUIRED si faltan).
 */
export async function acceptRequiredConsents(
  request: APIRequestContext,
  parentToken: string
): Promise<void> {
  for (const consentType of REQUIRED_CONSENTS) {
    const res = await request.post(`${API_BASE_URL}/api/v1/consent/accept`, {
      headers: { Authorization: `Bearer ${parentToken}` },
      data: { consentType, documentVersion: '1.0' },
    });
    // Idempotente: si ya estaba aceptado el endpoint responde OK igual.
    if (!res.ok()) {
      console.warn(`[fixtures] consent ${consentType} -> ${res.status()}`);
    }
  }
}

/** Registro directo de device (padre autenticado). Requiere consentimientos. */
export async function registerDevice(
  request: APIRequestContext,
  parentToken: string,
  deviceId: string,
  deviceType: 'laptop' | 'tv' | 'tablet' | 'phone' | 'other' = 'laptop',
  deviceName?: string
) {
  const response = await request.post(`${API_BASE_URL}/api/v1/devices/register`, {
    headers: { Authorization: `Bearer ${parentToken}` },
    data: { device_id: deviceId, device_type: deviceType, device_name: deviceName },
  });
  return response;
}

export interface EnrollmentStart {
  enrollmentId: string;
  enrollmentToken: string;
  manualCode: string;
  expiresAt?: string;
}

/** Paso 1 del flujo de enrollment: el padre genera el código (15 min, un solo uso). */
export async function startEnrollment(
  request: APIRequestContext,
  parentToken: string,
  platform: 'windows' | 'macos' | 'linux' = 'windows'
): Promise<EnrollmentStart> {
  const response = await request.post(`${API_BASE_URL}/api/v1/devices/enrollment/start`, {
    headers: { Authorization: `Bearer ${parentToken}` },
    data: { platform },
  });

  if (!response.ok()) {
    throw new Error(`startEnrollment failed: ${response.status()} ${await response.text()}`);
  }

  const data = await response.json();
  return {
    enrollmentId: data.enrollment_id,
    enrollmentToken: data.token,
    manualCode: data.manual_code,
    expiresAt: data.expires_at,
  };
}

export interface ClaimedDevice {
  deviceToken: string;
  deviceId: string;
  deviceUuid?: string;
  deviceType?: string;
}

/** Paso 2: el agente reclama el enrollment y recibe su device JWT. */
export async function claimEnrollment(
  request: APIRequestContext,
  enrollmentToken: string,
  deviceId: string,
  deviceName?: string
): Promise<ClaimedDevice> {
  const response = await request.post(`${API_BASE_URL}/api/v1/devices/enrollment/claim`, {
    data: {
      enrollment_token: enrollmentToken,
      device_id: deviceId,
      device_name: deviceName,
      agent_version: 'e2e-agent/1.0',
      os_info: 'e2e',
    },
  });

  if (!response.ok()) {
    throw new Error(`claimEnrollment failed: ${response.status()} ${await response.text()}`);
  }

  const data = await response.json();
  return {
    deviceToken: data.device_token,
    deviceId: data.device?.device_id || deviceId,
    deviceUuid: data.device?.id,
    deviceType: data.device?.device_type,
  };
}

// ─── Usuario de test compartido ──────────────────────────────────────────────
// /api/auth/register y /api/auth/login comparten rate limit (~5 min).
// Cacheamos UN usuario por proceso de worker para no agotarlo en la suite.

let sharedUserPromise: Promise<RegisteredUser> | null = null;

export function getSharedTestUser(request: APIRequestContext): Promise<RegisteredUser> {
  if (!sharedUserPromise) {
    sharedUserPromise = registerUser(request).catch((err) => {
      sharedUserPromise = null; // permitir retry en el próximo test
      throw err;
    });
  }
  return sharedUserPromise;
}

export interface EnrolledDeviceSetup {
  user: RegisteredUser;
  parentToken: string;
  enrollment: EnrollmentStart;
  device: ClaimedDevice;
}

/**
 * Setup completo y real: usuario (compartido por defecto) → enrollment →
 * claim → device JWT. No requiere consentimientos (storage_mode 'local').
 * Pasá `parentToken`/`user` para reusar una sesión existente.
 */
export async function setupEnrolledDevice(
  request: APIRequestContext,
  options: {
    platform?: 'windows' | 'macos' | 'linux';
    deviceName?: string;
    user?: RegisteredUser;
    parentToken?: string;
  } = {}
): Promise<EnrolledDeviceSetup> {
  const user = options.user ?? (await getSharedTestUser(request));
  const parentToken = options.parentToken ?? user.token;
  // device_id debe ser UUID: device_commands.device_id es columna uuid y el
  // pause/resume encola comandos ahí — un string tipo 'e2e-device-…' hace
  // fallar el insert con "invalid input syntax for type uuid" (500).
  const deviceId = crypto.randomUUID();

  const enrollment = await startEnrollment(request, parentToken, options.platform || 'windows');
  const device = await claimEnrollment(
    request,
    enrollment.enrollmentToken,
    deviceId,
    options.deviceName || 'E2E Agent Device'
  );

  return { user, parentToken, enrollment, device };
}

// ─── Child devices (vista child_devices sobre devices_unified) ─────────────

export async function listChildDevices(request: APIRequestContext, parentToken: string) {
  const response = await request.get(`${API_BASE_URL}/api/child-devices/list`, {
    headers: { Authorization: `Bearer ${parentToken}` },
  });
  return response;
}

export async function pauseChildDevice(
  request: APIRequestContext,
  parentToken: string,
  deviceIdOrUuid: string
) {
  return request.post(`${API_BASE_URL}/api/child-devices/${deviceIdOrUuid}/pause`, {
    headers: { Authorization: `Bearer ${parentToken}` },
  });
}

export async function resumeChildDevice(
  request: APIRequestContext,
  parentToken: string,
  deviceIdOrUuid: string
) {
  return request.post(`${API_BASE_URL}/api/child-devices/${deviceIdOrUuid}/resume`, {
    headers: { Authorization: `Bearer ${parentToken}` },
  });
}

/** Soft delete (is_active=false). Acepta UUID interno o device_id. */
export async function deleteChildDevice(
  request: APIRequestContext,
  parentToken: string,
  deviceIdOrUuid: string
) {
  return request.delete(`${API_BASE_URL}/api/child-devices/${deviceIdOrUuid}`, {
    headers: { Authorization: `Bearer ${parentToken}` },
  });
}

// ─── Webhook Mercado Pago (firma HMAC real) ─────────────────────────────────

/**
 * Resuelve el secreto del webhook. Prioridad: env var → .env raíz → server/.env.
 * El backend carga dotenv desde el cwd del proceso (raíz del repo).
 */
export function getMercadoPagoWebhookSecret(): string {
  if (process.env.MERCADOPAGO_WEBHOOK_SECRET) return process.env.MERCADOPAGO_WEBHOOK_SECRET;

  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [path.resolve(here, '../../.env'), path.resolve(here, '../../server/.env')];
  for (const file of candidates) {
    try {
      const content = fs.readFileSync(file, 'utf8');
      const match = content.match(/^MERCADOPAGO_WEBHOOK_SECRET=(.+)$/m);
      if (match?.[1]) return match[1].trim();
    } catch {
      /* sigue con el próximo candidato */
    }
  }
  throw new Error('MERCADOPAGO_WEBHOOK_SECRET no encontrado en env ni en .env');
}

export interface MpWebhookSignature {
  xSignature: string;
  xRequestId: string;
  timestamp: string;
}

/**
 * Firma real estilo Mercado Pago:
 *   x-signature: ts=<ms>,v1=<hmac-sha256 hex>
 *   manifest:    id:<data.id>;request-id:<x-request-id>;ts:<ts>;
 * El `dataId` que verifica el server sale de query `data.id`, body.data.id,
 * body.id o el último segmento de body.resource (en ese orden).
 */
export function signMpWebhook(params: {
  secret: string;
  dataId: string;
  requestId?: string;
  timestamp?: string;
}): MpWebhookSignature {
  const timestamp = params.timestamp ?? Date.now().toString();
  const requestId = params.requestId ?? `e2e-${Date.now()}-${counter++}`;
  const manifest = `id:${params.dataId};request-id:${requestId};ts:${timestamp};`;
  const v1 = crypto.createHmac('sha256', params.secret).update(manifest).digest('hex');
  return { xSignature: `ts=${timestamp},v1=${v1}`, xRequestId: requestId, timestamp };
}

export interface MpWebhookEvent {
  id: string;
  topic: string;
  action: string;
  resource: string;
  receivedAt: string;
  data?: { id?: string; customer_id?: string };
  simulation?: Record<string, unknown>;
}

/**
 * Envía un webhook firmado. `dataId` queda en body.data.id para que el
 * servidor lo use en el manifest (orden de precedencia del middleware).
 */
export async function sendSignedMpWebhook(
  request: APIRequestContext,
  event: MpWebhookEvent,
  options: { secret?: string; signatureOverride?: string; timestamp?: string } = {}
) {
  const secret = options.secret ?? getMercadoPagoWebhookSecret();
  const dataId = event.data?.id || event.resource.split('/').pop() || '';
  const sig = signMpWebhook({ secret, dataId, timestamp: options.timestamp });

  return request.post(`${API_BASE_URL}/api/payments/webhook`, {
    headers: {
      'Content-Type': 'application/json',
      'x-signature': options.signatureOverride ?? sig.xSignature,
      'x-request-id': sig.xRequestId,
      'x-e2e-test': 'true',
    },
    data: event,
  });
}
