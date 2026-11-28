/**
 * Credenciales de registries de carbono por organización.
 *
 * Reemplaza el dual-purpose de carbon_credentials (balance vs provider keys)
 * — migración 20261126000003. Las API keys de Verra/Gold Standard/
 * ClimateTrade/Puro.earth se guardan cifradas AES-256-GCM; la clave de
 * cifrado deriva de CARBON_CREDENTIALS_ENCRYPTION_KEY (recomendado) o de
 * SUPABASE_SERVICE_ROLE_KEY como fallback server-side.
 *
 * Nunca se devuelven secretos por API: list devuelve metadata enmascarada.
 */

import crypto from 'crypto';
import { supabaseAdmin } from './supabaseClient.js';

export const PROVIDER_CREDENTIAL_PROVIDERS = [
  'verra',
  'gold_standard',
  'climatetrade',
  'puro_earth',
  'other',
] as const;
export type ProviderCredentialProvider = (typeof PROVIDER_CREDENTIAL_PROVIDERS)[number];

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const FORMAT_PREFIX = 'v1';

function encryptionKey(): Buffer {
  const secret =
    process.env.CARBON_CREDENTIALS_ENCRYPTION_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!secret) {
    throw new Error('CREDENTIALS_ENCRYPTION_KEY_MISSING');
  }
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [
    FORMAT_PREFIX,
    iv.toString('base64'),
    authTag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

function decryptSecret(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== FORMAT_PREFIX) {
    throw new Error('CREDENTIALS_PAYLOAD_INVALID');
  }
  const [, ivB64, tagB64, ctB64] = parts;
  if (!ivB64 || !tagB64 || !ctB64) {
    throw new Error('CREDENTIALS_PAYLOAD_INVALID');
  }
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    encryptionKey(),
    Buffer.from(ivB64, 'base64')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, 'base64')), decipher.final()]).toString(
    'utf8'
  );
}

export interface ProviderCredentialInput {
  provider: string;
  label?: string;
  api_key: string;
  api_secret?: string;
  metadata?: Record<string, unknown>;
}

/** Crea o rota (upsert por org+provider+label) una credencial de registry. */
export async function upsertProviderCredential(
  orgId: string,
  input: ProviderCredentialInput,
  userId: string
) {
  if (!PROVIDER_CREDENTIAL_PROVIDERS.includes(input.provider as ProviderCredentialProvider)) {
    throw new Error('INVALID_PROVIDER');
  }
  if (!input.api_key || typeof input.api_key !== 'string' || input.api_key.trim().length === 0) {
    throw new Error('INVALID_API_KEY');
  }

  const row = {
    organization_id: orgId,
    provider: input.provider,
    label: (input.label || 'default').trim() || 'default',
    api_key_encrypted: encryptSecret(input.api_key.trim()),
    api_secret_encrypted: input.api_secret ? encryptSecret(input.api_secret) : null,
    status: 'active',
    metadata: input.metadata || {},
    created_by: userId,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabaseAdmin
    .from('carbon_provider_credentials')
    .upsert(row, { onConflict: 'organization_id,provider,label' })
    .select('id, organization_id, provider, label, status, metadata, created_at, updated_at')
    .single();

  if (error) throw new Error(`PROVIDER_CREDENTIAL_UPSERT_FAILED: ${error.message}`);
  return data;
}

/** Lista credenciales de la org SIN secretos (solo metadata + enmascarado). */
export async function listProviderCredentials(orgId: string) {
  const { data, error } = await supabaseAdmin
    .from('carbon_provider_credentials')
    .select('id, provider, label, status, metadata, created_at, updated_at')
    .eq('organization_id', orgId)
    .order('provider');
  if (error) throw new Error(`PROVIDER_CREDENTIAL_LIST_FAILED: ${error.message}`);
  return data || [];
}

/** Revoca (soft-delete) una credencial por id, scoped a la org. */
export async function revokeProviderCredential(orgId: string, credentialId: string) {
  const { data, error } = await supabaseAdmin
    .from('carbon_provider_credentials')
    .update({ status: 'revoked', updated_at: new Date().toISOString() })
    .eq('id', credentialId)
    .eq('organization_id', orgId)
    .select('id, provider, label, status')
    .maybeSingle();
  if (error) throw new Error(`PROVIDER_CREDENTIAL_REVOKE_FAILED: ${error.message}`);
  return data;
}

/**
 * Resuelve las API keys activas de la org por provider (descifradas).
 * Uso interno del marketplace — NUNCA exponer en respuestas HTTP.
 * Devuelve {} si la org no tiene credenciales o si falta la clave de cifrado.
 */
export async function resolveProviderApiKeys(
  orgId: string
): Promise<Partial<Record<ProviderCredentialProvider, string>>> {
  try {
    const { data, error } = await supabaseAdmin
      .from('carbon_provider_credentials')
      .select('provider, api_key_encrypted')
      .eq('organization_id', orgId)
      .eq('status', 'active');
    if (error || !data?.length) return {};

    const keys: Partial<Record<ProviderCredentialProvider, string>> = {};
    for (const row of data as any[]) {
      try {
        keys[row.provider as ProviderCredentialProvider] = decryptSecret(row.api_key_encrypted);
      } catch {
        // Credencial corrupta o clave de cifrado rotada: se saltea, no rompe el search.
        console.warn(
          `[CarbonProviderCredentials] skip undecryptable credential provider=${row.provider}`
        );
      }
    }
    return keys;
  } catch (err) {
    console.warn(
      '[CarbonProviderCredentials] resolve failed:',
      err instanceof Error ? err.message : err
    );
    return {};
  }
}
