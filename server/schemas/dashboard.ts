/**
 * Dashboard API Validation Schemas
 *
 * Zod schemas for request payload validation.
 *
 * Task: 1.14 Implement input validation with Zod
 * Spec: .kiro/specs/unified-platform-dashboard/design.md §12.2 Security Implementation
 */

import { z } from 'zod';

// ============================================
// ACCOUNT SCHEMAS
// ============================================

export const CreateAccountSchema = z.object({
  account_type: z.enum(['individual', 'family', 'enterprise', 'school', 'government']),
  account_name: z.string().min(1).max(255),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const UpdateAccountSchema = z.object({
  account_name: z.string().min(1).max(255).optional(),
  subscription_tier: z.enum(['free', 'basic', 'premium', 'enterprise']).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type CreateAccountRequest = z.infer<typeof CreateAccountSchema>;
export type UpdateAccountRequest = z.infer<typeof UpdateAccountSchema>;

// ============================================
// MEMBER SCHEMAS
// ============================================

export const InviteMemberSchema = z.object({
  account_id: z.string().uuid(),
  email: z.string().email(),
  member_role: z.enum([
    'owner',
    'admin',
    'parent',
    'child',
    'employee',
    'manager',
    'teacher',
    'student',
    'staff',
    'public_user',
  ]),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const UpdateMemberSchema = z.object({
  member_role: z
    .enum([
      'owner',
      'admin',
      'parent',
      'child',
      'employee',
      'manager',
      'teacher',
      'student',
      'staff',
      'public_user',
    ])
    .optional(),
  status: z.enum(['active', 'suspended', 'pending']).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type InviteMemberRequest = z.infer<typeof InviteMemberSchema>;
export type UpdateMemberRequest = z.infer<typeof UpdateMemberSchema>;

// ============================================
// ONBOARDING SCHEMAS
// ============================================

export const GenerateQRSchema = z.object({
  account_id: z.string().uuid(),
});

export const GeneratePINSchema = z.object({
  account_id: z.string().uuid(),
});

export const VerifyOnboardingSchema = z
  .object({
    account_id: z.string().uuid(),
    session_token: z.string().optional(),
    pin_code: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  })
  .refine((data) => !!data.session_token || !!data.pin_code, {
    message: 'Either session_token or pin_code is required',
  });

export const RegisterDeviceSchema = z.object({
  session_token: z.string(),
  device_uuid: z.string().min(1),
  device_type: z.enum([
    'phone',
    'tablet',
    'computer',
    'smart_tv',
    'console',
    'laptop',
    'tv',
    'other',
  ]),
  device_platform: z.enum(['windows', 'macos', 'linux', 'ios', 'android', 'smart_tv']).optional(),
  device_name: z.string().max(255).optional(),
});

export type GenerateQRRequest = z.infer<typeof GenerateQRSchema>;
export type GeneratePINRequest = z.infer<typeof GeneratePINSchema>;
export type VerifyOnboardingRequest = z.infer<typeof VerifyOnboardingSchema>;
export type RegisterDeviceRequest = z.infer<typeof RegisterDeviceSchema>;

export function toCanonicalDeviceType(
  deviceType: RegisterDeviceRequest['device_type']
): 'phone' | 'tablet' | 'laptop' | 'tv' | 'other' {
  switch (deviceType) {
    case 'computer':
      return 'laptop';
    case 'smart_tv':
      return 'tv';
    case 'console':
      return 'other';
    default:
      return deviceType;
  }
}

// ============================================
// DEVICE SCHEMAS
// ============================================

export const DeviceHeartbeatSchema = z.object({
  screen_time_minutes: z.number().int().min(0),
  battery_percent: z.number().int().min(0).max(100),
  active_apps: z.array(z.string()).optional(),
  activity: z.string().optional(),
  carbon_activity: z
    .object({
      type: z.string(),
      duration_minutes: z.number().int().min(0),
    })
    .optional(),
});

export const UpdateDeviceSchema = z.object({
  device_name: z.string().max(255).optional(),
  assigned_member_id: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export type DeviceHeartbeatRequest = z.infer<typeof DeviceHeartbeatSchema>;
export type UpdateDeviceRequest = z.infer<typeof UpdateDeviceSchema>;

// ============================================
// MARKETPLACE SCHEMAS
// ============================================

export const BrowseNFTsSchema = z.object({
  category: z.enum(['achievement_badge', 'premium_skin', 'power_up', 'carbon_credit']).optional(),
  rarity: z.enum(['common', 'rare', 'epic', 'legendary']).optional(),
  sort: z.enum(['newest', 'popular', 'price_low', 'price_high']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type BrowseNFTsQuery = z.infer<typeof BrowseNFTsSchema>;

export const PurchaseNFTSchema = z.object({
  nft_id: z.string().uuid('nft_id must be a valid UUID'),
  buyer_member_id: z.string().uuid('buyer_member_id must be a valid UUID'),
  account_id: z.string().uuid('account_id must be a valid UUID'),
});

export type PurchaseNFTRequest = z.infer<typeof PurchaseNFTSchema>;

export const GetNFTCollectionSchema = z.object({
  account_id: z.string().uuid('account_id must be a valid UUID'),
  member_id: z.string().uuid('member_id must be a valid UUID'),
});

export type GetNFTCollectionRequest = z.infer<typeof GetNFTCollectionSchema>;

/**
 * POST /api/marketplace/equip
 *
 * Equip an NFT owned by the member (nft_id = PK `id` o token `nft_id` de
 * nft_collection) o des-equipar todo con `nft_id: null`.
 */
export const EquipNFTSchema = z.object({
  member_id: z.string().uuid('member_id must be a valid UUID'),
  nft_id: z.string().uuid('nft_id must be a valid UUID').nullable(),
});

export type EquipNFTRequest = z.infer<typeof EquipNFTSchema>;

/**
 * POST /api/marketplace/listings — crear/quitar un listing propio.
 * En el modelo real un "listing" es un nft_collection propio con
 * is_tradeable=true + price_eco_points>0 (GET /nfts ya los expone).
 */
export const CreateMarketplaceListingSchema = z.object({
  /** PK `id` o token `nft_id` del NFT a listar (mismo criterio que /equip). */
  nft_id: z.string().uuid('nft_id must be a valid UUID'),
  member_id: z.string().uuid('member_id must be a valid UUID'),
  account_id: z.string().uuid('account_id must be a valid UUID'),
  price_eco_points: z.number().positive('price_eco_points must be > 0'),
  /** false = des-listar (is_tradeable=false). Default true. */
  active: z.boolean().optional(),
});

export type CreateMarketplaceListingRequest = z.infer<typeof CreateMarketplaceListingSchema>;

/** POST /api/marketplace/listings/:id/buy — el :id es el nft_collection.id. */
export const BuyMarketplaceListingSchema = z.object({
  buyer_member_id: z.string().uuid('buyer_member_id must be a valid UUID'),
  account_id: z.string().uuid('account_id must be a valid UUID'),
});

export type BuyMarketplaceListingRequest = z.infer<typeof BuyMarketplaceListingSchema>;

// ── Trade offer schemas (Task 3.15, Requirements 23.1-23.11) ─────────────────

/** POST /api/marketplace/trade/offer */
export const CreateTradeOfferSchema = z
  .object({
    /** UUID of the NFT being offered (must be owned by offered_by_member_id) */
    nft_id: z.string().uuid('nft_id must be a valid UUID'),
    /** Member creating the offer (must own the NFT) */
    offered_by_member_id: z.string().uuid('offered_by_member_id must be a valid UUID'),
    /** Member who is the intended recipient of this offer */
    target_member_id: z.string().uuid('target_member_id must be a valid UUID'),
    /** Eco-points requested in exchange (0 = NFT-only swap, requires requested_nft_id) */
    offer_eco_points: z.number().int().min(0).default(0),
  })
  .refine((data) => data.offered_by_member_id !== data.target_member_id, {
    message: 'offered_by_member_id and target_member_id must be different',
    path: ['target_member_id'],
  });

export type CreateTradeOfferRequest = z.infer<typeof CreateTradeOfferSchema>;

/** POST /api/marketplace/trade/accept */
export const AcceptTradeOfferSchema = z.object({
  /** UUID of the NFT with a pending trade offer (same nft_id returned by /trade/offer) */
  nft_id: z.string().uuid('nft_id must be a valid UUID'),
  /** Must match trade_offer.target_member_id stored on the NFT (Req 23.5, Property 24) */
  accepting_member_id: z.string().uuid('accepting_member_id must be a valid UUID'),
});

export type AcceptTradeOfferRequest = z.infer<typeof AcceptTradeOfferSchema>;

/** PUT /api/marketplace/trade/cancel */
export const CancelTradeOfferSchema = z.object({
  /** UUID of the NFT whose pending offer should be cancelled */
  nft_id: z.string().uuid('nft_id must be a valid UUID'),
  /** Must be the NFT owner or the original offerer (Req 23.9) */
  member_id: z.string().uuid('member_id must be a valid UUID'),
});

export type CancelTradeOfferRequest = z.infer<typeof CancelTradeOfferSchema>;

// ============================================
// CHALLENGE SCHEMAS
// ============================================

export const CreateChallengeSchema = z
  .object({
    account_id: z.string().uuid(),
    challenge_type: z.enum(['daily', 'weekly', 'monthly', 'special_event']),
    challenge_name: z.string().min(1).max(255),
    challenge_description: z.string().max(1000).optional(),
    goal_type: z.enum(['screen_time_reduction', 'co2_saved', 'device_usage', 'app_blocking']),
    goal_target: z.record(z.string(), z.any()),
    reward_eco_points: z.number().int().min(0).default(0),
    start_date: z.string().datetime(),
    end_date: z.string().datetime(),
    participant_member_ids: z.array(z.string().uuid()).optional(),
  })
  .refine((data) => new Date(data.end_date) > new Date(data.start_date), {
    message: 'end_date must be after start_date',
    path: ['end_date'],
  });

export const JoinChallengeSchema = z.object({
  member_id: z.string().uuid(),
});

export type CreateChallengeRequest = z.infer<typeof CreateChallengeSchema>;
export type JoinChallengeRequest = z.infer<typeof JoinChallengeSchema>;

// ============================================
// CARBON SCHEMAS
// ============================================

export const CarbonStatsQuerySchema = z
  .object({
    account_id: z.string().uuid('account_id must be a valid UUID'),
    period: z.enum(['daily', 'weekly', 'monthly', 'yearly']).default('daily'),
    member_id: z.string().uuid().optional(),
    device_id: z.string().optional(),
    start_date: z.string().datetime().optional(),
    end_date: z.string().datetime().optional(),
  })
  .refine(
    (data) =>
      !data.start_date || !data.end_date || new Date(data.end_date) >= new Date(data.start_date),
    { message: 'end_date must be after or equal to start_date' }
  );

export const CarbonLogSchema = z.object({
  device_id: z.string().min(1),
  activity_type: z.enum([
    'screen_off',
    'low_brightness',
    'wifi_off',
    'sleep_mode',
    'cloud_sync_optimized',
    'efficient_usage',
  ]),
  duration_seconds: z.number().int().min(1),
  timestamp: z.string().datetime(),
});

export const CarbonLeaderboardQuerySchema = z.object({
  account_id: z.string().uuid('account_id must be a valid UUID'),
  scope: z.enum(['family', 'global']).default('family'),
  period: z.enum(['weekly', 'monthly', 'all_time']).default('weekly'),
});

export type CarbonStatsQuery = z.infer<typeof CarbonStatsQuerySchema>;
export type CarbonLogRequest = z.infer<typeof CarbonLogSchema>;
export type CarbonLeaderboardQuery = z.infer<typeof CarbonLeaderboardQuerySchema>;

// ============================================
// CARBON OFFSET PURCHASE SCHEMA
// ============================================

/**
 * Schema for POST /api/carbon/offset/purchase
 * Task 3.7: Carbon offset marketplace
 * Requirements: 22.1-22.10
 */
export const CarbonOffsetPurchaseSchema = z.object({
  account_id: z.string().uuid('account_id must be a valid UUID'),
  member_id: z.string().uuid('member_id must be a valid UUID'),
  co2_kg: z.number().positive('co2_kg must be a positive number'),
  payment_method: z.enum(['eco_points', 'nft_trade']),
});

export type CarbonOffsetPurchaseRequest = z.infer<typeof CarbonOffsetPurchaseSchema>;

// ============================================
// WIDGET SCHEMAS
// ============================================

export const WidgetSchema = z.object({
  id: z.string(),
  type: z.string(),
  position: z.object({
    x: z.number().int().min(0),
    y: z.number().int().min(0),
  }),
  size: z.object({
    w: z.number().int().min(1),
    h: z.number().int().min(1),
  }),
  enabled: z.boolean().default(true),
  config: z.record(z.string(), z.any()).optional(),
});

export const SaveWidgetLayoutSchema = z.object({
  account_id: z.string().uuid(),
  layout: z.array(WidgetSchema),
  layout_name: z.string().max(255).optional(),
  is_default: z.boolean().default(false),
});

export type SaveWidgetLayoutRequest = z.infer<typeof SaveWidgetLayoutSchema>;

// ============================================
// VALIDATION MIDDLEWARE
// ============================================

import { Request, Response, NextFunction } from 'express';
import { logger } from '../services/logger';

/**
 * Create validation middleware for a Zod schema
 *
 * @param schema - Zod schema to validate against
 * @param source - Request source: 'body', 'query', 'params' (default: 'body')
 *
 * @returns Express middleware
 *
 * @example
 * app.post('/api/accounts', validate(CreateAccountSchema), (req, res) => { ... });
 */
export function validate(schema: z.ZodSchema, source: 'body' | 'query' | 'params' = 'body') {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req[source];
      const validated = schema.parse(data);

      // Replace the source with validated data
      req[source] = validated;

      logger.debug(`✓ Validation passed for ${source}`);
      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        logger.warn(`✗ Validation failed for ${source}:`, { issues: error.issues });

        return res.status(400).json({
          error: 'Bad Request',
          message: 'Invalid request payload',
          details: error.issues.map((err) => ({
            path: err.path.join('.'),
            message: err.message,
            code: err.code,
          })),
        });
      }

      logger.error('Unexpected validation error:', error);
      res.status(500).json({
        error: 'Internal Server Error',
        message: 'Validation failed unexpectedly',
      });
    }

    return;
  };
}

// ============================================
// EXPORT
// ============================================

export const dashboardSchemas = {
  account: {
    create: CreateAccountSchema,
    update: UpdateAccountSchema,
  },
  member: {
    invite: InviteMemberSchema,
    update: UpdateMemberSchema,
  },
  onboarding: {
    generateQR: GenerateQRSchema,
    generatePIN: GeneratePINSchema,
    verify: VerifyOnboardingSchema,
    registerDevice: RegisterDeviceSchema,
  },
  device: {
    heartbeat: DeviceHeartbeatSchema,
    update: UpdateDeviceSchema,
  },
  widget: {
    saveLayout: SaveWidgetLayoutSchema,
  },
  marketplace: {
    browseNFTs: BrowseNFTsSchema,
    purchaseNFT: PurchaseNFTSchema,
    equipNFT: EquipNFTSchema,
  },
  challenge: {
    create: CreateChallengeSchema,
    join: JoinChallengeSchema,
  },
  carbon: {
    stats: CarbonStatsQuerySchema,
    log: CarbonLogSchema,
    leaderboard: CarbonLeaderboardQuerySchema,
    offsetPurchase: CarbonOffsetPurchaseSchema,
  },
};

export default dashboardSchemas;
