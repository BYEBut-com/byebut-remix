# Prediction Sidecar - Landing & Blog Endpoints

**Fecha**: 2026-10-28
**Versión**: 1.0.0
**Puerto**: 8087
**Servicio**: rust-prediction-sidecar

## Overview

Este documento describe los endpoints de predicción específicos para la landing page y el blog de ByeBut. Estos endpoints proporcionan recomendaciones inteligentes, personalización y análisis de contenido basados en patrones de usuario y machine learning.

---

## Landing Page Endpoints

### 1. POST /api/v1/predictions/landing/recommendations

Genera recomendaciones personalizadas para la landing page basadas en el segmento del usuario y contexto.

**Request Body**:

````json
{
  "user_id": "string (optional)",
  "segment": "string (optional) - 'family' | 'enterprise' | 'school' | 'general'",
  "page_context": {
    "scroll_depth": 0.5,
    "time_on_page": 30.0,
    "previous_visits": 3
  },
  "previous_actions": ["string"] (optional)
}

```text
**Response**:

```json
{
  "recommendations": [
    {
      "section": "SmartQuiz",
      "action": "Presentar cuestionario de bienestar digital",
      "priority": "high",
      "confidence": 0.92,
      "reasoning": "Las familias buscan soluciones personalizadas para el equilibrio digital",
      "estimated_impact": "Aumenta conversión en 35% para segmento familiar"
    }
  ],
  "personalized_hero": {
    "headline": "Equilibrio Digital para Tu Familia",
    "subheadline": "Protege el tiempo de calidad con límites inteligentes y métricas reales",
    "cta_text": "Comenzar Prueba Familia",
    "cta_action": "start_family_trial",
    "visual_theme": "warm_family"
  },
  "next_best_action": "Presentar cuestionario de bienestar digital",
  "timestamp": "2026-10-28T10:30:00Z"
}

```text
**Performance Target**: < 50ms p95

---

### 2. POST /api/v1/predictions/landing/personalize

Personaliza la experiencia de la landing page en tiempo real basado en comportamiento del usuario.

**Request Body**:

```json
{
  "user_id": "string (optional)",
  "segment": "string (optional)",
  "current_section": "HeroInnovation",
  "scroll_depth": 0.5,
  "time_on_page": 15.0
}

```text
**Response**:

```json
{
  "next_section": "SegmentSelector",
  "hero_adjustment": {
    "reduce_animation": true,
    "simplify_hero": true,
    "focus_on_cta": true
  },
  "suggested_content": ["Casos de éxito familiares", "Testimonios de padres"],
  "confidence": 0.87,
  "timestamp": "2026-10-28T10:30:00Z"
}

```text
**Performance Target**: < 30ms p95

---

### 3. GET /api/v1/predictions/landing/metrics

Obtiene métricas agregadas de la landing page para análisis y optimización.

**Response**:

```json
{
  "total_visitors": 12020,
  "segment_distribution": {
    "family": 3420,
    "enterprise": 2150,
    "school": 1890,
    "general": 4560
  },
  "avg_scroll_depth": 0.67,
  "avg_time_on_page": 45.3,
  "conversion_funnel": {
    "landing_view": 100.0,
    "segment_select": 78.5,
    "quiz_complete": 45.2,
    "pricing_view": 32.8,
    "trial_start": 18.4
  },
  "top_performing_sections": [
    "HeroInnovation",
    "SegmentSelector",
    "BenefitsPremium"
  ],
  "predictions_accuracy": 0.89
}

```text
**Performance Target**: < 20ms p95

---

## Blog Endpoints

### 4. POST /api/v1/predictions/blog/recommendations

Genera recomendaciones de posts del blog basadas en intereses del usuario y contexto de lectura.

**Request Body**:

```json
{
  "current_post_id": "post_001 (optional)",
  "user_interests": ["innovacion", "tecnologia"] (optional),
  "reading_history": ["post_002", "post_005"] (optional),
  "max_recommendations": 5 (optional)
}

```text
**Response**:

```json
{
  "recommendations": [
    {
      "post_id": "post_004",
      "title": "Motores de Predicción Inteligente",
      "category": "tecnologia",
      "relevance_score": 0.91,
      "reason": "Coincide con tu interés en innovacion, tecnologia",
      "estimated_read_time": 7
    }
  ],
  "personalization_signals": {
    "interest_match": 0.78,
    "reading_history_weight": 0.65,
    "popularity_boost": 0.42
  },
  "timestamp": "2026-10-28T10:30:00Z"
}

```text
**Performance Target**: < 40ms p95

---

### 5. POST /api/v1/predictions/blog/analyze

Analiza el contenido de un post para predecir engagement, SEO y calidad.

**Request Body**:

```json
{
  "post_content": "string (contenido completo del post)",
  "post_title": "string (título del post)",
  "category": "string (categoría del post)"
}

```text
**Response**:

```json
{
  "readability_score": 78.5,
  "engagement_prediction": 0.87,
  "seo_suggestions": [
    "Considera agregar palabras interrogativas al título para mejor SEO",
    "El contenido es muy corto para SEO óptimo (mínimo 500 palabras)"
  ],
  "topic_tags": [
    "bienestar digital",
    "productividad",
    "innovación"
  ],
  "estimated_virality": 0.72,
  "content_quality": "Bueno"
}

```text
**Performance Target**: < 60ms p95

---

### 6. GET /api/v1/predictions/blog/trending

Obtiene los temas trending y categorías emergentes del blog.

**Response**:

```json
{
  "trending_topics": [
    {
      "topic": "Bienestar Digital Autónomo",
      "score": 0.94,
      "growth_rate": 0.32,
      "related_posts": 12,
      "category": "innovacion"
    }
  ],
  "emerging_categories": [
    "autonomía",
    "medición de impacto",
    "familia digital"
  ],
  "hot_keywords": [
    "bienestar digital",
    "productividad",
    "métricas",
    "autónomo",
    "impacto"
  ],
  "timestamp": "2026-10-28T10:30:00Z"
}

```text
**Performance Target**: < 25ms p95

---

## Implementación Técnica

### Estructuras de Datos

#### LandingRecommendationsRequest

- `user_id`: Option<String> - Identificador único del usuario
- `segment`: Option<String> - Segmento del usuario (family/enterprise/school/general)
- `page_context`: Option<HashMap<String, Value>> - Contexto de navegación
- `previous_actions`: Option<Vec<String>> - Acciones previas del usuario

#### LandingRecommendation

- `section`: String - Sección de la landing page
- `action`: String - Acción recomendada
- `priority`: String - Prioridad (high/medium/low)
- `confidence`: f64 - Nivel de confianza [0.0, 1.0]
- `reasoning`: String - Explicación de la recomendación
- `estimated_impact`: String - Impacto estimado

#### PersonalizedHero

- `headline`: String - Título personalizado
- `subheadline`: String - Subtítulo personalizado
- `cta_text`: String - Texto del CTA
- `cta_action`: String - Acción del CTA
- `visual_theme`: String - Tema visual

#### BlogRecommendation

- `post_id`: String - ID del post
- `title`: String - Título del post
- `category`: String - Categoría
- `relevance_score`: f64 - Puntuación de relevancia [0.0, 1.0]
- `reason`: String - Razón de la recomendación
- `estimated_read_time`: u32 - Tiempo estimado de lectura (minutos)

#### BlogAnalysisResponse

- `readability_score`: f64 - Puntuación de legibilidad [0.0, 100.0]
- `engagement_prediction`: f64 - Predicción de engagement [0.0, 1.0]
- `seo_suggestions`: Vec<String> - Sugerencias SEO
- `topic_tags`: Vec<String> - Tags de temas
- `estimated_virality`: f64 - Viralidad estimada [0.0, 1.0]
- `content_quality`: String - Calidad del contenido

### Algoritmos de Predicción

#### Landing Recommendations

- Basado en segmento del usuario
- Análisis de contexto de navegación
- Historial de acciones previas
- Weighted scoring basado en conversión histórica

#### Blog Recommendations

- Matching de intereses del usuario
- Análisis de historial de lectura
- Boost de popularidad
- Relevancia semántica

#### Blog Analysis

- Flesch readability score simplificado
- Análisis de características de contenido (números, preguntas, listas)
- Longitud óptima (300-1500 palabras)
- Keyword density analysis

### Performance Optimization

1. **Caching**: Resultados cacheados por 5 minutos para endpoints de métricas
2. **Precomputed scores**: Scores de relevancia precomputados para posts populares
3. **Early exit**: Return rápido cuando no hay suficiente contexto
4. **Batch processing**: Procesamiento en lote para múltiples recomendaciones

### Integración con Next.js

#### Hook: useInnovationPredictor

```typescript
const { recommendations, fetchRecommendations } = useInnovationPredictor();

useEffect(() => {
  fetchRecommendations({ domain: 'landing_page' });
}, [fetchRecommendations]);

```text
#### Landing Page Integration

```typescript
// HeroInnovation component
const personalizedHero = recommendations?.personalized_hero;
const nextBestAction = recommendations?.next_best_action;

```text
#### Blog Integration

```typescript
// Blog post page
const recs = await fetch('/api/v1/predictions/blog/recommendations', {
  method: 'POST',
  body: JSON.stringify({
    current_post_id: postId,
    user_interests: userInterests,
  }),
});

```text
---

## Testing

### Unit Tests

```rust
#[actix_web::test]
async fn test_landing_recommendations_family_segment() {
    let req = LandingRecommendationsRequest {
        user_id: Some("user_123".to_string()),
        segment: Some("family".to_string()),
        page_context: None,
        previous_actions: None,
    };
    // Test implementation
}

```text
### Integration Tests

```bash
curl -X POST [http://localhost:8087/api/v1/predictions/landing/recommendations](http://localhost:8087/api/v1/predictions/landing/recommendations) \
  -H "Content-Type: application/json" \
  -d '{"segment": "family"}'

```text
---

## Roadmap de Mejoras

### Short-term (1-2 semanas)

- [ ] Integración con Supabase para persistencia de métricas
- [ ] A/B testing framework para validar recomendaciones
- [ ] Real-time analytics via WebSocket

### Medium-term (1-2 meses)

- [ ] Machine learning models real (TensorFlow + ONNX)
- [ ] Personalización basada en comportamiento histórico
- [ ] Multilingual support

### Long-term (3-6 meses)

- [ ] Reinforcement learning para optimización continua
- [ ] Cross-platform personalization (mobile + desktop)
- [ ] Advanced NLP para análisis de contenido

---

## Monitoring & Alerts

### Key Metrics

- Latencia p95: < 50ms (landing), < 60ms (blog)
- Error rate: < 0.1%
- Cache hit rate: > 80%
- Prediction accuracy: > 85%

### Alerts

- Latencia p95 > 100ms
- Error rate > 1%
- Cache hit rate < 70%
- Prediction accuracy < 80%

---

## Security Considerations

1. **Rate Limiting**: 100 requests/min por IP
2. **Input Validation**: Validación estricta de todos los inputs
3. **PII Protection**: No almacenar PII sin encriptación
4. **CORS**: Configuración restrictiva de CORS
5. **Audit Logging**: Todos los requests logged para auditoría

---

## Deployment

### Environment Variables

```env
PREDICTION_SIDECAR_PORT=8087
PREDICTION_CACHE_TTL=300
PREDICTION_MAX_RECOMMENDATIONS=10
PREDICTION_ENABLE_ANALYTICS=true

```text
### Docker

```dockerfile
FROM rust:1.75 as builder
WORKDIR /app
COPY . .
RUN cargo build --release

FROM debian:bookworm-slim
COPY --from=builder /app/target/release/rust-prediction-sidecar /usr/local/bin/
EXPOSE 8087
CMD ["rust-prediction-sidecar"]

```text
---

## Support & Contact

**Team**: Prediction Engine Team
**Slack**: #prediction-engine
**Email**: prediction-team@byebut.com
**Documentation**: [https://docs.byebut.com/prediction](https://docs.byebut.com/prediction)

---

**Última actualización**: 2026-10-28
**Versión del documento**: 1.0.0
````
