/**
 * Data Economy Service — Monetización mediante datos anonimizados
 *
 * Gestiona el ciclo completo de opt-in/revocación de consentimiento de datos,
 * validaciones de elegibilidad de dispositivos, y anonimización.
 *
 * Requirements: 4.2, 4.3, 4.4, 4.6
 * Design §2.3: Gestiona opt-in/revocación, anonimización y distribución
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';

// === CONSTANTS & SCHEMAS ===

export const MIN_COHORT_SIZE = 100;

export const FORBIDDEN_PII_FIELDS = [
  'user_id',
  'device_id',
  'email',
  'name',
  'ip_address',
  'exact_location',
  'phone',
  'ssn',
  'passport_id',
  'credit_card',
  'bank_account',
];

export const DataConsentSchema = z.object({
  user_id: z.string().uuid(),
  consented_at: z.string().datetime(),
  consent_version: z.string().min(1),
  ip_address: z.string().min(7),
  revoked_at: z.null(),
});

export type DataConsent = z.infer<typeof DataConsentSchema>;

// === MAIN FUNCTIONS ===

/**
 * Registra el consentimiento opt-in explícito de un usuario.
 *
 * Requirement 4.2: "WHEN un usuario activa el opt-in de datos, THE Data Economy System
 * SHALL registrar el consentimiento en la tabla `data_consent_records`"
 *
 * @param userId UUID del usuario
 * @param consentVersion Versión del documento (ej: "1.0")
 * @param ipAddress IP del cliente
 * @throws Error si falla la operación
 */
export async function recordDataConsent(
  userId: string,
  consentVersion: string,
  ipAddress: string
): Promise<void> {
  const payload = DataConsentSchema.parse({
    user_id: userId,
    consented_at: new Date().toISOString(),
    consent_version: consentVersion,
    ip_address: ipAddress,
    revoked_at: null,
  });

  const { error } = await supabaseAdmin.from('data_consent_records').upsert(
    {
      user_id: payload.user_id,
      consented_at: payload.consented_at,
      consent_version: payload.consent_version,
      ip_address: payload.ip_address,
      revoked_at: null,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    logger.error('[DataEconomyService] recordDataConsent failed', {
      userId,
      error: error.message,
    });
    throw new Error(`data_consent_records upsert failed: ${error.message}`);
  }

  // Espejo best-effort en los otros dos stores (user_consents / consents):
  // el opt-in de data economy equivale a otorgar 'data_sharing'. Sin esto,
  // un grant por esta vía quedaba invisible para /api/consent/status y el
  // export GDPR. No bloquea si falla.
  await mirrorDataConsentGrant(userId, consentVersion, ipAddress);

  logger.info('[DataEconomyService] Data consent recorded', { userId, consentVersion });
}

/**
 * Espejo de GRANT del opt-in de data economy en `user_consents` (tipo
 * 'data_sharing') y `consents` (tipo 'data_processing'). Réplica de la
 * estrategia de consent.ts: actualiza la fila activa/reciente si existe,
 * si no inserta. Best-effort, nunca lanza.
 */
async function mirrorDataConsentGrant(
  userId: string,
  consentVersion: string,
  ipAddress: string
): Promise<void> {
  // ip_address en `consents` es INET — solo persistir si tiene pinta de IP.
  const safeIp = /^[0-9a-fA-F:.]+$/.test(ipAddress) && /\d/.test(ipAddress) ? ipAddress : null;
  try {
    await Promise.allSettled([
      (async () => {
        const { data: activeRows } = await supabaseAdmin
          .from('user_consents')
          .select('id')
          .eq('user_id', userId)
          .eq('consent_type', 'data_sharing')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(1);
        const active = activeRows?.[0];

        const payload = {
          document_version: consentVersion,
          is_active: true,
          revoked_at: null,
          ip_address: ipAddress,
        };

        if (active?.id) {
          await supabaseAdmin.from('user_consents').update(payload).eq('id', active.id);
        } else {
          await supabaseAdmin.from('user_consents').insert({
            user_id: userId,
            consent_type: 'data_sharing',
            ...payload,
          });
        }
      })(),
      (async () => {
        const { data: latest } = await supabaseAdmin
          .from('consents')
          .select('id')
          .eq('user_id', userId)
          .eq('consent_type', 'data_processing')
          .order('granted_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        const payload = {
          consent_version: consentVersion,
          granted: true,
          granted_at: new Date().toISOString(),
          revoked_at: null,
          ip_address: safeIp,
        };

        if (latest?.id) {
          await supabaseAdmin.from('consents').update(payload).eq('id', latest.id);
        } else {
          await supabaseAdmin.from('consents').insert({
            user_id: userId,
            consent_type: 'data_processing',
            ...payload,
          });
        }
      })(),
    ]);
  } catch (mirrorErr) {
    logger.warn('[DataEconomyService] grant mirror failed (non-blocking)', {
      userId,
      error: mirrorErr instanceof Error ? mirrorErr.message : String(mirrorErr),
    });
  }
}

/**
 * Revoca el consentimiento de datos de un usuario.
 *
 * Requirement 4.3: "WHEN un usuario revoca el opt-in de datos, THE Data Economy System
 * SHALL actualizar revoked_at"
 *
 * @param userId UUID del usuario
 * @throws Error si falla
 */
export async function revokeDataConsent(userId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('data_consent_records')
    .update({
      revoked_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .is('revoked_at', null);

  if (error) {
    logger.error('[DataEconomyService] revokeDataConsent failed', {
      userId,
      error: error.message,
    });
    throw new Error(`data_consent_records revocation failed: ${error.message}`);
  }

  // Espejo best-effort en los otros dos stores de consentimientos
  // (user_consents / consents) — el opt-out de data economy equivale a
  // revocar el consentimiento de data_sharing. No bloquea si falla.
  try {
    const revokedAt = new Date().toISOString();
    await Promise.allSettled([
      supabaseAdmin
        .from('user_consents')
        .update({ is_active: false, revoked_at: revokedAt })
        .eq('user_id', userId)
        .eq('consent_type', 'data_sharing')
        .eq('is_active', true),
      supabaseAdmin
        .from('consents')
        .update({ granted: false, revoked_at: revokedAt })
        .eq('user_id', userId)
        .eq('consent_type', 'data_processing')
        .is('revoked_at', null),
    ]);
  } catch (mirrorErr) {
    logger.warn('[DataEconomyService] consent mirror failed (non-blocking)', {
      userId,
      error: mirrorErr instanceof Error ? mirrorErr.message : String(mirrorErr),
    });
  }

  logger.info('[DataEconomyService] Data consent revoked', { userId });
}

/**
 * Verifica que un dispositivo es elegible para opt-in de datos.
 *
 * Elegibilidad: storage_mode !== 'local'
 *
 * Requirement 4.6: "WHERE el Storage Mode del dispositivo es local, THE Data Economy System
 * SHALL excluir automáticamente ese dispositivo del opt-in de datos"
 *
 * @param deviceId ID del dispositivo
 * @returns true si elegible, false si no
 */
export async function isDeviceEligibleForDataOptIn(deviceId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('devices_unified')
    .select('storage_mode')
    .eq('device_id', deviceId)
    .single();

  if (error || !data) {
    return false;
  }

  return data.storage_mode !== 'local';
}

// === HELPER FUNCTIONS ===

/**
 * Calcula la distribución de $BYE para un Data Package vendido.
 *
 * Requirement 4.5: "THE Data Economy System SHALL calcular la recompensa mensual en $BYE...
 * distribuyendo el 60% del ingreso B2B generado"
 *
 * @param b2bRevenueUSD Ingreso en USD
 * @param activeContributors Número de contribuidores
 */
export function calculateDataRewardDistribution(
  b2bRevenueUSD: number,
  activeContributors: number
): { totalDistributed: number; perUserBYE: number; platformRetained: number } {
  if (activeContributors <= 0) {
    return {
      totalDistributed: 0,
      perUserBYE: 0,
      platformRetained: b2bRevenueUSD,
    };
  }

  const totalDistributed = b2bRevenueUSD * 0.6;
  const perUserBYE = totalDistributed / activeContributors;
  const platformRetained = b2bRevenueUSD - totalDistributed;

  return {
    totalDistributed: parseFloat(totalDistributed.toFixed(4)),
    perUserBYE: parseFloat(perUserBYE.toFixed(6)),
    platformRetained: parseFloat(platformRetained.toFixed(4)),
  };
}

/**
 * Verifica que un Data Package no contiene PII.
 *
 * Requirement 4.4: "THE Data Economy System SHALL anonimizar los datos antes
 * de cualquier exposición: ningún Data Package SHALL contener user_id, device_id..."
 *
 * @param packageData Objeto de Data Package
 * @throws Error si contiene PII
 */
export function assertAnonymized(packageData: Record<string, unknown>): void {
  for (const field of FORBIDDEN_PII_FIELDS) {
    if (field in packageData) {
      logger.error('[DataEconomyService] PII violation detected', { field });
      throw new Error(`DATA_ANONYMIZATION_VIOLATION: field "${field}" present in Data Package`);
    }
  }
}

/**
 * Retorna el conjunto de usuarios activos con consentimiento en un período.
 *
 * @param startDate Fecha de inicio
 * @param endDate Fecha de fin
 * @returns Array de user_ids con consentimiento activo
 */
export async function getActiveConsentersInPeriod(
  startDate: Date,
  endDate: Date
): Promise<string[]> {
  const { data, error } = await supabaseAdmin
    .from('data_consent_records')
    .select('user_id')
    .lte('consented_at', endDate.toISOString())
    .or(`revoked_at.is.null,revoked_at.gte.${endDate.toISOString()}`);

  if (error) {
    logger.error('[DataEconomyService] getActiveConsentersInPeriod failed', {
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      error: error.message,
    });
    throw new Error(`data_consent_records query failed: ${error.message}`);
  }

  return (data || []).map((row) => row.user_id);
}
