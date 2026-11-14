// ============================================================================
// NEURAL MEDIA STUDIO TYPES
// ============================================================================

// ============================================================================
// API RESPONSE TYPES
// ============================================================================

export type MediaProvider = 'sovereign' | 'local' | 'stable-diffusion' | 'openai';
export type MediaSize =
  | '256x256'
  | '512x512'
  | '1024x1024'
  | '1792x1024'
  | '1024x1792'
  | 'square'
  | 'hd';
export type VideoResolution = '720p' | '1080p' | '4k' | 'draft';

export interface ImageGenerationResponse {
  id: string;
  prompt: string;
  status: string;
  image_url?: string | null;
  image_base64?: string | null;
  execution_time_ms: number;
  created_at: string;
  carbon_footprint_g?: number;
  carbon_source?: string;
}

export interface VideoGenerationResponse {
  id: string;
  prompt: string;
  status: string;
  video_url?: string | null;
  video_base64?: string | null;
  execution_time_ms: number;
  created_at: string;
  carbon_footprint_g?: number;
  carbon_source?: string;
}

export interface BatchGenerationResponse {
  success: boolean;
  total: number;
  successful: number;
  failed: number;
  results: ImageGenerationResponse[];
}

export interface QualityMetrics {
  sharpness: number;
  color_balance: number;
  composition_score: number;
  brightness: number;
  contrast: number;
}

export interface QualityCheckResponse {
  success: boolean;
  metrics: QualityMetrics;
  overall_score: number;
  timestamp: string;
}

export interface CacheStatusResponse {
  total_items: number;
  total_size_bytes: number;
  total_size_mb: number;
  hit_rate: number;
  last_cache_clear: string | null;
}

export interface ClearCacheResponse {
  success: boolean;
  items_removed: number;
}

export interface Template {
  id: string;
  name: string;
  category: 'realistic' | 'artistic' | 'abstract' | 'branding';
  prompt_template: string;
  tags: string[];
  preview_url?: string;
}

export interface TemplatesResponse {
  success: boolean;
  templates: Template[];
}

// ============================================================================
// API REQUEST TYPES (Zod schemas)
// ============================================================================

export interface ImageGenerationRequest {
  prompt: string;
  provider?: MediaProvider;
  size?: MediaSize;
  style?: string;
}

export interface VideoGenerationRequest {
  prompt: string;
  duration_seconds?: number;
  fps?: number;
  resolution?: VideoResolution;
  creative_mode?: boolean;
}

export interface BatchGenerationRequest {
  prompt: string;
  count: number;
  provider?: MediaProvider;
  size?: MediaSize;
  style?: string;
}

export interface QualityCheckRequest {
  image_url?: string;
  image_base64?: string;
  image_path?: string;
  metrics: ('sharpness' | 'color_balance' | 'composition_score' | 'brightness' | 'contrast')[];
}

export interface ClearCacheRequest {
  pattern?: string;
  full?: boolean;
}

// ============================================================================
// UI STATE TYPES
// ============================================================================

export type Tab = 'image' | 'video' | 'batch' | 'gallery' | 'templates';

export interface ImageGenerationState {
  prompt: string;
  provider: MediaProvider;
  size: MediaSize;
  style: string;
  isLoading: boolean;
  result?: ImageGenerationResponse;
  error?: string;
}

export interface VideoGenerationState {
  prompt: string;
  duration_seconds: number;
  fps: number;
  resolution: VideoResolution;
  creative_mode: boolean;
  isLoading: boolean;
  result?: VideoGenerationResponse;
  error?: string;
}

export interface BatchGenerationState {
  prompt: string;
  count: number;
  provider: MediaProvider;
  size: MediaSize;
  style: string;
  isLoading: boolean;
  result?: BatchGenerationResponse;
  error?: string;
}

export interface QualityCheckState {
  image_url: string;
  metrics: {
    sharpness: boolean;
    color_balance: boolean;
    composition_score: boolean;
    brightness: boolean;
    contrast: boolean;
  };
  isLoading: boolean;
  result?: QualityCheckResponse;
  error?: string;
}

export interface TemplatesState {
  templates: Template[];
  selectedTemplateId?: string;
  isLoading: boolean;
  error?: string;
}

// ============================================================================
// COMPONENT PROPS
// ============================================================================

export interface NeuralMediaStudioPanelProps {
  className?: string;
}

export interface ImageGeneratorProps {
  state: ImageGenerationState;
  onChange: (updates: Partial<ImageGenerationState>) => void;
  onGenerate: () => Promise<void>;
}

export interface VideoGeneratorProps {
  state: VideoGenerationState;
  onChange: (updates: Partial<VideoGenerationState>) => void;
  onGenerate: () => Promise<void>;
}

export interface BatchGeneratorProps {
  state: BatchGenerationState;
  onChange: (updates: Partial<BatchGenerationState>) => void;
  onGenerate: () => Promise<void>;
}

export interface QualityCheckerProps {
  state: QualityCheckState;
  onChange: (state: Partial<QualityCheckState>) => void;
  onCheck: () => Promise<void>;
}

export interface MediaGalleryProps {
  images: Array<{ url: string; prompt: string; timestamp: string }>;
}

export interface TemplatesTabProps {
  state: TemplatesState;
  onSelectTemplate: (template: Template) => void;
  onRefresh: () => Promise<void>;
}

// ============================================================================
// GIF GENERATION TYPES
// ============================================================================

export interface GifGenerationState {
  isRecording: boolean;
  isProcessing: boolean;
  duration: number;
  fps: number;
  width: number;
  height: number;
  quality: 'low' | 'medium' | 'high';
  effect: string;
  frames: string[];
  result: string | null;
  error: string | null;
}
