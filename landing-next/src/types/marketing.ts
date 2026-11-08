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

export interface PlatformMetrics {
  id: string;
  post_id: string;
  platform: 'x' | 'instagram' | 'youtube' | 'linkedin' | 'tiktok' | 'facebook';
  impressions: number;
  clicks: number;
  shares: number;
  engagement_rate: number;
  timestamp: Date | string;
  created_at?: Date | string;
}

export interface MarketingPost {
  id: string;
  campaign_id: string;
  platform: Platform;
  content_type: ContentType;
  post_id: string;
  url: string;
  published_at: Date;
  created_at: Date;
}
