# Plan de Potenciación del Video Generator

## Análisis del Video Generator Actual

**Archivo**: `rust-sidecar/src/modules/media_generation/video_generator.rs` (492 líneas)

**Capacidades actuales**:

- 7 estilos visuales determinísticos (cinematic, cyberpunk, nature, ocean, cosmic, fire, minimal)
- Sistema de partículas animadas (hasta 80 partículas/frame)
- Font bitmap 5×7 renderizado píxel a píxel
- Gradiente radial animado multicapa
- Líneas ondulantes con 3 capas de frecuencia
- Presets de calidad (draft 8fps/480p, standard 15fps/720p, cinematic 24fps/1080p)
- Audio WAV generado en Rust
- **DEPENDENCIA**: ffmpeg en PATH (no soberano al 100%)

**Valor actual**: $100,000 - $200,000 (soberano excepto ffmpeg)

## Engines/Orquestadores Disponibles para Integración

### 1. CreativityEngine

**Archivo**: `rust-sidecar/src/extraordinary/creativity_engine.rs` (436 líneas)

**Capacidades**:

- Creative problem solving
- Lateral thinking approaches
- Idea combination and synthesis
- Brainstorming de ideas
- Cross-pollination entre dominios

**Aplicación al Video Generator**:

- Generar nuevos estilos visuales creativos
- Brainstorming de patrones de animación
- Cross-pollination: combinar estilos existentes para crear nuevos híbridos
- First principles: redefinir qué es un "estilo visual" desde cero

### 2. ContentGenerationEngine

**Archivo**: `rust-sidecar/src/modules/content_generation_engine.rs` (567 líneas)

**Capacidades**:

- Generación de contenido optimizado para redes sociales
- Detección de tendencias por plataforma
- Optimización de engagement y conversión
- Compliance legal automático
- Target audience analysis

**Aplicación al Video Generator**:

- Generar prompts más ricos y efectivos
- Optimizar videos para plataformas específicas (TikTok, YouTube, Instagram)
- Ajustar tono y estilo según audiencia objetivo
- Compliance legal automático para contenido generado

### 3. VisualizationEngine

**Archivo**: `rust-sidecar/src/extraordinary/visualization_engine.rs` (355 líneas)

**Capacidades**:

- Code structure visualization
- Architecture diagram generation
- Dependency graph visualization
- Data flow visualization

**Aplicación al Video Generator**:

- Generar thumbnails de video automáticos
- Visualizar storyboard antes de generar
- Generar diagramas de escenas complejas

### 4. PredictionOrchestrator

**Archivo**: `rust-sidecar/src/modules/prediction_orchestrator.rs` (257 líneas)

**Capacidades**:

- Coordina 7 motores de predicción
- Predicciones comprehensivas
- Calibración de confidence
- Business alignment scoring

**Aplicación al Video Generator**:

- Predecir qué estilo visual funcionará mejor para un prompt
- Predecir engagement del video antes de generar
- Calibrar parámetros (fps, resolución) según predicción

### 5. DomainPredictionEngines

**Archivo**: `rust-sidecar/src/modules/domain_prediction_engines.rs` (472 líneas)

**Capacidades**:

- ParentalControlPredictor
- ESGReportingPredictor
- COPPACompliancePredictor
- GDPRKCompliancePredictor
- CarbonFootprintPredictor
- DeviceAgentSecurityPredictor

**Aplicación al Video Generator**:

- Personalizar videos por segmento (families, schools, enterprise, healthcare, government, etc.)
- Agregar compliance visual (disclaimers, warnings) según dominio
- Ajustar estilo según requisitos del segmento

### 6. UserFlowOrchestrator

**Archivo**: `rust-sidecar/src/modules/orchestrator.rs` (435 líneas)

**Capacidades**:

- State machine de flujo de usuario
- Transiciones validadas
- Onboarding data management

**Aplicación al Video Generator**:

- Integrar video generation en el flujo de onboarding
- Guía paso a paso para generar primer video
- Context-aware: generar videos según estado del usuario

## Plan de Integración

### FASE 1: CreativityEngine Integration (Week 1)

**Objetivo**: Expender de 7 a 21 estilos visuales

**Implementación**:

1. Integrar CreativityEngine en video_generator.rs
2. Usar `brainstorm()` para generar variaciones de estilos
3. Usar `combine_ideas()` para crear estilos híbridos (e.g., "cyberpunk-nature", "cosmic-fire")
4. Implementar `generate_creative_style()` que usa cross-pollination

**Archivos a modificar**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- Agregar imports de CreativityEngine

**Resultado esperado**:

- 21 estilos visuales generados dinámicamente
- Estilos híbridos únicos
- Creativity score tracking

### FASE 2: ContentGenerationEngine Integration (Week 2)

**Objetivo**: Prompts más ricos y optimizados por plataforma

**Implementación**:

1. Integrar ContentGenerationEngine
2. Usar `generate_content_idea()` para enriquecer prompts
3. Usar `detect_trend()` para ajustar estilo según tendencias
4. Agregar platform-aware: TikTok (rápido, vibrante), YouTube (educativo, profesional), Instagram (estético, inspiracional)

**Archivos a modificar**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- Agregar imports de ContentGenerationEngine

**Resultado esperado**:

- Prompts más efectivos
- Platform-aware video generation
- Trend-aware styles

### FASE 3: DomainPredictionEngines Integration (Week 3)

**Objetivo**: Videos personalizados por segmento

**Implementación**:

1. Integrar DomainPredictionEngines
2. Agregar parámetro `segment` a VideoRequest
3. Usar `generate_segment_predictions()` para ajustar estilo
4. Ejemplo: families → colores cálidos, enterprise → profesional, healthcare → trust/serenity

**Archivos a modificar**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- Modificar VideoRequest struct para incluir segment

**Resultado esperado**:

- 12 segmentos soportados con estilos personalizados
- Compliance visual automático
- Segment-aware color palettes

### FASE 4: PredictionOrchestrator Integration (Week 4)

**Objetivo**: Predecir y optimizar parámetros

**Implementación**:

1. Integrar PredictionOrchestrator
2. Usar `generate_comprehensive_predictions()` antes de generar
3. Predecir optimal fps, resolución, duración
4. Calcular engagement prediction

**Archivos a modificar**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- Agregar imports de PredictionOrchestrator

**Resultado esperado**:

- Parámetros optimizados automáticamente
- Engagement prediction
- Costo-benefit analysis de calidad vs tiempo

### FASE 5: VisualizationEngine Integration (Week 5)

**Objetivo**: Thumbnails automáticos y storyboard

**Implementación**:

1. Integrar VisualizationEngine
2. Generar thumbnail del frame central
3. Generar storyboard de keyframes
4. Exportar como JSON para frontend

**Archivos a modificar**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- Agregar imports de VisualizationEngine

**Resultado esperado**:

- Thumbnails automáticos
- Storyboard generation
- Pre-visualization before full render

### FASE 6: Eliminar dependencia de ffmpeg (Week 6-8)

**Objetivo**: 100% soberano (sin dependencias externas)

**Implementación**:

1. Implementar encoding H264 puro en Rust (crates: rav1e, rust-av)
2. Implementar encoding WAV puro en Rust
3. Eliminar dependencia de ffmpeg en PATH
4. Benchmark de performance

**Archivos a modificar**:

- `rust-sidecar/src/modules/media_generation/video_generator.rs`
- `rust-sidecar/Cargo.toml` (agregar dependencias)

**Resultado esperado**:

- 100% soberano
- Más control sobre encoding
- Deploy simplificado

## Valor Esperado Post-Integración

**Antes**: $100,000 - $200,000
**Después**: $250,000 - $500,000

**Diferenciadores únicos**:

- 21 estilos visuales generados dinámicamente (vs 7 estáticos)
- Platform-aware video generation (TikTok, YouTube, Instagram)
- Segment-aware por 12 verticals (families, enterprise, schools, etc.)
- Prediction-aware (optimiza parámetros automáticamente)
- 100% soberano (sin ffmpeg)
- Thumbnails automáticos + storyboard

## Roadmap de Implementación

1. **Week 1**: CreativityEngine integration → 21 estilos
2. **Week 2**: ContentGenerationEngine integration → prompts ricos
3. **Week 3**: DomainPredictionEngines integration → segment-aware
4. **Week 4**: PredictionOrchestrator integration → prediction-aware
5. **Week 5**: VisualizationEngine integration → thumbnails/storyboard
6. **Week 6-8**: Eliminar ffmpeg → 100% soberano

## Archivos Críticos a Modificar

1. `rust-sidecar/src/modules/media_generation/video_generator.rs` - Integración principal
2. `rust-sidecar/src/lib.rs` - Re-exports de nuevos módulos
3. `rust-sidecar/Cargo.toml` - Dependencias adicionales (rav1e, rust-av)
4. `server/routes/video.ts` - Nuevos endpoints para enhanced video generation
5. `landing-next/src/components/video/VideoGenerator.tsx` - UI para nuevas features

## Próximos Pasos

¿Querés que empiece con FASE 1 (CreativityEngine integration) para expandir de 7 a 21 estilos visuales?
