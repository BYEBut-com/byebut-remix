# Opciones de Fusión Híbrida ByeBut + Meshy

**Fecha**: 2026-12-27
**Propósito**: Estrategia para fusionar Meshy (GPU-cloud) con ByeBut (CPU-sidecar) en un modelo híbrido

---

## Contexto

### ByeBut Stack Actual
- **CPU-only**: Sidecars Rust en infraestructura ligera
- **rust-media-sidecar**: Procesamiento de assets, conversión, validación
- **rust-game-dev-sidecar**: Game dev SDK, Unity/Unreal/Godot integration
- **No GPU local**: El enfoque actual no asume GPU dedicada

### Meshy Stack
- **GPU-massive**: NVIDIA H100 clusters interconectados via InfiniBand
- **Cloud-native**: API v2, MCP server, CLI
- **Credit-based**: Pro plan ($12/mes, 1,000 créditos) para API access
- **Full pipeline**: Generación, texturing, rigging, animation, 3D printing

---

## Opción 1: Orchestration Layer Híbrido (Recomendada)

### Concepto
ByeBut sidecars manejan preprocessing/postprocessing en CPU, Meshy hace el heavy lifting en GPU.

### Arquitectura

```
Usuario → ByeBut Frontend → rust-media-sidecar (CPU) → Meshy API (GPU) → rust-media-sidecar (CPU) → Usuario
```

### Responsabilidades

| Etapa | ByeBut (CPU) | Meshy (GPU) |
|---|---|---|
| Input validation | ✅ Format check, size limits | — |
| Format conversion | ✅ STL ↔ OBJ ↔ GLB (ligero) | — |
| UV unwrap básico | ✅ Para texturas simples | — |
| Resize/scale | ✅ Real-world dimensions | — |
| Metadata tagging | ✅ Asset metadata, lineage | — |
| **Text-to-3D denso** | — | ✅ Meshy 7.5/7.1 |
| **Image-to-3D** | — | ✅ Meshy 7.5/7.1 |
| **Smart Topology low-poly** | — | ✅ Meshy T2/T2.5/T3 |
| **Auto-rigging** | — | ✅ Meshy rigging (Mixamo) |
| **Animation library** | — | ✅ Meshy 779+ clips |
| **AI Texturing PBR** | — | ✅ Meshy 7 (albedo, metallic, roughness, normal) |
| LOD generation | ✅ Simplificación CPU (decimation) | — |
| Hero slot injection | ✅ SDK JS wrapper | — |
| Output validation | ✅ Contract check, format verify | — |

### Costos
- **Meshy credits**: 20-35 por generación denso, 15 por Smart Topology, 10-15 por texturing
- **ByeBut CPU**: Cero crédito (infraestructura propia)
- **Gate**: Meshy API key en env, rate limits, retry logic para 429

### Beneficios
- ByeBut mantiene control del pipeline y contracts
- Meshy acelera etapas críticas (generación, rigging, texturing)
- ByeBut puede absorber etapas no críticas en CPU
- Flexibilidad para swap providers si Meshy falla

---

## Opción 2: Meshy como Acelerador On-Demand

### Concepto
ByeBut usa Meshy solo cuando el sidecar CPU no puede entregar en tiempo razonable.

### Heurísticas de Trigger

| Situación | ByeBut CPU | Meshy GPU |
|---|---|---|
| Simple format conversion (STL→GLB) | ✅ Local | — |
| Basic resize/scale | ✅ Local | — |
| Mesh simplification (≤10K faces) | ✅ Local decimation | — |
| **Text-to-3D from scratch** | ❌ No capability | ✅ Meshy |
| **Image-to-3D with alignment** | ❌ No capability | ✅ Meshy |
| **Auto-rigging Mixamo** | ❌ No capability | ✅ Meshy |
| **PBR texturing from scratch** | ❌ No capability | ✅ Meshy |
| High-quality Smart Topology | ❌ Limited | ✅ Meshy |

### Implementación
```rust
// rust-media-sidecar/src/asset_pipeline.rs
async fn generate_asset(request: AssetRequest) -> Result<Asset> {
    match request.source {
        Source::Text => {
            // ByeBut no tiene text-to-3D → Meshy
            meshy_client.text_to_3d(request.prompt).await
        }
        Source::Image => {
            if request.complexity == Complexity::Low {
                // ByeBut puede hacer algo básico?
                // Probablemente no → Meshy
                meshy_client.image_to_3d(request.image_url).await
            } else {
                meshy_client.image_to_3d(request.image_url).await
            }
        }
        Source::ExistingMesh => {
            // ByeBut puede hacer: resize, format convert, remesh ligero
            if request.needs_rigging {
                meshy_client.rig(request.model_url).await
            } else {
                local_remesh(request.model_url, request.target_polycount).await
            }
        }
    }
}
```

### Costos
- **Meshy solo cuando necesario**: Créditos usados solo para etapas que ByeBut no puede hacer
- **ByeBut CPU**: Máximo uso posible para lo que sí puede hacer

### Beneficios
- Minimiza costos de Meshy
- ByeBut mantiene autonomía máxima
- Escalable: ByeBut puede desarrollar capacidades CPU propias con el tiempo

---

## Opción 3: Meshy-First con ByeBut Post-Processing

### Concepto
Todo el heavy lifting va a Meshy, ByeBut solo hace post-processing y canonicalization.

### Arquitectura

```
Usuario → ByeBut Frontend → Meshy API (full pipeline) → rust-media-sidecar (post-processing) → Usuario
```

### Responsabilidades

| Etapa | Meshy (GPU) | ByeBut (CPU) |
|---|---|---|
| Text-to-3D | ✅ Meshy 7.5 | — |
| Image-to-3D | ✅ Meshy 7.5 | — |
| Smart Topology | ✅ Meshy T2/T2.5/T3 | — |
| Auto-rigging | ✅ Meshy rigging | — |
| AI Texturing | ✅ Meshy 7 | — |
| Animation | ✅ Meshy library/text-to-motion | — |
| **Hero slot SDK** | — | ✅ Injection into game dev SDK |
| **Canonical format conversion** | — | ✅ GLB/FBX → ByeBut canonical |
| **Metadata enrichment** | — | ✅ Asset lineage, tags |
| **Validation** | — | ✅ Contract check |
| **Compliance check** | — | ✅ Legal gate, claims ledger |

### Costos
- **Meshy credits**: Alto (todas las etapas)
- **ByeBut CPU**: Mínimo (solo post-processing)

### Beneficios
- Máxima calidad de Meshy desde el inicio
- ByeBut se enfoca en canonicalization y compliance
- Menos código en ByeBut para implementar

### Riesgos
- Dependencia total de Meshy
- Costos predictivos altos
- ByeBut pierde capacidad de iterar sin Meshy

---

## Opción 4: Híbrido CPU-GPU con ByeBut Progressive Absorption

### Concepto
ByeBut absorbe gradualmente etapas que hoy hace Meshy, usando Meshy como training data/pattern source.

### Roadmap

| Fase | Meshy (GPU) | ByeBut (CPU) |
|---|---|---|---|
| **Fase 1 (Now)** | Todo: gen, rig, texture, anim | Format convert, resize, metadata |
| **Fase 2 (6 meses)** | Gen, rig, texture | Animation library local, basic LOD |
| **Fase 3 (12 meses)** | Gen, rig | Texture synthesis CPU, smart remesh |
| **Fase 4 (18 meses)** | Gen solo | Rigging CPU, texturing CPU, LOD CPU |
| **Fase 5 (24 meses)** | Fallback | ByeBut full pipeline CPU |

### Estrategia de Absorción

1. **Rigging**: ByeBut implementa un rigging básico basado en el patrón Meshy (Mixamo bone names, skinning weights patterns aprendidos de outputs Meshy)
2. **Texturing**: ByeBut usa modelos CPU de texturación (distillation de Meshy outputs) con PBR maps básicos
3. **Smart Topology**: ByeBut implementa remesh con control de polycount usando algoritmos CPU (quadric error decimation)
4. **Animation**: ByeBut cura una librería de animaciones open-source (Mixamo, mixesamo) y las aplica vía retargeting

### Costos
- **Fase 1**: Alto Meshy, bajo ByeBut
- **Fase 2-4**: Meshy decreciente, ByeBut creciente
- **Fase 5**: ByeBut CPU-only, Meshy como fallback

### Beneficios
- ByeBut eventualmente independiente de Meshy
- Costos decrecientes con el tiempo
- ByeBut desarrolla IP propia

### Riesgos
- R&D largo (18-24 meses)
- ByeBut necesita invertir en ML local
- Calidad puede ser inferior al inicio

---

## Recomendación

**Opción 1 (Orchestration Layer Híbrido)** como starting point, con roadmap hacia **Opción 4 (Progressive Absorption)**.

### Por qué Opción 1 primero
- ByeBut ya tiene sidecars CPU que pueden hacer preprocessing/postprocessing
- Meshy API v2 está bien documentado y estable
- Costos manejables con Pro plan ($12/mes, 1,000 créditos = ~33-50 assets mes)
- ByeBut mantiene control del pipeline y contracts

### Roadmap a Opción 4
1. **Mes 1-3**: Implementar Opción 1 en `rust-media-sidecar` (wrapper Meshy API v2)
2. **Mes 4-6**: Absorber etapa más simple: format conversion, resize, metadata (ya existe parcialmente)
3. **Mes 7-12**: Implementar rigging básico CPU basado en patterns Meshy
4. **Mes 13-18**: Implementar texturing CPU con distillation de Meshy outputs
5. **Mes 19-24**: ByeBut full pipeline CPU, Meshy como fallback

---

## Implementación Inmediata (Opción 1)

### Pasos

1. **Wrapper Rust Meshy API v2** en `rust-media-sidecar`
   - Cliente `reqwest` con Bearer auth
   - Endpoints: text-to-3d, image-to-3d, retexture, rig, animate
   - Task polling con retry y rate limit handling

2. **Env vars**
   ```bash
   MESHY_API_KEY=msy_...
   MESHY_API_BASE=https://api.meshy.ai/openapi/v2
   MESHY_CREDIT_LIMIT_ALERT=100
   ```

3. **Integración con existing pipeline**
   - `rust-media-sidecar` detecta cuando necesita Meshy (text-to-3d, rigging, texturing)
   - Llama wrapper, espera task completion, descarga assets
   - Aplica post-processing (hero slot injection, canonicalization)

4. **Monitoring**
   - Track credit usage por usuario/feature
   - Alertas cuando se acercan al límite mensual
   - Logging de failed tasks para debugging

### Archivos a crear/modificar

- `rust-media-sidecar/src/meshy_client.rs` (nuevo)
- `rust-media-sidecar/src/asset_pipeline.rs` (modificar)
- `rust-media-sidecar/Cargo.toml` (agregar `reqwest` si no está)
- `.env.example` (agregar `MESHY_API_KEY`)

---

**Estado**: Estrategia definida, options documentadas, recomendación clara. Destilado a battery RAG (domain=strategy:meshy_hybrid_fusion).
