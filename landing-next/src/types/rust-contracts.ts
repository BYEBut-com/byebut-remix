/**
 * Rust-Generated TypeScript Contracts
 * 
 * These types are automatically generated from Rust Sidecar structures.
 * Do not modify manually - they are synced from Rust.
 * 
 * Source: rust-sidecar/src/modules/orchestrator.rs
 * Source: rust-sidecar/src/modules/multi_product_pricing_engine.rs
 * Source: rust-sidecar/src/modules/tenant_router.rs
 */

// ============================================
// MULTI-PRODUCT PRICING ENGINE CONTRACTS
// ============================================

/**
 * Product types in the ByeBut universe
 */
export enum ProductType {
  FamilyDigital = "family_digital",
  SchoolEducation = "school_education",
  EnterpriseCorporate = "enterprise_corporate",
  GovernmentPublic = "government_public",
  HealthcareHospital = "healthcare_hospital",
  CasinoEcoDimming = "casino_eco_dimming",
  RetailCommerce = "retail_commerce",
  OfficeProductivity = "office_productivity",
}

/**
 * Subscription tiers
 */
export enum SubscriptionTier {
  Free = "free",
  Basic = "basic",
  Premium = "premium",
  Enterprise = "enterprise",
  Custom = "custom",
}

/**
 * Billing cycles
 */
export enum BillingCycle {
  Monthly = "monthly",
  Annual = "annual",
  OneTime = "one_time",
  PerformanceBased = "performance_based",
}

/**
 * Subscription status
 */
export enum SubscriptionStatus {
  Active = "active",
  Trial = "trial",
  PastDue = "past_due",
  Cancelled = "cancelled",
  Expired = "expired",
}

/**
 * Pricing configuration per product
 */
export interface ProductPricing {
  product_type: ProductType;
  currency: string;
  tiers: Record<SubscriptionTier, TierConfig>;
  supported_cycles: BillingCycle[];
  custom_pricing_enabled: boolean;
}

/**
 * Tier configuration
 */
export interface TierConfig {
  price_usd: number;
  description: string;
  features: string[];
  max_users: number | null;
  billing_cycles: BillingCycle[];
  trial_days: number | null;
}

/**
 * User subscription state
 */
export interface UserSubscription {
  user_id: string;
  product_type: ProductType;
  tier: SubscriptionTier;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  started_at: string;
  expires_at: string | null;
  auto_renew: boolean;
}

/**
 * Pricing calculation request
 */
export interface PricingRequest {
  product_type: ProductType;
  tier: SubscriptionTier;
  billing_cycle: BillingCycle;
  user_count: number;
  currency: string;
}

/**
 * Pricing calculation response
 */
export interface PricingResponse {
  product_type: ProductType;
  tier: SubscriptionTier;
  billing_cycle: BillingCycle;
  price_usd: number;
  price_local: number;
  currency: string;
  discount_pct: number | null;
  trial_available: boolean;
  trial_days: number | null;
}

// ============================================
// TENANT ROUTER CONTRACTS
// ============================================

/**
 * Subdomain to product mapping
 */
export interface SubdomainMapping {
  subdomain: string;
  product_type: ProductType;
  tenant_id: string;
  custom_domain: string | null;
}

/**
 * Tenant information
 */
export interface TenantInfo {
  tenant_id: string;
  product_type: ProductType;
  organization_id: string;
  branding: TenantBranding;
  configuration: TenantConfiguration;
}

/**
 * Tenant branding
 */
export interface TenantBranding {
  company_name: string;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  custom_css: string | null;
}

/**
 * Tenant configuration
 */
export interface TenantConfiguration {
  features_enabled: string[];
  max_users: number;
  storage_mode: string;
  api_rate_limit: number;
  custom_integrations: string[];
}

/**
 * Custom domain registration request
 */
export interface CustomDomainRequest {
  custom_domain: string;
  subdomain: string;
}

// ============================================
// ORIGINAL ORCHESTRATOR CONTRACTS
// ============================================

/**
 * User flow states - canonical truth for all frontends
 */
export enum FlowState {
  LandingVisitor = "landing_visitor",
  SignupInitiated = "signup_initiated",
  Registered = "registered",
  OnboardingStarted = "onboarding_started",
  OnboardingWelcome = "onboarding_welcome",
  OnboardingDeviceSetup = "onboarding_device_setup",
  OnboardingRulesSetup = "onboarding_rules_setup",
  OnboardingChildProfile = "onboarding_child_profile",
  OnboardingTutorial = "onboarding_tutorial",
  OnboardingCompleted = "onboarding_completed",
  DashboardActive = "dashboard_active",
  Suspended = "suspended",
  Deleted = "deleted",
}

/**
 * Complete user onboarding state
 */
export interface UserOnboardingState {
  user_id: string;
  current_state: FlowState;
  state_history: StateTransition[];
  preferences: UserPreferences;
  onboarding_data: OnboardingData;
  completed_at: string | null;
  updated_at: string;
}

/**
 * State transition record
 */
export interface StateTransition {
  from: FlowState;
  to: FlowState;
  timestamp: string;
  trigger: TransitionTrigger;
}

/**
 * What caused the state transition
 */
export enum TransitionTrigger {
  UserAction = "user_action",
  SystemAutomated = "system_automated",
  AdminOverride = "admin_override",
  TimeBased = "time_based",
}

/**
 * User preferences
 */
export interface UserPreferences {
  language: string;
  timezone: string;
  notifications_enabled: boolean;
  theme: string;
}

/**
 * Onboarding data
 */
export interface OnboardingData {
  family_name: string | null;
  device_code: string | null;
  device_connected: boolean;
  basic_rules: BasicRules;
  child_profile: ChildProfile | null;
}

/**
 * Basic rules configuration
 */
export interface BasicRules {
  curfew_enabled: boolean;
  curfew_time: string;
  app_limits_enabled: boolean;
}

/**
 * Child profile
 */
export interface ChildProfile {
  name: string;
  age: number;
  device_type: string;
}

/**
 * API Response wrapper
 */
export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: string | null;
}

/**
 * Initialize user request
 */
export interface InitializeUserRequest {
  user_id: string;
  preferences: UserPreferences;
}

/**
 * Transition user request
 */
export interface TransitionRequest {
  user_id: string;
  to_state: FlowState;
  trigger: TransitionTrigger;
}

/**
 * Update onboarding data request
 */
export interface UpdateOnboardingDataRequest {
  user_id: string;
  onboarding_data: OnboardingData;
}

/**
 * Can access response
 */
export interface CanAccessResponse {
  can_access: boolean;
}