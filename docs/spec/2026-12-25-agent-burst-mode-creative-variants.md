# Spec: Burst Mode Agent — 6 Creative Variants

**Fecha**: 2026-12-25
**Estado**: Draft
**Dominio**: media processing / parallel generation
**Figura**: Dionisio (extends CreativityAgent)
**Skill**: rust-autonomous-sidecar (swarm)

## Referencia técnica

- Concepto Envato Elements: "One idea, 6 creative directions"
- Implementación: paralelización de LLM calls + diffusion pipelines
- Stack: LLM sidecar + media sidecar + swarm orchestration

## Arquitectura clave

### Pipeline
1. **Input**: prompt de usuario (ej: "modern logo para startup fintech")
2. **Variant generation**: LLM genera 6 variaciones del prompt
   - Cambiar estilo (minimalist, bold, gradient, etc.)
   - Cambiar color palette
   - Cambiar mood (professional, playful, luxury)
3. **Parallel generation**: 6 calls a media-sidecar en paralelo
4. **Aggregation**: retornar 6 resultados + metadata

## Contrato del agente

### Entrada
```json
{
  "base_prompt": "modern logo para startup fintech",
  "media_type": "image | video",
  "num_variants": 6,
  "variation_dimensions": [
    "style",
    "color",
    "mood",
    "composition"
  ],
  "model": "anthropic/claude-sonnet-5"
}
```

### Salida
```json
{
  "variants": [
    {
      "id": "variant-1",
      "prompt": "minimalist blue logo for fintech startup, clean lines",
      "media": "base64 PNG",
      "latency_ms": 3456
    },
    {
      "id": "variant-2",
      "prompt": "bold gradient purple-pink logo for fintech startup",
      "media": "base64 PNG",
      "latency_ms": 3521
    }
    // ... 6 variantes
  ],
  "total_latency_ms": 5678,
  "model_used": "claude-sonnet-5"
}
```

## Implementación propuesta

### Fase 1: Swarm agent (BurstModeAgent)
- Crear `rust-autonomous-sidecar/src/subagents/burst_mode_agent.rs`
- Contrato:
  1. Recibir base_prompt + num_variants
  2. Llama a LLM para generar N prompts variados
  3. Paraleliza N calls a media-sidecar
  4. Agrega resultados

### Fase 2: LLM prompt engineering
- Prompt template para variaciones:
  - "Generate 6 distinct creative variations of this prompt: {base_prompt}. Vary style, color, mood, and composition. Return as JSON array."

### Fase 3: Parallel execution
- Usar tokio::spawn para calls paralelos
- Timeout por variante (ej: 30s)
- Fallback si alguna falla

## Dependencias
- LLM sidecar: :8092 (Claude/Gemini)
- Media sidecar: :8083 (SovereignRenderEngine)
- Swarm orchestration: :8084

## Roadmap
1. [ ] Spec aprobada
2. [ ] Crear BurstModeAgent en rust-autonomous-sidecar
3. [ ] Implementar LLM prompt generation
4. [ ] Implementar parallel media generation
5. [ ] Test local con 6 variantes
6. [ ] Deploy blue-green
7. [ ] Documentar en docs/SUBAGENT_REGISTRY.md
