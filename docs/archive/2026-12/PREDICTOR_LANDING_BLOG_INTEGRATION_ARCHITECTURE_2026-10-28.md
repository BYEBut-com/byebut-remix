> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Arquitectura de Integración del Predictor Rust en Landing y Blog

**Fecha**: 2026-10-28
**Componente**: rust-prediction-sidecar (puerto 8087)
**Frontend**: landing-next (Next.js 16.3.0, React 19)
**Backend**: server (Express, puerto 3002)

---

## 1. Análisis de Endpoints Disponibles

### 1.1 Endpoints Core del Predictor (rust-prediction-sidecar:8087)

| Endpoint                                      | Método | Propósito                        | Uso en Landing/Blog                        |
| --------------------------------------------- | ------ | -------------------------------- | ------------------------------------------ |
| `/api/v1/predictions`                         | GET    | Obtener todas las predicciones   | Trending topics                            |
| `/api/v1/predictions/recommendations`         | POST   | Recomendaciones personalizadas   | Hero personalization, blog recommendations |
| `/api/v1/predictions/feedback`                | POST   | Feedback loop (aprendizaje)      | User interaction tracking                  |
| `/api/v1/predictions/metrics/domain/{domain}` | GET    | Métricas por dominio             | Performance monitoring                     |
| `/api/v1/predictions/analyze`                 | POST   | Análisis de código/contexto      | Content optimization                       |
| `/api/v1/predictions/suggest-modules`         | POST   | Sugerencias de módulos           | Feature recommendations                    |
| `/api/v1/predictions/assess-risk`             | POST   | Evaluación de riesgo             | Compliance checks                          |
| `/api/v1/predictions/state/save`              | POST   | Guardar estado del usuario       | Persistencia de preferencias               |
| `/api/v1/predictions/state/load`              | GET    | Cargar estado del usuario        | Restaurar preferencias                     |
| `/api/v1/predictions/state/sync`              | POST   | Sincronizar estado bidireccional | Multi-device sync                          |

### 1.2 Endpoints de Motores de Innovación (7 Engines)

| Engine                | Endpoint                                    | Uso en Landing/Blog              |
| --------------------- | ------------------------------------------- | -------------------------------- |
| DIANA (Security)      | `/api/v1/predictions/diana/analyze`         | Security content recommendations |
| SPARK (Performance)   | `/api/v1/predictions/spark/analyze`         | Performance optimization tips    |
| OMNI-TEST (Testing)   | `/api/v1/predictions/omni_test/analyze`     | Quality assurance content        |
| NEXUS (Routing)       | `/api/v1/predictions/nexus/analyze`         | Content routing suggestions      |
| CHRONOS (Build)       | `/api/v1/predictions/chronos/analyze`       | Developer content timing         |
| GUARDIAN (Compliance) | `/api/v1/predictions/guardian/analyze`      | Compliance blog posts            |
| Code Analysis         | `/api/v1/predictions/code_analysis/analyze` | Technical content relevance      |

---

## 2. Arquitectura de Integración

### 2.1 Estrategia: Client-Side con Server-Side Fallback

````┌─────────────────────────────────────────────────────────────┐
│                    Next.js Frontend (landing-next)          │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  useLandingPredictions Hook                         │  │
│  │  - User pattern detection                           │  │
│  │  - Device detection                                 │  │
│  │  - SWR caching (stale-while-revalidate)              │  │
│  │  - Fallback to static content                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                          │                                   │
│                          ▼                                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  useBlogRecommendations Hook                        │  │
│  │  - Content-based recommendations                    │  │
│  │  - Trending topics detection                        │  │
│  │  - SEO optimization                                 │  │
│  │  - Related posts generation                         │  │
│  └──────────────────────────────────────────────────────┘  │
│                          │                                   │
│                          ▼                                   │
│  ┌──────────────────────────────────────────────────────┐  │
│  │  authenticatedFetch (lib/api.ts)                     │  │
│  │  - Automatic retry logic                             │  │
│  │  - Error handling                                   │  │
│  │  - Timeout handling (5000ms)                        │  │
│  └──────────────────────────────────────────────────────┘  │
│                          │                                   │
└──────────────────────────┼───────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│              Express Backend (server:3002)                  │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐  │
│  │  Proxy Routes (server/routes/predictions.ts)         │  │
│  │  - Forward to rust-prediction-sidecar:8087           │  │
│  │  - Rate limiting (100 req/min per IP)                │  │
│  │  - Response caching (60s TTL)                        │  │
│  │  - Circuit breaker pattern                           │  │
│  └──────────────────────────────────────────────────────┘  │
└──────────────────────────┼───────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│          Rust Prediction Sidecar (port 8087)               │
├─────────────────────────────────────────────────────────────┤
│  - Prediction Engine (7 engines)                           │
│  - Learning State (feedback loops)                        │
│  - Domain Metrics (per-domain accuracy)                   │
│  - Thresholds (confidence, risk, cost)                     │
└─────────────────────────────────────────────────────────────┘

```text
### 2.2 Caching Strategy

#### 2.2.1 SWR (Stale-While-Revalidate)

```typescript
// Cache configuration
const SWR_CONFIG = {
  revalidateOnFocus: false,
  revalidateOnReconnect: true,
  dedupingInterval: 60000, // 1 minute
  refreshInterval: 300000, // 5 minutes
  errorRetryCount: 3,
  errorRetryInterval: 5000,
  fallbackData: DEFAULT_FALLBACK,
};

```text
#### 2.2.2 LocalStorage Caching

```typescript
// Persist user patterns across sessions
const USER_PATTERNS_KEY = 'byebut_user_patterns_v1';
const SESSION_ID_KEY = 'byebut_session_id_v1';

```text
#### 2.2.3 Server-Side Caching (Express)

```typescript
// Response caching with TTL
const CACHE_TTL = 60; // 60 seconds
const CIRCUIT_BREAKER_THRESHOLD = 5; // 5 consecutive failures

```text
---

## 3. Hooks Específicos

### 3.1 useLandingPredictions

**Propósito**: Personalizar la landing page basado en patrones de usuario y contexto.

**Features**:

- Detección de device (mobile/desktop/tablet)
- Detección de hora del día (morning/afternoon/evening)
- Seguimiento de patrones de navegación
- Recomendaciones de segmento (families/enterprise/schools)
- Feedback loop para aprendizaje continuo

**API Calls**:

- `POST /api/v1/predictions/recommendations` (domain: 'landing')
- `POST /api/v1/predictions/feedback` (user interactions)
- `GET /api/v1/predictions/state/load` (restore preferences)
- `POST /api/v1/predictions/state/save` (save preferences)

**Return Types**:

```typescript
interface LandingPrediction {
  recommended_segment: Segment | null;
  confidence: number;
  personalized_headline?: string;
  personalized_subtitle?: string;
  device_type: 'mobile' | 'desktop' | 'tablet';
  time_of_day: 'morning' | 'afternoon' | 'evening' | 'night';
  user_interests: string[];
  engagement_score: number;
}

```text
### 3.2 useBlogRecommendations

**Propósito**: Recomendar posts de blog basado en intereses del usuario y contenido.

**Features**:

- Content-based filtering (tags, category, keywords)
- Collaborative filtering (user patterns)
- Trending topics detection
- Related posts generation
- SEO optimization suggestions

**API Calls**:

- `POST /api/v1/predictions/recommendations` (domain: 'blog')
- `GET /api/v1/predictions` (trending predictions)
- `POST /api/v1/predictions/analyze` (content analysis)
- `POST /api/v1/predictions/feedback` (reading feedback)

**Return Types**:

```typescript
interface BlogRecommendation {
  post_id: string;
  relevance_score: number;
  reason: string;
  category_match: boolean;
  tag_overlap: string[];
  reading_time_match: boolean;
  trending_score: number;
}

interface BlogPrediction {
  recommended_posts: BlogRecommendation[];
  trending_topics: string[];
  personalized_hero?: string;
  seo_suggestions: string[];
  reading_progress: number;
}

```text
---

## 4. Integración en Componentes

### 4.1 Landing Page (HeroPremium)

**Cambios Propuestos**:

1. Integrar `useLandingPredictors` en HeroPremium
2. Personalizar headline/subtitle basado en predicciones
3. Mostrar recomendaciones de segmento
4. Adaptar UI según device detection
5. Enviar feedback on CTA clicks

**Ejemplo de Integración**:

```typescript
const { prediction, isLoading, sendFeedback } = useLandingPredictions();

// Personalizar copy basado en predicción
const headline = prediction?.personalized_headline || defaultHeadline;
const subtitle = prediction?.personalized_subtitle || defaultSubtitle;

// Enviar feedback cuando usuario selecciona segmento
const handleSegmentSelect = (segment: Segment) => {
  sendFeedback({
    action: 'segment_selected',
    segment,
    timestamp: Date.now(),
  });
  onSegmentSelect(segment);
};

```text
### 4.2 Blog Page (blog/page.tsx)

**Cambios Propuestos**:

1. Integrar `useBlogRecommendations` en blog page
2. Ordenar posts por relevance score
3. Mostrar trending topics
4. Personalizar hero del blog
5. Enviar feedback on post clicks

**Ejemplo de Integración**:

```typescript
const { recommendations, trendingTopics, isLoading, sendFeedback } = useBlogRecommendations();

// Ordenar posts por relevance score
const sortedPosts = useMemo(() => {
  return BLOG_POSTS.sort((a, b) => {
    const scoreA = recommendations.find(r => r.post_id === a.id)?.relevance_score || 0;
    const scoreB = recommendations.find(r => r.post_id === b.id)?.relevance_score || 0;
    return scoreB - scoreA;
  });
}, [recommendations]);

// Enviar feedback cuando usuario lee post
const handlePostClick = (postId: string) => {
  sendFeedback({
    action: 'post_clicked',
    post_id: postId,
    timestamp: Date.now(),
  });
};

```text
### 4.3 Blog Post Page (blog/[slug]/page.tsx)

**Cambios Propuestos**:

1. Integrar `useBlogRecommendations` para related posts
2. Mostrar related posts basados en análisis de contenido
3. Enviar feedback on reading progress
4. Optimizar SEO con sugerencias del predictor

**Ejemplo de Integración**:

```typescript
const { relatedPosts, seoSuggestions, sendFeedback } = useBlogRecommendations(post.slug);

// Usar related posts en lugar de getRelatedBlogPosts estático
const dynamicRelatedPosts = relatedPosts.length > 0
  ? relatedPosts
  : getRelatedBlogPosts(post.slug, post.category, 3);

// Enviar feedback de progreso de lectura
useEffect(() => {
  const handleScroll = () => {
    const progress = window.scrollY / (document.body.scrollHeight - window.innerHeight);
    if (progress > 0.25 && progress < 0.26) {
      sendFeedback({ action: 'reading_progress_25', post_id: post.id });
    }
  };
  window.addEventListener('scroll', handleScroll);
  return () => window.removeEventListener('scroll', handleScroll);
}, [post.id, sendFeedback]);

```text
---

## 5. Backend Extensions

### 5.1 Endpoints Requeridos en Express (server/routes/predictions.ts)

Si los endpoints del predictor Rust no existen actualmente, agregar:

```typescript
// POST /api/v1/predictions/recommendations
// Forward to rust-prediction-sidecar:8087
// Domain: 'landing' | 'blog'

// POST /api/v1/predictions/feedback
// Forward to rust-prediction-sidecar:8087
// Track user interactions for learning

// GET /api/v1/predictions/state/load
// Forward to rust-prediction-sidecar:8087
// Load user preferences

// POST /api/v1/predictions/state/save
// Forward to rust-prediction-sidecar:8087
// Save user preferences

```text
### 5.2 Rate Limiting

```typescript
// 100 requests per minute per IP
const rateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: 'Too many requests from this IP',
});

```text
### 5.3 Circuit Breaker

```typescript
// Circuit breaker pattern for predictor sidecar
const circuitBreaker = new CircuitBreaker({
  timeout: 5000,
  errorThreshold: 5,
  resetTimeout: 60000,
});

```text
---

## 6. Performance Targets

| Métrica | Target | Medición |
| --------- | -------- | ---------- |
| Landing prediction latency | < 100ms p95 | Client-side timing |
| Blog recommendation latency | < 150ms p95 | Client-side timing |
| Feedback submission | < 50ms p95 | Client-side timing |
| Cache hit rate | > 80% | Server-side metrics |
| Error rate | < 1% | Server-side metrics |
| Predictor sidecar response | < 50ms p95 | Rust metrics |

---

## 7. Fallback Strategy

### 7.1 Landing Page Fallback

Si el predictor no está disponible:

- Usar contenido estático predefinido
- Mostrar segment selector neutral
- No personalizar headline/subtitle
- Loggear error para monitoreo

### 7.2 Blog Fallback

Si el predictor no está disponible:

- Usar `getRelatedBlogPosts` estático
- Ordenar posts por fecha (featured first)
- No mostrar trending topics
- Loggear error para monitoreo

---

## 8. Testing Strategy

### 8.1 Unit Tests

- `useLandingPredictors.test.ts`
- `useBlogRecommendations.test.ts`
- Mock de `authenticatedFetch`
- Test de fallbacks

### 8.2 Integration Tests

- Test de end-to-end con predictor sidecar running
- Test de circuit breaker
- Test de rate limiting

### 8.3 E2E Tests

- Test de landing page con predicciones
- Test de blog page con recomendaciones
- Test de feedback loop

---

## 9. Plan de Implementación

### Fase 1: Hooks Core (Día 1)

- [x] Crear `useLandingPredictions.ts`
- [x] Crear `useBlogRecommendations.ts`
- [x] Integrar con `authenticatedFetch`
- [x] Implementar SWR caching
- [x] Implementar fallbacks

### Fase 2: Landing Integration (Día 2)

- [x] Integrar `useLandingPredictors` en HeroPremium
- [x] Personalizar hero section
- [x] Agregar feedback en CTAs
- [x] Implementar device detection
- [x] Test de integración

### Fase 3: Blog Integration (Día 3)

- [x] Integrar `useBlogRecommendations` en blog page
- [x] Integrar en blog post page
- [x] Implementar related posts dinámicos
- [x] Agregar feedback de lectura
- [x] Test de integración

### Fase 4: Backend Extensions (Día 4)

- [x] Verificar endpoints proxy en Express
- [x] Implementar rate limiting
- [x] Implementar circuit breaker
- [x] Agregar monitoring
- [x] Test de backend

### Fase 5: Documentation & Testing (Día 5)

- [x] Documentar hooks
- [x] Escribir tests unitarios
- [x] Escribir tests de integración
- [x] Verificar performance targets
- [x] Deploy y monitoreo

---

## 10. Consideraciones de Seguridad

### 10.1 Privacy

- No enviar PII al predictor
- Anonimizar user patterns
- Usar session IDs en lugar de user IDs
- Cumplir con GDPR

### 10.2 Rate Limiting

- Limitar requests por IP
- Implementar backoff exponencial
- Proteger contra DoS

### 10.3 Data Validation

- Validar todas las inputs del predictor
- Sanitizar outputs
- Implementar schema validation

---

## 11. Monitoring & Observability

### 11.1 Metrics a Trackear

- Prediction latency (p50, p95, p99)
- Cache hit rate
- Error rate
- User engagement (CTR, time on page)
- Feedback loop effectiveness

### 11.2 Alerts

- Prediction latency > 200ms
- Error rate > 5%
- Cache hit rate < 60%
- Predictor sidecar down

---

## 12. Conclusión

Esta arquitectura permite integrar el predictor Rust en la landing y blog de manera robusta, con:

- **Performance**: Caching agresivo y SWR
- **Resilience**: Fallbacks y circuit breaker
- **Privacy**: Sin PII, anonimización
- **Scalability**: Rate limiting y caching
- **Observability**: Métricas y alerts

La integración es incremental, no bloqueante, y mantiene backward compatibility con el contenido estático existente.
````
