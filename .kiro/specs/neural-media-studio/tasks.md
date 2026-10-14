# Implementation Plan: Neural Media Studio

## Overview

Esta implementación sigue el patrón "Integración Backend-First" para un panel IDE interno (no expuesto al usuario final). La arquitectura propuesta:

1. **Rust Sidecar (T1-T2, T9-T10, T14-T15)**: API REST con 7 endpoints + estado con circuit breakers + quality checker + cache
2. **Express Proxy (T3-T4, T13)**: Zod schemas + rate limiting + authenticatedFetch a Rust + ffmpeg check + API key validation
3. **TypeScript Types (T5)**: Interfaces completas para tipado estricto
4. **Next.js UI (T6-T8)**: Componente React con 5 tabs, lazy loading, dark theme #0B0F19
5. **Batch, Templates, Predictions (T11-T12)**: Features adicionales
6. **Streaming, Analytics, i18n (T16-T19)**: Nice-to-have post-MVP
7. **Testing (T20)**: Cobertura completa

**Dependencias críticas**:

- T1,T2 → T3 (Rust API before Express proxy)
- T3,T5 → T6 (Express types and Rust endpoints before React UI)
- T6 → T7 (Main component before subcomponents)
- T6,T7 → T8 (Components before dashboard integration)
- **NEW CRITICAL**: ffmpeg check → T1,T3 (runtime validation required before video generation)
- **NEW CRITICAL**: DALL-E 3 key validation → T1,T3 (API key required before OpenAI calls)

**NEW CRITICAL FIXES (post-review)**:

- **ffmpeg dependency**: Runtime check en Rust con error claro + download link
- **DALL-E 3 secrets**: API key en `OPENAI_API_KEY` env var. Validation before request. Error claro si falta
- **Video generation logic**: ffmpeg + image crate frames. Streaming updates (SSE/WebSocket). Cleanup temp files
- **Performance testing**: p95 metrics (DALL-E <3s, video <5s, quality <200ms, cache <50ms)

## Tasks

- [ ] 1. Rust API: Crear neural_media.rs con 7 endpoints
  - Implementar endpoints: generate-image, generate-video, batch-generate, quality-check, cache-status, clear-cache, templates
  - **CRITICAL: Video generation must include runtime ffmpeg check with clear error + download link**
  - **CRITICAL: DALL-E 3 provider must validate OPENAI_API_KEY before request**
  - Implementar NeuralMediaState con circuit breakers (5 failures, 30s timeout, retry 3, backoff 100ms/200ms/400ms)
  - _Requirements: 1, 2, 3, 4, 5, 7, 11_
  - _Test: Unit tests Rust_

- [ ]* 1.1 Write unit tests for neural_media endpoints
  - **Property 7: Error Message Safety** — Error responses must not include stack traces or internal paths
  - **Validates: Requirements 10.5**

- [ ] 2. Rust API: Implementar NeuralMediaState con circuit breakers
  - Circuit breaker configuration: 5 failures, 30s timeout, retry 3, backoff 100ms/200ms/400ms
  - Implementar estado global con AtomicBool Kill-Switch
  - **CRITICAL: VideoGenerator must check ffmpeg availability before generation**
  - **CRITICAL: ImageGenerator must validate OPENAI_API_KEY before OpenAI calls**
  - _Requirements: 2, 10_
  - _Test: Unit tests Rust_

- [ ]* 2.1 Write unit tests for circuit breaker state transitions
  - **Property 6: Predictions Graceful Degradation** — System must return media even if Predictions Engine is unavailable
  - **Validates: Requirements 6.3**

- [ ] 3. Express: Crear neural_media.ts con Zod schemas y authenticatedFetch
  - Definir Zod schemas para todos los endpoints
  - Implementar authenticatedFetch a Rust sidecar con retry lógica (3 retries, backoff)
  - **CRITICAL: Video endpoint must catch ffmpeg errors and return clear message with download link**
  - **CRITICAL: Image endpoint (provider=openai) must validate OPENAI_API_KEY before request**
  - _Requirements: 1, 2, 3, 4, 5, 7, 11_
  - _Test: Integration tests Express_

- [ ] 4. Express: Implementar rate limiting para DALL-E 3
  - Rate limit: 10 req/min por usuario
  - Middleware con Redis (prod) o in-memory (dev)
  - _Requirements: 10_
  - _Test: Integration tests Express_

- [ ] 5. Next.js: Crear types.ts con todas las interfaces TypeScript
  - Definir interfaces: GenerationRequest, GenerationResponse, QualityMetrics, CacheEntry, Template, BatchResult, VideoResult
  - Tipado estricto (no `any`) con TypeScript strict mode
  - _Requirements: 1, 2, 3, 4, 5, 7, 8_
  - _Test: Unit tests type-check_

- [ ] 6. Next.js: Crear NeuralMediaStudioPanel.tsx con 5 tabs
  - Implementar tabs: Image Generator, Video Generator, Batch Generation, Media Gallery, Brand Templates
  - Lazy loading con `lazy()` y `Suspense`
  - Dark theme #0B0F19 con Monaco font family
  - **CRITICAL: Video Generator tab must show ffmpeg dependency error with download link if missing**
  - _Requirements: 2, 9, 12_
  - _Test: E2E tests React_

- [ ]* 6.1 Write E2E tests for tab navigation
  - **Property 8: UI State Consistency** — Tab switching must preserve state of each tab
  - **Validates: Requirements 9.3**

- [ ] 7. Next.js: Implementar subcomponentes
  - [ ] 7.1 ImageGenerator.tsx — Prompt input, provider selector, size selector, preview, export
    - **CRITICAL: Show OPENAI_API_KEY missing error with clear message if provider=openai**
  - [ ] 7.2 VideoGenerator.tsx — Duration, fps, resolution inputs, preview with HTML5 video placeholder
    - **CRITICAL: Show ffmpeg dependency error with download link if missing**
  - [ ] 7.3 QualityChecker.tsx — Display 5 metrics, thresholds (>0.9 excellent, >0.7 good, >0.5 acceptable), suggestions
  - [ ] 7.4 MediaGallery.tsx — Responsive grid (1-4 columns), preview con zoom controls, metadata display
  - [ ] 7.5 TemplatesTab.tsx — Template grid, variable substitution form, auto-populate logic
  - _Requirements: 1, 2, 3, 4, 5, 7, 8, 9_
  - _Test: E2E tests React_

- [ ] 8. Next.js: Integrar en IDEDashboard.tsx
  - Dynamic import y lazy loading del panel
  - Integrar como tab en dashboard IDE (tema oscuro #0B0F19)
  - _Requirements: 9_
  - _Test: E2E tests React_

- [ ]* 8.1 Write integration tests for IDE dashboard integration
  - **Property 9: Keyboard Navigation Completeness** — All interactive elements must respond to Enter/Space
  - **Validates: Requirements 9.8, 9.9**

- [ ] 9. Quality: Implementar quality checker en Rust
  - Implementar 5 métricas: sharpness, color_balance, composition_score, brightness, contrast
  - Categorización: excellent >0.9, good >0.7, acceptable >0.5, poor <0.5
  - **CRITICAL: Quality check must complete in <200ms p95 for images <5MB**
  - _Requirements: 3, 11_
  - _Test: Unit tests Rust_

- [ ]* 9.1 Write unit tests for quality metrics
  - **Property 3: Quality Score Monotonicity** — Overall score must not decrease if individual metrics improve
  - **Validates: Requirements 3.2**

- [ ] 10. Cache: Implementar MediaCache en Rust filesystem
  - Cache key format: `image:provider:size:prompt` | `video:prompt:resolution:fps`
  - Implementar hit rate tracking + cache-status/clear-cache endpoints
  - **CRITICAL: Cache hit must return data in <50ms p95**
  - _Requirements: 4, 11_
  - _Test: Integration tests Rust_

- [ ]* 10.1 Write integration tests for cache persistence and eviction
  - **Property 2: Cache Key Uniqueness** — Distinct requests MUST have different cache keys
  - **Validates: Requirements 1.5, 4.1**
  - **Property 5: Cache Consistency** — Stored timestamp MUST be >= generation completion time
  - **Validates: Requirements 4.1, 4.2**

- [ ] 11. Batch: Implementar batch generation
  - Parallel execution con thread pool (default max_concurrency: 5)
  - Per-item error handling (continuar con items restantes)
  - Progress updates via SSE/WebSocket
  - _Requirements: 7, 11_
  - _Test: Unit tests Rust_

- [ ] 12. Templates: Definir 3 templates iniciales
  - Product Hero: prompt_template con {{PRODUCT}}, {{BRAND}}, estilo por defecto, tamaño por defecto
  - Social Media Post: layout optimizado para redes, aspect ratio variable
  - Blog Thumbnail: título destacado, imagen central, call-to-action
  - _Requirements: 5_
  - _Test: Unit tests Rust_

- [ ] 13. Predictions: Integrar Predictions Engine
  - POST /api/predictions/analyze con metadata (media_type, provider, quality_score, prompt_hash, resolution)
  - Incluir engagement_score, reach_pred, conversion_pred, ROI_pred, prediction_confidence
  - Graceful degradation si Predictions Engine unavailable
  - _Requirements: 6, 13_
  - _Test: Integration tests Express_

- [ ] 14. RAG: Support Hybrid RAG context
  - Accept RAG context param en generate-image y generate-video
  - Construir prompt con RAG context si proveído
  - _Requirements: 1.1, 2.1_
  - _Test: Unit tests Rust_

- [ ] 15. Export: Implementar media export
  - Images: PNG y WebP con quality parameter (1-100)
  - Videos: MP4 (H.264) y WebM (VP9)
  - Response: base64 media data + JSON metadata file (provider, timestamp, quality_metrics, predictions, context)
  - _Requirements: 8, 11_
  - _Test: Integration tests Rust_

- [ ]* 15.1 Write integration tests for export format fidelity
  - **Property 10: Export Format Fidelity** — PNG re-import must show no meaningful degradation (PSNR > 40dB)
  - **Validates: Requirements 8.1**

- [ ] 16. Streaming: Implementar server-sent events
  - SSE para generaciones largas (video, batch)
  - Progress updates con count completed/total items
  - _Requirements: 2.4, 7.4_
  - _Test: Integration tests Express_

- [ ] 17. Analytics: Implementar tracking de métricas
  - Track generation requests, success rate, avg latency, cache hit rate
  - **CRITICAL: Track p95 metrics for performance budget (DALL-E <3s, video <5s, quality <200ms, cache <50ms)**
  - Storage en Supabase o in-memory (configurable)
  - _Requirements: 11_
  - _Test: Unit tests Rust_

- [ ] 18. i18n: Implementar soporte ES/EN
  - Separate strings en `src/lib/i18n/neural-media-i18n.ts`
  - Locale-aware formatting (dates, numbers)
  - Fallback a English con warning para missing keys
  - _Requirements: 13_
  - _Test: Unit tests TypeScript_

- [ ] 19. Accessibility: ARIA labels y keyboard navigation
  - ARIA labels en todos los interactive elements
  - Keyboard navigation (Tab order, Enter, Space, Escape)
  - High contrast mode support
  - Screen reader compatibility
  - _Requirements: 12_
  - _Test: E2E tests React_

- [ ] 20. Testing: Cobertura completa
  - Unit tests Rust (neural_media.rs, quality_checker.rs, media_cache.rs, ffmpeg_check.rs, openai_validator.rs)
  - Integration tests Express (neural_media.test.ts — ffmpeg check + API key validation)
  - E2E tests React (NeuralMediaStudioPanel.test.tsx, QualityChecker.test.tsx, MediaGallery.test.tsx)
  - **CRITICAL: Test performance budget p95 metrics (DALL-E <3s, video <5s, quality <200ms, cache <50ms)**
  - _Requirements: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2", "5"] },
    { "id": 1, "tasks": ["3", "4"] },
    { "id": 2, "tasks": ["6", "9", "10", "14"] },
    { "id": 3, "tasks": ["7", "11", "12", "13", "15"] },
    { "id": 4, "tasks": ["8", "16", "17", "18", "19", "20"] }
  ]
}
```

## Notes

- **Tasks marked with `*`** son opcionales (tests) y pueden omitirse para MVP más rápido
- **T1-T10 son bloqueantes para RC** (release candidate)
- **T11-T14 son bloqueantes para RC pero testeables más tarde**
- **T15 es bloqueante para RC** (export con metadatos)
- **T16-T20 son nice-to-have post-MVP**
- Todos los tests referencia properties formales del requirements.md para trazabilidad
- Cache key formats y quality thresholds están estandarizados en el diseño
- UI IDE internal (no exposed to end users) con dark theme #0B0F19

### NEW CRITICAL FIXES (post-review):

1. **ffmpeg dependency (T1, T3, T7.2)**:
   - Rust: Runtime check before video generation with clear error + download link (https://ffmpeg.org/download.html)
   - Express: Catch ffmpeg errors and return 500 with actionable message
   - Next.js: Show ffmpeg error in Video Generator tab with download link

2. **DALL-E 3 secrets (T1, T3, T7.1)**:
   - Rust: Validate OPENAI_API_KEY env var before any OpenAI calls
   - Express: Validate OPENAI_API_KEY before forwarding to Rust
   - Next.js: Show clear error if OPENAI_API_KEY is missing when provider=openai

3. **Video generation logic (T1, T2)**:
   - ffmpeg binary + image crate frames for video generation
   - SSE/WebSocket streaming updates
   - Cleanup temp files on failure
   - Performance: <5s p95 for 5s duration video at 1080p

4. **Performance testing (T9, T10, T17, T20)**:
   - DALL-E 3 generation: <3s p95
   - Video generation: <5s p95
   - Quality check: <200ms p95
   - Cache hit: <50ms p95
   - Track p95 metrics for performance budget monitoring
