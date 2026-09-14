/**
 * B2B Data Marketplace Service
 * Gestiona validación de acceso, registro de auditoría y cálculo de precios para Data Packages B2B.
 * 
 * Requirement 7.2: Validación de contratos DPA activos
 * Requirement 7.3: Auditoría de accesos a Data Packages
 * Requirement 7.4: Cálculo de precios dinámicos basados en cohort y tier
 * Requirement 10.1: DPA compliance y restricciones geográficas
 */

import { z } from 'zod';
import { supabaseAdmin } from './supabaseClient.js';
import logger from './logger.js';
import { MIN_COHORT_SIZE, assertAnonymized } from './dataEconomyService.js';

// ============================================================================
// Constants
// ============================================================================

/** Precio base en USD para paquete de 100 usuarios (configurable via env) */
const B2B_DATA_PACKAGE_BASE_PRICE_USD = parseFloat(
  process.env.B2B_DATA_PACKAGE_BASE_PRICE_USD || '5000'
);

/** Descuentos por tier */
const TIER_DISCOUNTS: Record<'tier1' | 'tier2' | 'tier3', number> = {
  tier1: 0.0,    // 0% descuento
  tier2: 0.1,    // 10% descuento
  tier3: 0.2,    // 20% descuento
};

// ============================================================================
// Types & Schemas
// ============================================================================

export const DataPackageTypeSchema = z.enum([
  'wellness_cohort',
  'carbon_impact',
  'engagement_metrics'
]);

export const PartnerTierLevelSchema = z.enum(['tier1', 'tier2', 'tier3']);

export const PartnerTypeSchema = z.enum(['b2b', 'research', 'insurance', 'gov']);
export const ContractStatusSchema = z.enum(['pending', 'active', 'suspended', 'terminated']);

export interface DataContract {
  id: string;
  partner_id: string;
  partner_type: z.infer<typeof PartnerTypeSchema>;
  status: z.infer<typeof ContractStatusSchema>;
  dpa_signed_at: string | null;
  contract_start: string;
  contract_end: string;
  quota_available: number;
  allowed_regions?: string[];
  terms?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface DataAccessAuditRecord {
  id: string;
  partner_id: string;
  user_id: string | null;
  package_type: string;
  user_count: number;
  geo_restriction?: string;
  accessed_at: string;
  created_at: string;
}

export interface ValidateB2BAccessResponse {
  isValid: boolean;
  reason?: string;
  quotaRemaining?: number;
}

export interface RecordDataAccessResponse {
  auditId: string;
  accessTimestamp: string;
}

export interface CalculatePackagePriceResponse {
  basePriceUSD: number;
  discountPercentage: number;
  finalPriceUSD: number;
}

/**
 * Esquema para validación de parámetros de acceso B2B
 */
export const ValidateB2BAccessSchema = z.object({
  partnerId: z.string().min(1, 'partnerId requerido'),
  dataPackageType: DataPackageTypeSchema,
  requestedUserCount: z.number().int().positive('requestedUserCount debe ser > 0'),
  geoRestriction: z.string().optional(),
});

/**
 * Esquema para registro de acceso
 */
export const RecordDataAccessSchema = z.object({
  partnerId: z.string().min(1, 'partnerId requerido'),
  userId: z.string().optional().nullable(),
  dataPackageType: DataPackageTypeSchema,
  userCount: z.number().int().nonnegative('userCount debe ser >= 0'),
  geoRestriction: z.string().optional(),
});

/**
 * Esquema para cálculo de precio
 */
export const CalculatePackagePriceSchema = z.object({
  dataPackageType: DataPackageTypeSchema,
  userCount: z.number().int().positive('userCount debe ser > 0'),
  partnerTierLevel: PartnerTierLevelSchema,
});

// ============================================================================
// Funciones Principales (Task 17.1)
// ============================================================================

/**
 * Valida que un partner tiene acceso B2B activo a un Data Package.
 * 
 * Requirement 7.2: Verifica que:
 * - El contrato existe y su status es 'active'
 * - El DPA fue firmado (dpa_signed_at IS NOT NULL)
 * - Hay cuota disponible para el número de usuarios solicitado
 * - Si geoRestriction se proporciona, está dentro de allowed_regions
 * 
 * @param partnerId ID del partner en data_contracts
 * @param dataPackageType Tipo de Data Package (wellness_cohort, carbon_impact, engagement_metrics)
 * @param requestedUserCount Número de usuarios solicitados
 * @param geoRestriction Restricción geográfica opcional (ej: "AR", "BR")
 * @returns {isValid, reason?, quotaRemaining?}
 */
export async function validateB2BAccess(
  partnerId: string,
  dataPackageType: string,
  requestedUserCount: number,
  geoRestriction?: string
): Promise<ValidateB2BAccessResponse> {
  try {
    // Validar inputs con Zod
    ValidateB2BAccessSchema.parse({
      partnerId,
      dataPackageType,
      requestedUserCount,
      geoRestriction,
    });

    // Consultar contrato del partner
    const { data: contract, error } = await supabaseAdmin
      .from('data_contracts')
      .select('status, dpa_signed_at, quota_available, allowed_regions')
      .eq('partner_id', partnerId)
      .maybeSingle();

    if (error) {
      logger.error('[B2BMarketplace] validateB2BAccess query error', {
        partnerId,
        error: error.message,
      });
      return { isValid: false, reason: 'Error consulting contract' };
    }

    if (!contract) {
      logger.warn('[B2BMarketplace] validateB2BAccess contract not found', { partnerId });
      return { isValid: false, reason: `Contract not found for partner ${partnerId}` };
    }

    // Verificar que status es 'active'
    if (contract.status !== 'active') {
      logger.warn('[B2BMarketplace] validateB2BAccess inactive contract', {
        partnerId,
        status: contract.status,
      });
      return {
        isValid: false,
        reason: `Contract status is '${contract.status}', not 'active'`,
      };
    }

    // Verificar que DPA fue firmado
    if (!contract.dpa_signed_at) {
      logger.warn('[B2BMarketplace] validateB2BAccess DPA not signed', { partnerId });
      return {
        isValid: false,
        reason: 'DPA has not been signed (dpa_signed_at is null)',
      };
    }

    // Verificar cuota disponible
    const quotaRemaining = contract.quota_available || 0;
    if (requestedUserCount > quotaRemaining) {
      logger.warn('[B2BMarketplace] validateB2BAccess quota exceeded', {
        partnerId,
        requested: requestedUserCount,
        remaining: quotaRemaining,
      });
      return {
        isValid: false,
        reason: `Insufficient quota: requested ${requestedUserCount}, available ${quotaRemaining}`,
        quotaRemaining,
      };
    }

    // Verificar restricción geográfica si se proporciona
    if (geoRestriction) {
      const allowedRegions = contract.allowed_regions || [];
      if (!allowedRegions.includes(geoRestriction)) {
        logger.warn('[B2BMarketplace] validateB2BAccess geo restriction violation', {
          partnerId,
          requested: geoRestriction,
          allowed: allowedRegions,
        });
        return {
          isValid: false,
          reason: `Geo restriction '${geoRestriction}' not allowed. Allowed regions: ${allowedRegions.join(', ')}`,
        };
      }
    }

    logger.info('[B2BMarketplace] validateB2BAccess approved', {
      partnerId,
      packageType: dataPackageType,
      requestedUsers: requestedUserCount,
      quotaRemaining,
    });

    return {
      isValid: true,
      quotaRemaining,
    };
  } catch (err) {
    if (err instanceof z.ZodError) {
      logger.error('[B2BMarketplace] validateB2BAccess validation error', {
        partnerId,
        errors: err.issues,
      });
      return {
        isValid: false,
        reason: `Validation error: ${err.issues[0]?.message ?? 'Invalid request'}`,
      };
    }

    logger.error('[B2BMarketplace] validateB2BAccess exception', { partnerId, err });
    return { isValid: false, reason: 'Unexpected error during validation' };
  }
}

/**
 * Registra un acceso a un Data Package en el audit log.
 * 
 * Requirement 7.3: Inserta registro en data_access_audit y decrementa cuota.
 * Requirement 10.1: Auditoría completa para cumplimiento DPA.
 * 
 * Flujo:
 * 1. Valida acceso con validateB2BAccess()
 * 2. Si no es válido, lanza error
 * 3. Inserta fila en data_access_audit
 * 4. Decrementa quota_available en data_contracts
 * 5. Retorna auditId y timestamp
 * 
 * @param partnerId ID del partner
 * @param userId ID del usuario que realiza la solicitud (nullable para agregados)
 * @param dataPackageType Tipo de Data Package
 * @param userCount Número de usuarios accedidos
 * @param geoRestriction Restricción geográfica opcional
 * @returns {auditId, accessTimestamp}
 * @throws Error si la validación falla o la operación no se puede completar
 */
export async function recordDataAccess(
  partnerId: string,
  userId: string | undefined,
  dataPackageType: string,
  userCount: number,
  geoRestriction?: string
): Promise<RecordDataAccessResponse> {
  try {
    // Validar inputs
    RecordDataAccessSchema.parse({
      partnerId,
      userId,
      dataPackageType,
      userCount,
      geoRestriction,
    });

    // Validar acceso primero
    const validation = await validateB2BAccess(
      partnerId,
      dataPackageType,
      userCount,
      geoRestriction
    );

    if (!validation.isValid) {
      logger.error('[B2BMarketplace] recordDataAccess validation failed', {
        partnerId,
        reason: validation.reason,
      });
      throw new Error(`Access validation failed: ${validation.reason}`);
    }

    // Insertar registro en data_access_audit
    const accessedAt = new Date().toISOString();
    const { data: auditRecord, error: insertError } = await supabaseAdmin
      .from('data_access_audit')
      .insert({
        partner_id: partnerId,
        user_id: userId || null,
        package_type: dataPackageType,
        user_count: userCount,
        geo_restriction: geoRestriction || null,
        accessed_at: accessedAt,
      })
      .select('id')
      .single();

    if (insertError) {
      logger.error('[B2BMarketplace] recordDataAccess audit insert failed', {
        partnerId,
        error: insertError.message,
      });
      throw new Error(`Failed to record access: ${insertError.message}`);
    }

    if (!auditRecord || !auditRecord.id) {
      logger.error('[B2BMarketplace] recordDataAccess no audit ID returned', { partnerId });
      throw new Error('Failed to retrieve audit record ID');
    }

    // Decrementar cuota en data_contracts
    const { error: updateError } = await supabaseAdmin
      .from('data_contracts')
      .update({ quota_available: (validation.quotaRemaining || 0) - userCount })
      .eq('partner_id', partnerId);

    if (updateError) {
      logger.error('[B2BMarketplace] recordDataAccess quota update failed', {
        partnerId,
        error: updateError.message,
      });
      throw new Error(`Failed to update quota: ${updateError.message}`);
    }

    logger.info('[B2BMarketplace] recordDataAccess completed', {
      auditId: auditRecord.id,
      partnerId,
      packageType: dataPackageType,
      userCount,
      quotaDecremented: userCount,
    });

    return {
      auditId: auditRecord.id,
      accessTimestamp: accessedAt,
    };
  } catch (err) {
    if (err instanceof z.ZodError) {
      logger.error('[B2BMarketplace] recordDataAccess validation error', {
        partnerId,
        errors: err.issues,
      });
      throw new Error(`Validation error: ${err.issues[0]?.message ?? 'Invalid request'}`);
    }

    if (err instanceof Error) {
      throw err;
    }

    logger.error('[B2BMarketplace] recordDataAccess exception', { partnerId, err });
    throw new Error('Unexpected error during access recording');
  }
}

/**
 * Calcula el precio de un Data Package.
 * 
 * Requirement 7.4: Calcula el precio basado en:
 * - Precio base: B2B_DATA_PACKAGE_BASE_PRICE_USD ($5000 default) × (userCount / 100)
 * - Descuento por tier: tier1 0%, tier2 10%, tier3 20%
 * - Precio final: basePrice × (1 - discountPercentage)
 * 
 * @param dataPackageType Tipo de Data Package
 * @param userCount Número de usuarios en la cohorte
 * @param partnerTierLevel Nivel de tier del partner (tier1, tier2, tier3)
 * @returns {basePriceUSD, discountPercentage, finalPriceUSD}
 * @throws Error si userCount < MIN_COHORT_SIZE o parámetros inválidos
 */
export function calculatePackagePrice(
  dataPackageType: string,
  userCount: number,
  partnerTierLevel: string
): CalculatePackagePriceResponse {
  try {
    // Validar inputs
    CalculatePackagePriceSchema.parse({
      dataPackageType,
      userCount,
      partnerTierLevel,
    });

    // Verificar cohorte mínima
    if (userCount < MIN_COHORT_SIZE) {
      logger.error('[B2BMarketplace] calculatePackagePrice cohort too small', {
        packageType: dataPackageType,
        userCount,
        minimum: MIN_COHORT_SIZE,
      });
      throw new Error(
        `COHORT_TOO_SMALL: minimum ${MIN_COHORT_SIZE} users required, got ${userCount}`
      );
    }

    // Calcular precio base
    const basePriceUSD = (B2B_DATA_PACKAGE_BASE_PRICE_USD * userCount) / 100;

    // Obtener descuento por tier
    const discountPercentage = TIER_DISCOUNTS[partnerTierLevel as keyof typeof TIER_DISCOUNTS] || 0;

    // Calcular precio final
    const finalPriceUSD = basePriceUSD * (1 - discountPercentage);

    logger.info('[B2BMarketplace] calculatePackagePrice completed', {
      packageType: dataPackageType,
      userCount,
      tier: partnerTierLevel,
      basePriceUSD: Math.round(basePriceUSD * 100) / 100,
      discountPercentage: Math.round(discountPercentage * 100),
      finalPriceUSD: Math.round(finalPriceUSD * 100) / 100,
    });

    return {
      basePriceUSD: Math.round(basePriceUSD * 100) / 100,
      discountPercentage: Math.round(discountPercentage * 10000) / 100, // Porcentaje (0-100)
      finalPriceUSD: Math.round(finalPriceUSD * 100) / 100,
    };
  } catch (err) {
    if (err instanceof z.ZodError) {
      logger.error('[B2BMarketplace] calculatePackagePrice validation error', {
        packageType: dataPackageType,
        errors: err.issues,
      });
      throw new Error(`Validation error: ${err.issues[0]?.message ?? 'Invalid request'}`);
    }

    if (err instanceof Error) {
      throw err;
    }

    logger.error('[B2BMarketplace] calculatePackagePrice exception', {
      packageType: dataPackageType,
      err,
    });
    throw new Error('Unexpected error during price calculation');
  }
}


