export interface StrategySection {
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  content: string;
  bullets?: { title: string; desc: string }[];
  accentColor: string;
}

export interface LATAMDifferentiator {
  concept: string;
  traditionalWay: string;
  byeButWay: string;
  whyLatam: string;
}

export interface ProductFlowStep {
  actor: 'padre' | 'hijo' | 'colaboracion';
  title: string;
  desc: string;
  action: string;
  rewardValue?: string;
}

export interface FamilyChallenge {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  durationDays: number;
  category: 'almuerzos' | 'pantallas' | 'sueño' | 'movimiento' | 'lectura' | string;
  completedParents: boolean;
  completedKids: boolean;
  status: 'active' | 'completed' | 'pending';
  isCustom?: boolean;
}

export interface KidHabit {
  id: string;
  name: string;
  category: string;
  xp: number;
  claimedToday: boolean;
}

export interface Recommendation {
  id: string;
  trigger: string;
  suggestion: string;
  tone: string; // 'empathy' | 'gamified' | 'practical'
}

export interface Testimonial {
  name: string;
  location: string;
  role: string;
  text: string;
  avatar: string;
}

export interface PricingPlan {
  name: string;
  price: string;
  period: string;
  description: string;
  features: string[];
  isPopular: boolean;
  badge?: string;
  ctaText: string;
}

// ==========================================
// NEW: MULTI-SEGMENT ENTERPRISE & B2B/B2G TYPES
// ==========================================

export type AppSegmentType =
  'enterprise' | 'hospital' | 'government' | 'office' | 'family' | 'school';

// ==========================================
// SCHOOL / INSTITUTIONAL SEGMENT TYPES
// ==========================================

/** Planes disponibles para el segmento educativo */
export type SchoolPlan = 'pilot' | 'institutional' | 'on_premise';

/** Roles que puede tener la persona que contacta desde una institución educativa */
export type InstitutionRole =
  'director' | 'tic_coordinator' | 'teacher' | 'admin' | 'ministry' | 'other';

/** Formulario de contacto institucional — usado en SchoolLanding y CorporateThankYou */
export interface InstitutionContactForm {
  name: string;
  role: InstitutionRole;
  institutionName: string;
  country: string;
  /** Cantidad aproximada de alumnos de la institución */
  studentCount: number;
  email: string;
  phone?: string;
  message?: string;
}

/** Institución educativa registrada en el sistema */
export interface SchoolInstitution {
  id: string;
  name: string;
  country: string;
  studentCount: number;
  plan: SchoolPlan;
  adminUserId: string;
  contactEmail: string;
  contactPhone?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Docente dentro de una institución */
export interface SchoolTeacher {
  id: string;
  institutionId: string;
  userId: string;
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
}

/** Aula virtual o física dentro de una institución */
export interface SchoolClassroom {
  id: string;
  institutionId: string;
  teacherId: string;
  name: string;
  grade?: string;
  subject?: string;
  isActive: boolean;
  createdAt: string;
}

/** Sesión de clase activa */
export interface ClassSession {
  id: string;
  classroomId: string;
  teacherId: string;
  teacherName: string;
  startedAt: string;
  endedAt?: string;
  isActive: boolean;
  enforcementRules: ClassroomEnforcementRule;
}

/** Dispositivo de alumno asociado a un aula */
export interface StudentDevice {
  id: string;
  classroomId: string;
  deviceId: string;
  studentName?: string;
  registeredAt: string;
  lastSeenAt?: string;
  status: 'online' | 'offline' | 'blocked';
}

/** Reglas de bloqueo para una clase */
export interface ClassroomEnforcementRule {
  blockAll: boolean;
  allowedApps?: string[];
  allowedWebsites?: string[];
  blockMessage?: string;
}

export interface EnterpriseBrandClient {
  id: string;
  brandName: string;
  logoText: string;
  badgeColor: string;
  segment: AppSegmentType;
  totalEmployees: number;
  activeFocusHours: number;
  burnoutReductionRate: number;
  ergonomicPausasCompleted: number;
  topPerkRedeemed: string;
  complianceIndex: number;
}

export interface MercadoPagoPreference {
  preferenceId: string;
  externalReference: string;
  clientName: string;
  segment: AppSegmentType;
  seatCount: number;
  currency: string;
  amountPerSeat: number;
  totalAmount: number;
  discountApplied: number;
  initPointUrl: string;
  status: 'pending' | 'approved' | 'in_process' | 'rejected' | 'active';
  createdAt: string;
}

export interface BackendEndpointSpec {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  summary: string;
  module:
    | 'Auth'
    | 'Focus & Ergonomics'
    | 'Mobile Sync & Health'
    | 'Perks & Rewards'
    | 'Mercado Pago Webhook'
    | 'Analytics & Compliance'
    | 'Decentralized Referrals & Network'
    | string;
  requestPayload?: string;
  responseExample: string;
}

export type SentimentStatus = 'energized' | 'balanced' | 'neutral' | 'fatigued' | 'overwhelmed';

export interface SentimentPulseEntry {
  id: string;
  userId: string;
  userName: string;
  role: 'employee' | 'parent' | 'kid';
  organizationOrFamily: string;
  status: SentimentStatus;
  primaryTag: string;
  comment?: string;
  aiRecommendation: string;
  timestamp: string;
}

export interface CorporateQuickStartConfig {
  companyName: string;
  segment: AppSegmentType;
  totalSeats: number;
  adminEmail: string;
  focusBlockMinutes: number;
  enableCurfew: boolean;
  curfewStartTime: string;
  selectedChallenges: string[];
  perksMonthlyBudgetCoin: number;
  departmentsTracked: string[];
  // ESG & Carbon Footprint Goals
  co2TargetTonsAnnual?: number;
  co2CommuteReductionDays?: number;
  co2DataCenterEnergyGoal?: 'moderate' | 'aggressive' | 'net_zero';
}

export interface DepartmentWellnessMetrics {
  department: string;
  employeeCount: number;
  avgFocusHoursWeek: number;
  ergonomicPausasCompleted: number;
  burnoutRiskPercentage: number;
  topSentiment: string;
}

// ==========================================
// APP-LEVEL TYPES (Onboarding, Forms, Challenges)
// ==========================================

export interface OnboardingData {
  name: string;
  [key: string]: unknown;
}

export interface CorporateFormData {
  name: string;
  email: string;
  company: string;
  role: string;
}

export interface CustomChallenge {
  id?: string;
  title?: string;
  description?: string;
  [key: string]: unknown;
}

// ==========================================
// SWARM TYPES
// ==========================================

export type SwarmAutonomyLevel = 'manual' | 'assisted' | 'autonomous' | 'shadow';

export interface SwarmDecision {
  id: string;
  decision_id?: string;
  timestamp: string;
  created_at_ms?: number;
  autonomyLevel: SwarmAutonomyLevel;
  decision: string;
  action_proposed?: string;
  confidence: number;
  explanation?: {
    summary?: string;
    details?: string;
    reasoning?: string;
  };
  pending_approval?: boolean;
  was_executed?: boolean;
  approved?: boolean;
  device_id?: string;
  tenant_id?: string;
  // Alias for compatibility
  decisionId?: string;
  createdAtMs?: number;
}

export interface SwarmDecisionHistory {
  decisions: SwarmDecision[];
  total: number;
  limit: number;
  offset: number;
}

export interface SwarmAutonomyState {
  level: SwarmAutonomyLevel;
  last_updated: string;
  confidence_threshold: number;
}

export interface SwarmError {
  error: string;
  status: number;
  details?: string;
}

// ==========================================
// MARKETING SCHEMA TYPES
// ==========================================

export type Platform =
  | 'x'
  | 'linkedin'
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'facebook'
  | 'discord'
  | 'telegram'
  | 'reddit'
  | 'email';
export type ContentType = 'text' | 'image' | 'video' | 'carousel' | 'thread' | 'article';
export type Tone = 'formal' | 'casual' | 'technical' | 'friendly' | 'inspiring' | 'urgent';
export type CTA =
  'referral' | 'signup' | 'feature_demo' | 'community' | 'download' | 'event' | 'webinar';
export type Segment = 'enterprise' | 'hospital' | 'government' | 'office' | 'family' | 'school';

export interface VisualRequirements {
  style: string; // 'cinematic' | 'minimalist' | 'vibrant' | 'corporate'
  colors: string[]; // hex codes
  aspect_ratio: string; // '16:9' | '9:16' | '1:1' | '4:3'
}

export interface CopyVariant {
  tone: Tone;
  text: string;
}

export interface ContentBrief {
  id: string;
  segment: Segment;
  content_type: ContentType;
  topic: string;
  tone: Tone;
  cta: CTA;
  platforms: Platform[];
  estimated_engagement: number; // 0.0-1.0
  suggested_time: Date;
  suggested_timezone: string;
  copy_template: string; // 500 chars max
  copy_variants?: CopyVariant[];
  visual_requirements: VisualRequirements;
  created_at: Date;
  expires_at: Date;
}

export interface PublishResult {
  platform: Platform;
  post_id: string;
  url: string;
  published_at: Date;
}

export interface PlaybookConfig {
  segment: Segment;
  minRewardMultiplier: number;
  maxRewardMultiplier: number;
  incentiveMessage: string;
  bonusThresholds: Array<{ referralCount: number; bonusPercentage: number }>;
}

export interface RewardPackage {
  referrerReward: number;
  referredReward: number;
  totalValue: number;
  multiplier: number;
  validUntil: Date;
}
