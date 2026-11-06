# Training Loop — ByeBut Agents & byebut-mistral

**Created**: 2026-11-06 (Ola 3.11)
**Prerequisito**: Ola 1.4 completada — los agentes `[SIMULATED]` ya están etiquetados y **no deben alimentar el dataset**.

## Pipeline

```
.agents/training/canonical/**/*.jsonl   (fuente única de verdad)
        │
        ▼  scripts/build_training_dataset.sh
ai_predictor/byebut_canonical_merged.jsonl
        │
        ▼  ollama create (Modelfile)
byebut-mistral:latest  →  http://localhost:11434
        │
        ▼  rust-sidecar OllamaClient / ai_predictor
Inferencia local en producción
```

## Pasos

```bash
# 1. Mergear datasets canónicos
./scripts/build_training_dataset.sh

# 2. Asegurar Ollama corriendo y modelo base presente
ollama serve &
ollama pull mistral:7b-instruct-q4_K_M   # solo si no existe

# 3. Crear/actualizar el modelo fine-tuneado
#    (ajustar ai_predictor/Modelfile si el dataset cambió de nombre)
ollama create byebut-mistral -f ai_predictor/Modelfile

# 4. Verificar
curl -s http://localhost:11434/api/generate \
  -d '{"model":"byebut-mistral","prompt":"Explicá el Unified Prediction Engine","stream":false}'
```

## Reglas (heredadas de MANIFEST.md + política NO ESPECULACIÓN)

1. **Nunca** incluir outputs de agentes marcados `[SIMULATED]` (`subagents/predictions.rs`, `subagents/testing.rs` en rust-autonomous-sidecar).
2. Datasets nuevos van a `.agents/training/canonical/<dominio>/` — no crear JSONL sueltos en raíz ni en `docs/training/`.
3. `ai_predictor/*.jsonl` quedan locales al predictor (path relativo en `main.rs`); si se mueven, actualizar el código.
4. Schemas heterogéneos: para SFT filtrar formato `{"task_id","input","expected_output"}`; los registros `{"domain","context"}` son material de referencia/RAG.

## RAG en inferencia (vía CPU-friendly, 2026-11-06)

`rust-shared-modules::llm::canonical_rag` indexa el dataset canónico en memoria
(143 ejemplos recuperables: 81 SFT + 62 knowledge records) y expone
`OllamaClient::generate_with_rag(dataset, query, k, max_tokens)` que inyecta
los `k` ejemplos más relevantes como few-shot + `BYEBUT_SYSTEM_PROMPT`.

```rust
use rust_shared_modules::llm::{CanonicalDataset, OllamaClient, OllamaConfig};

let dataset = CanonicalDataset::load(".agents/training/canonical")?;
let client = OllamaClient::new(OllamaConfig::default());
let answer = client
    .generate_with_rag(&dataset, "¿Qué capability cubre el pain point de farmers sin digitalizar?", 3, 512)
    .await?;
```

Esto es **domain adaptation por contexto**, no fine-tuning de pesos.
El path de peso real (QLoRA/unsloth) requiere GPU y queda como trabajo separado.

## Estado conocido

- Dataset canónico actual: 8 archivos / 183 ejemplos (`MANIFEST.md`), de los cuales 143 son recuperables por `CanonicalDataset` (81 SFT + 62 knowledge).
- Modelo existente: `byebut-mistral:latest` (4.4 GB, Mistral 7B Q4_K_M + SYSTEM prompt de dominio en `ai_predictor/Modelfile`).
- Los agentes del sidecar **no** consumen este dataset automáticamente — el loop de feedback está en `PredictionValidationAgent` + `prediction_learning.rs` (rust-sidecar, legacy). Pendiente: wiring del canonical dataset al pipeline de fine-tune periódico.
