// ============================================================================
// NEURAL MEDIA STUDIO TYPES
// ============================================================================

// ============================================================================
// API RESPONSE TYPES
// ============================================================================

export interface ImageGenerationResponse {
  success: boolean;
  image_url?: string;
  image_base64?: string;
  prompt_used: string;
  model: string;
  duration_ms: number;
  cache_hit?: boolean;
}

export interface VideoGenerationResponse {
  success: boolean;
  video_url?: string;
  video_base64?: string;
  prompt_used: string;
  duration_seconds: number;
  fps: number;
  width: number;
  height: number;
  duration_ms: number;
  cache_hit?: boolean;
}

export interface BatchGenerationResponse {
  success: boolean;
  batch_id: string;
  total: number;
  successful: number;
  failed: number;
  results: Array<{
    index: number;
    success: boolean;
    image_url?: string;
    error?: string;
  }>;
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
  model?: 'dall-e-3' | 'stable-diffusion-xl' | 'local-flux' | 'local-aura-view';
  width?: number;
  height?: number;
  quality?: 'standard' | 'hd';
  style?: 'vivid' | 'natural';
  seed?: number;
  use_cache?: boolean;
}

export interface VideoGenerationRequest {
  prompt: string;
  duration_seconds: number;
  fps?: number;
  width?: number;
  height?: number;
  model?: 'gemini-2.0-flash-exp' | 'stable-video-diffusion' | 'local-video-gen';
  seed?: number;
  use_cache?: boolean;
}

export interface BatchGenerationRequest {
  prompt: string;
  count: number;
  model?: 'dall-e-3' | 'stable-diffusion-xl' | 'local-flux';
  width?: number;
  height?: number;
  quality?: 'standard' | 'hd';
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
  model: 'dall-e-3' | 'stable-diffusion-xl' | 'local-flux' | 'local-aura-view';
  width: number;
  height: number;
  quality: 'standard' | 'hd';
  style: 'vivid' | 'natural';
  seed: number;
  use_cache: boolean;
  isLoading: boolean;
  result?: ImageGenerationResponse;
  error?: string;
}

export interface VideoGenerationState {
  prompt: string;
  duration_seconds: number;
  fps: number;
  width: number;
  height: number;
  model: 'gemini-2.0-flash-exp' | 'stable-video-diffusion' | 'local-video-gen';
  seed: number;
  use_cache: boolean;
  isLoading: boolean;
  result?: VideoGenerationResponse;
  error?: string;
}

export interface BatchGenerationState {
  prompt: string;
  count: number;
  model: 'dall-e-3' | 'stable-diffusion-xl' | 'local-flux';
  width: number;
  height: number;
  quality: 'standard' | 'hd';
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
