# Diseño Técnico: Neural Media Studio

**Feature**: `neural-media-studio`  
**Owner**: Kiro  
**Status**: Diseño Técnico - Actualizado (Post-Review)  
**Date**: 2026-10-13

---

## 1. Arquitectura General

### 1.1 Layer Diagram

```
┌─────────────────────────────────────────────────────────────┐
│  Next.js (React 19, App Router)                             │
│  - NeuralMediaStudioPanel.tsx (IDE Dashboard Panel)         │
│  - ImageGenerator, VideoGenerator, QualityChecker, etc.     │
│  - Dark theme #0B0F19, Monaco font                          │
└────────────────────┬────────────────────────────────────────┘
                     │
                     │ HTTP/1.1 (Express)
                     │ JSON/REST (Zod schemas)
                     │ Retry (3 attempts, exponential backoff)
                     │ Rate Limit (10 req/min DALL-E 3)
                     ▼
┌─────────────────────────────────────────────────────────────┐
│  Express.js (Node.js, port 3002)                            │
│  - neural_media.ts (Express routes)                         │
│  - authenticatedFetch → Rust sidecar                        │
│  - Rate limiting middleware (Redis/in-memory)               │
│  - Circuit breakers (CLOSED/OPEN/HALF_OPEN)                 │
└────────────────────┬────────────────────────────────────────┘
                     │
                     │ HTTP/1.1 (Actix-Web)
                     │ JSON/REST
                     │ Circuit Breakers (5 failures, 30s timeout)
                     ▼
┌─────────────────────────────────────────────────────────────┐
│  Rust Sidecar (Actix-Web, port 8080)                        │
│  - neural_media.rs (7 REST endpoints)                       │
│  - NeuralMediaState (ImageGenerator, LocalGenerator, ...)   │
│  - MediaCache (filesystem)                                  │
│  - QualityChecker (5 metrics)                               │
└─────────────────────────────────────────────────────────────┘
```

### 1.2 Data Flow

```
User Request (Next.js)
  ↓
[Express] Validate Zod schema → [Express] Rate limit check
  ↓
[Express] Circuit breaker check → [Express] authenticatedFetch
  ↓
[Rust] neural_media handler → [Rust] Check cache (if image)
  ↓
[Rust] Generate (DALL-E 3 / local / ffmpeg) → [Rust] Quality check
  ↓
[Rust] Store to cache → [Rust] Predictions Engine (async) → [Express] Response
  ↓
[Express] Streaming updates (SSE/WebSocket for long operations)
  ↓
[Next.js] Display result + metrics + gallery
```

---

## 2. Rust Sidecar API (neural_media.rs)

### 2.1 State Management

```rust
use std::sync::Arc;
use crate::modules::media_generation::{
    ImageGenerator, LocalImageGenerator, VideoGenerator, MediaCache,
    QualityChecker, GenerationRequest, MediaGenerationResult,
    VideoRequest, VideoResult, MediaCacheEntry,
};

pub struct NeuralMediaState {
    pub image_generator: Arc<ImageGenerator>,
    pub local_generator: Arc<LocalImageGenerator>,
    pub video_generator: Arc<VideoGenerator>,
    pub cache: Arc<MediaCache>,
    pub quality_checker: Arc<QualityChecker>,
}

impl NeuralMediaState {
    pub fn new() -> Self {
        Self {
            image_generator: Arc::new(ImageGenerator::new()),
            local_generator: Arc::new(LocalImageGenerator::new()),
            video_generator: Arc::new(VideoGenerator::new()),
            cache: Arc::new(MediaCache::new()),
            quality_checker: Arc::new(QualityChecker::new()),
        }
    }
}
```

**NOTA CRÍTICA 1 (ffmpeg)**: Video generation usa `ffmpeg` como binary dependency. Verificar que esté instalado en system PATH. Si no, error claro con link de download.

### 2.2 API Endpoints (7 endpoints REST)

| Method | Path                        | Description                           | Request Body             | Response                  |
| ------ | --------------------------- | ------------------------------------- | ------------------------ | ------------------------- |
| POST   | `/api/media/generate-image` | Generate image with DALL-E 3 or local | `ImageGenerationRequest` | `ImageGenerationResponse` |
| POST   | `/api/media/generate-video` | Generate video with ffmpeg + frames   | `VideoGenerationRequest` | `VideoGenerationResponse` |
| POST   | `/api/media/batch-generate` | Batch generation (parallel)           | `BatchGenerationRequest` | `BatchGenerationResponse` |
| POST   | `/api/media/quality-check`  | Quality check from base64             | `QualityCheckRequest`    | `QualityCheckResponse`    |
| GET    | `/api/media/cache-status`   | Cache stats and entries               | -                        | `CacheStatusResponse`     |
| POST   | `/api/media/clear-cache`    | Clear cache by pattern                | `ClearCacheRequest`      | `ClearCacheResponse`      |
| GET    | `/api/media/templates`      | Get brand templates                   | -                        | `TemplatesResponse`       |

### 2.3 Request/Response Types (Rust)

```rust
// === Image Generation ===

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationRequest {
    pub prompt: String,                    // Max 1000 chars
    pub provider: String,                  // "openai" | "local" | "stable-diffusion"
    pub size: String,                      // "256x256" | "512x512" | "1024x1024" | "1792x1024" | "1024x1792"
    pub style: Option<String>,             // "photorealistic" | "digital art" | "minimalist"
    pub context: Option<String>,           // RAG context for Hybrid RAG integration
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImageGenerationResponse {
    pub result: MediaGenerationResult,     // Base64 image + metadata
    pub quality_metrics: QualityMetrics,   // 5 metrics + overall_score
    pub cached: bool,                      // true if from cache
    pub execution_time_ms: u64,            // Total execution time
}

// === Video Generation ===

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationRequest {
    pub prompt: String,                    // Max 500 chars
    pub duration_seconds: u32,             // 1-60
    pub fps: u32,                          // 24-60
    pub resolution: String,                // "720p" | "1080p" | "4k"
    pub frames_per_second: u32,            // 1-60
}

#[derive(Debug, Serialize, Deserialize)]
pub struct VideoGenerationResponse {
    pub result: VideoResult,               // Video path + metadata
    pub execution_time_ms: u64,            // Total execution time
}

// === Quality Metrics ===

#[derive(Debug, Serialize, Deserialize)]
pub struct QualityMetrics {
    pub sharpness: f64,                    // 0.0-1.0
    pub color_balance: f64,                // 0.0-1.0
    pub composition_score: f64,            // 0.0-1.0
    pub brightness: f64,                   // 0.0-1.0
    pub contrast: f64,                     // 0.0-1.0
    pub overall_score: f64,                // Weighted average
}

// === Cache ===

#[derive(Debug, Serialize, Deserialize)]
pub struct CacheStatusResponse {
    pub total_entries: usize,
    pub total_size_bytes: u64,
    pub hit_rate: f64,                     // 0.0-1.0
    pub oldest_entry: Option<DateTime<Utc>>,
    pub newest_entry: Option<DateTime<Utc>>,
}

// === Templates ===

#[derive(Debug, Serialize, Deserialize)]
pub struct BrandTemplate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub prompt_template: String,           // With {{PRODUCT}}, {{BRAND}} variables
    pub default_style: String,
    pub default_size: String,
}
```

### 2.4 Circuit Breakers Configuration

| Parameter          | Value     | Justificación                                   |
| ------------------ | --------- | ----------------------------------------------- |
| Failure threshold  | 5         | after 5 consecutive failures, open circuit      |
| Timeout            | 30s       | DALL-E 3 generation max time                    |
| Retry attempts     | 3         | with exponential backoff (100ms, 200ms, 400ms)  |
| Half-open requests | 1         | after timeout, allow 1 request to test recovery |
| State persistence  | In-memory | No Redis needed (stateless restart)             |

**NOTA CRÍTICA 2 (DALL-E 3 secrets)**: API key management via `OPENAI_API_KEY` env var. Validar disponibilidad antes de request. Si falta, error claro: `Error: OPENAI_API_KEY env var not set`.

---

## 3. Express.js Proxy (neural_media.ts)

### 3.1 Zod Schemas (Validation Layer)

```typescript
import { z } from 'zod';

// === Image Generation Schema ===

const ImageGenerationSchema = z.object({
  prompt: z.string().min(1).max(1000),
  provider: z.enum(['openai', 'local', 'stable-diffusion']),
  size: z.enum(['256x256', '512x512', '1024x1024', '1792x1024', '1024x1792']),
  style: z.string().optional(),
  context: z.string().optional(),
});

// === Video Generation Schema ===

const VideoGenerationSchema = z.object({
  prompt: z.string().min(1).max(500),
  duration_seconds: z.number().int().min(1).max(60),
  fps: z.number().int().min(24).max(60),
  resolution: z.enum(['720p', '1080p', '4k']),
  frames_per_second: z.number().int().min(1).max(60),
});

// === Quality Check Schema ===

const QualityCheckSchema = z.object({
  image_data: z.string(), // Base64
  image_id: z.string(),
});

// === Clear Cache Schema ===

const ClearCacheSchema = z.object({
  pattern: z.string().optional(),
});
```

### 3.2 Rate Limiting Configuration

| Parameter | Value                                | Implementation                          |
| --------- | ------------------------------------ | --------------------------------------- |
| Limit     | 10 requests/minute                   | per user (via JWT sub claim)            |
| Storage   | Redis (production) / In-memory (dev) | Configurable via `RATE_LIMIT_STORE` env |
| Window    | Rolling                              | sliding window counter                  |
| Response  | 429 Too Many Requests                | with `Retry-After` header               |

### 3.3 Circuit Breaker Integration

```typescript
import { createCircuitBreaker } from '../services/rustBridge';

const openAIImageBreaker = createCircuitBreaker({
  name: 'openai-image',
  failureThreshold: 5,
  timeout: 30000,
  retryDelay: 1000,
  halfOpenRequests: 1,
});

const expressRustBreaker = createCircuitBreaker({
  name: 'express-rust',
  failureThreshold: 5,
  timeout: 30000,
  retryDelay: 1000,
  halfOpenRequests: 1,
});
```

---

## 4. Next.js UI (NeuralMediaStudioPanel)

### 4.1 Component Hierarchy

```
NeuralMediaStudioPanel (tabs container)
├── TabButton (Image, Video, Batch, Gallery, Templates)
├── ImageGenerator (prompt, provider, size, style, context, generate)
├── VideoGenerator (prompt, duration, fps, resolution, generate)
├── QualityChecker (5 metrics, thresholds, suggestions)
├── MediaGallery (responsive grid, preview, export)
└── TemplatesTab (template grid, variable substitution)
```

### 4.2 TypeScript Types

```typescript
export type MediaProvider = 'openai' | 'local' | 'stable-diffusion';

export type ImageSize = '256x256' | '512x512' | '1024x1024' | '1792x1024' | '1024x1792';

export type VideoResolution = '720p' | '1080p' | '4k';

export interface MediaGenerationResult {
  id: string;
  media_type: 'image' | 'video';
  provider: MediaProvider;
  url?: string;
  base64_data?: string; // For images only
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface QualityMetrics {
  sharpness: number;
  color_balance: number;
  composition_score: number;
  brightness: number;
  contrast: number;
  overall_score: number;
}

export interface VideoResult {
  id: string;
  video_path: string;
  duration_seconds: number;
  fps: number;
  resolution: VideoResolution;
  metadata: Record<string, unknown>;
}

export interface BrandTemplate {
  id: string;
  name: string;
  description: string;
  prompt_template: string;
  default_style: string;
  default_size: ImageSize;
}
```

### 4.3 Quality Thresholds

| Score Range | Label      | Action                       |
| ----------- | ---------- | ---------------------------- |
| ≥ 0.9       | Excellent  | No action needed             |
| ≥ 0.7       | Good       | Minor improvements suggested |
| ≥ 0.5       | Acceptable | Review before distribution   |
| < 0.5       | Poor       | Regenerate or manual edit    |

---

## 5. Critical Integrations

### 5.1 ffmpeg Dependency (RF02.3)

**Configuration**:

```rust
// Rust sidecar/Cargo.toml
[dependencies]
ffmpeg = "5.1" // Or system ffmpeg via std::process
```

**Runtime Check**:

```rust
// In neural_media.rs:generate_video handler
fn check_ffmpeg_availability() -> Result<(), String> {
    let output = Command::new("ffmpeg").arg("-version").output();
    match output {
        Ok(_) => Ok(()),
        Err(_) => Err("ffmpeg not found in PATH. Install from https://ffmpeg.org/download.html".to_string()),
    }
}
```

**Express Proxy**:

```typescript
// server/routes/neural_media.ts
router.post('/generate-video', async (req, res) => {
  try {
    // Check ffmpeg availability via Rust
    const response = await authenticatedFetch(...);
    // ...
  } catch (error) {
    if (error.message.includes('ffmpeg not found')) {
      return res.status(500).json({
        error: 'ffmpeg not available',
        message: 'Install ffmpeg from https://ffmpeg.org/download.html',
      });
    }
    // ...
  }
});
```

### 5.2 DALL-E 3 API Key Management

**Environment Variable**:

```bash
# .env.example
OPENAI_API_KEY=sk-... # Required for DALL-E 3 generation
```

**Validation**:

```rust
// In neural_media.rs:generate_image handler
fn validate_openai_key() -> Result<(), String> {
    let api_key = std::env::var("OPENAI_API_KEY");
    match api_key {
        Ok(key) if !key.is_empty() => Ok(()),
        _ => Err("OPENAI_API_KEY env var not set".to_string()),
    }
}
```

**Express Proxy**:

```typescript
// server/routes/neural_media.ts
router.post('/generate-image', async (req, res) => {
  if (req.body.provider === 'openai' && !process.env.OPENAI_API_KEY) {
    return res.status(500).json({
      error: 'OPENAI_API_KEY missing',
      message: 'Set OPENAI_API_KEY env var for DALL-E 3 generation',
    });
  }
  // ...
});
```

### 5.3 Predictions Engine Integration

**Endpoint**: `POST /api/predictions/analyze`

**Request**:

```typescript
{
  media_type: 'image' | 'video',
  provider: 'openai' | 'local',
  quality_score: 0.85,
  prompt_hash: 'sha256(prompt)',
  resolution: '1024x1024' | '1080p',
}
```

**Response**:

```typescript
{
  engagement_score: 0.72,
  reach_pred: 15000,
  conversion_pred: 0.035,
  roi_pred: 2.4,
  prediction_confidence: 0.88,
}
```

**Graceful Degradation**:

```rust
// In neural_media.rs:generate_image handler
// Send to predictions engine (async, non-blocking)
let _ = predictions_engine.send_prediction(media_metadata).await;
// Continue without predictions if engine unavailable
```

---

## 6. Performance Budget

| Metric                | Target  | p95 Method                           |
| --------------------- | ------- | ------------------------------------ |
| DALL-E 3 generation   | < 3s    | Measure from request to response     |
| Video generation (5s) | < 5s    | Measure from request to file ready   |
| Quality check         | < 200ms | Measure from image data to metrics   |
| Cache hit             | < 50ms  | Measure from GET cache to response   |
| UI render             | 60fps   | Measure with React DevTools Profiler |

**Monitoring**:

- Use `std::time::Instant` in Rust for precise timing
- Log `execution_time_ms` in all endpoints
- Dashboard: track avg, p50, p95, p99 over time

---

## 7. Testing Strategy

### 7.1 Rust Unit Tests (neural_media.rs)

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_image_generation_with_cached_key() {
        let state = NeuralMediaState::new();
        // Test cache key generation
        let cache_key = format!("image:openai:1024x1024:test prompt");
        assert_eq!(cache_key, "image:openai:1024x1024:test prompt");
    }

    #[test]
    fn test_quality_score_monotonicity() {
        // Property 3: if individual metrics improve, overall_score must not decrease
        let metrics1 = QualityMetrics { sharpness: 0.5, ..default() };
        let metrics2 = QualityMetrics { sharpness: 0.7, ..default() };
        assert!(metrics2.overall_score >= metrics1.overall_score);
    }
}
```

### 7.2 Express Integration Tests (neural_media.test.ts)

```typescript
describe('POST /api/v1/media/generate-image', () => {
  it('should return 429 when rate limit exceeded', async () => {
    // Mock rate limiter
    jest.spyOn(rateLimiter, 'isRateLimited').mockReturnValue(true);

    const response = await request(app).post('/api/v1/media/generate-image').send(validPayload);
    expect(response.status).toBe(429);
    expect(response.body).toHaveProperty('retry_after');
  });

  it('should return 500 when ffmpeg not available', async () => {
    // Mock ffmpeg check
    jest.spyOn(ffmpegChecker, 'check').mockImplementation(() => {
      throw new Error('ffmpeg not found');
    });

    const response = await request(app).post('/api/v1/media/generate-video').send(validPayload);
    expect(response.status).toBe(500);
    expect(response.body.message).toMatch(/ffmpeg not found/);
  });
});
```

### 7.3 E2E Tests (Playwright)

```typescript
test('should display quality metrics when image generated', async ({ page }) => {
  await page.goto('/ide');
  await page.click('button:has-text("Neural Media Studio")');
  await page.fill('textarea[placeholder="Describe the image"]', 'A beautiful sunset');
  await page.click('button:has-text("Generate Image")');

  await expect(page.locator('[data-testid="quality-score"]')).toBeVisible();
  await expect(page.locator('[data-testid="quality-score"]')).toHaveText(/^[0-9]+\%$/);
});
```

---

## 8. IDE Dashboard Integration

### 8.1 IDEDashboard.tsx Integration

```typescript
import { NeuralMediaStudioPanel } from './NeuralMediaStudioPanel';

const SIDE_PANELS = [
  // ... existing panels
  {
    id: 'neural-media-studio',
    label: 'Neural Media Studio',
    icon: ImageIcon, // from lucide-react
    component: NeuralMediaStudioPanel,
  },
];
```

### 8.2 Lazy Loading Configuration

```typescript
const NeuralMediaStudioPanel = dynamic(
  () => import('./NeuralMediaStudioPanel').then((m) => ({ default: m.NeuralMediaStudioPanel })),
  {
    loading: () => (
      <div className="p-4 text-xs font-mono text-slate-400">
        Cargando Neural Media Studio...
      </div>
    ),
    ssr: false,
  }
);
```

---

## 9. Accessibility Requirements

| Requirement         | Implementation                               |
| ------------------- | -------------------------------------------- |
| ARIA labels         | `aria-label="Generate Image"` on all buttons |
| Keyboard navigation | `Tab` order: inputs → buttons → gallery      |
| Screen reader       | `role="alert"` for error messages            |
| High contrast       | Detect system preference, toggle if needed   |
| Focus management    | `autoFocus` on first input after tab switch  |

---

## 10. Internationalization

```typescript
// src/lib/i18n/neural-media-i18n.ts
export const translations = {
  en: {
    generateButton: 'Generate Image',
    qualityScore: 'Quality Score',
    // ...
  },
  es: {
    generateButton: 'Generar Imagen',
    qualityScore: 'Puntuación de Calidad',
    // ...
  },
};
```

---

## 11. Security Considerations

| Concern          | Mitigation                                     |
| ---------------- | ---------------------------------------------- |
| API keys         | Never log or expose `OPENAI_API_KEY` in errors |
| Input validation | Zod schemas on all Express endpoints           |
| XSS prevention   | React escapes all string content by default    |
| Rate limiting    | 10 req/min per user (JWT sub)                  |
| Circuit breakers | Prevent cascade failures                       |

---

## 12. Deployment Checklist

- [ ] `ffmpeg` installed in system PATH (or Rust ffmpeg crate dependency)
- [ ] `OPENAI_API_KEY` set in production environment
- [ ] Redis configured for rate limiting (or use in-memory for dev)
- [ ] Rust circuit breakers compiled with `--release`
- [ ] Express proxy health check: `GET /health/neural-media`
- [ ] Next.js panel mounted in IDEDashboard.tsx
- [ ] Quality thresholds tested with sample images
- [ ] Cache persistence verified with filesystem writes

---

**Estado**: Diseño técnico completo (actualizado post-review)  
**Siguiente paso**: Tasks.md (ya creado)  
**Dueño**: Kiro  
**Última actualización**: 2026-10-13
