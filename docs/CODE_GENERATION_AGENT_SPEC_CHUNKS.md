# CodeGenerationAgent + Spec Chunks Integration

**Status**: ✅ Struct updated, logic pending  
**Date**: 2026-12-05

## Overview

CodeGenerationAgent ahora acepta `spec_chunks` como parámetro opcional en lugar de `instruction` directa, permitiendo el procesamiento de especificaciones grandes (>2KB) sin alucinaciones.

## Request Structure

### Before (Hallucination Risk con specs grandes)

```json
{
  "instruction": "<11KB spec completo — puede truncarse/alucinarse>",
  "allowed_files": [
    {"path": "src/feature.ts", "mode": "CreateOrOverwrite"}
  ]
}
```

### After (Chunked Processing)

```json
{
  "instruction": "Implement the complete feature spec",
  "spec_chunks": [
    {
      "index": 0,
      "section": "1. Requirements",
      "content": "## 1. Requirements\n\n...",
      "instruction": "Implement the '1. Requirements' section",
      "bytes": 1116
    },
    {
      "index": 1,
      "section": "2. Implementation",
      "content": "## 2. Implementation\n\n...",
      "instruction": "Implement the '2. Implementation' section (chunk 2/6)",
      "bytes": 1449
    }
  ],
  "allowed_files": [
    {"path": "src/feature.ts", "mode": "CreateOrOverwrite"}
  ]
}
```

## Implementation Status

### ✅ Completed

- [x] Added `SpecChunk` struct to `code_generation_agent.rs`
- [x] Added `spec_chunks` optional field to `CodeGenerationRequest`
- [x] Endpoint `POST /api/v1/llm/digest-spec` functional in rust-llm-sidecar
- [x] Tests verify 11KB spec → 26 chunks

### 🚧 TODO (Next Steps)

- [ ] Update `generate_and_write()` to detect `spec_chunks` presence
- [ ] Implement sequential chunk processing:
  ```rust
  if let Some(chunks) = &request.spec_chunks {
      for chunk in chunks {
          // Generate code for this chunk
          // Include previous 2 chunks as context
          // Merge results
      }
  } else {
      // Fall back to single instruction processing
  }
  ```
- [ ] Update `build_prompt()` to handle chunk context
- [ ] Add integration test with real digest-spec endpoint
- [ ] Update missions that use CodeGenerationAgent to include spec chunking step

## Workflow

### 1. Caller Pre-processes Spec

```typescript
// En el caller (Node.js / TypeScript)
const specContent = await fs.readFile('large-spec.md', 'utf-8');

const digestResponse = await fetch('http://127.0.0.1:8092/api/v1/llm/digest-spec', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    spec: specContent,
    max_chunk_bytes: 2048
  })
});

const { chunks } = await digestResponse.json();
```

### 2. Caller Sends to CodeGenerationAgent

```typescript
const response = await fetch('http://127.0.0.1:8084/api/v1/subagents/execute', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    agent_name: 'CodeGenerationAgent',
    task_type: 'code_generation',
    parameters: {
      instruction: 'Implement complete feature from spec',
      spec_chunks: chunks, // ✅ Chunks pre-procesados
      allowed_files: [
        { path: 'src/feature.ts', mode: 'CreateOrOverwrite' }
      ]
    }
  })
});
```

### 3. CodeGenerationAgent Processes Chunks (TODO)

```rust
async fn generate_and_write(&self, request: &CodeGenerationRequest) -> Result<...> {
    if let Some(chunks) = &request.spec_chunks {
        // Sequential chunk processing
        let mut all_files = Vec::new();
        let mut context_window = Vec::new();
        
        for (idx, chunk) in chunks.iter().enumerate() {
            tracing::info!(
                "Processing chunk {}/{}: {}",
                idx + 1,
                chunks.len(),
                chunk.section
            );
            
            // Build prompt with chunk content + previous 2 chunks as context
            let prompt = build_chunk_prompt(
                chunk,
                &context_window,
                request,
                &language
            );
            
            // Generate code for this chunk
            let generated = self.ollama.generate(&prompt).await?;
            let files = parse_generated_files(&generated)?;
            
            // Merge files (overwrite if same path, append if new)
            merge_files(&mut all_files, files);
            
            // Update context window (keep last 2 chunks)
            context_window.push(chunk.clone());
            if context_window.len() > 2 {
                context_window.remove(0);
            }
        }
        
        // Write all merged files
        self.writer.write_files(&all_files, request)?;
        Ok(all_files)
    } else {
        // Fallback: single instruction processing (existing logic)
        // ...
    }
}
```

## Benefits

1. **No Hallucination**: Cada chunk <2KB cabe en el context window sin truncar
2. **Coherence**: Los chunks mantienen separación lógica por secciones markdown
3. **Context Continuity**: Incluir chunks previos mantiene coherencia entre secciones
4. **Fallback Compatibility**: Si `spec_chunks` no está presente, usa `instruction` tradicional

## Example: Mission with Spec Chunking

```json
{
  "name": "implement-large-feature",
  "steps": [
    {
      "agent_name": "SpecDigestAgent",
      "task_type": "digest_spec",
      "parameters": {
        "spec_path": "docs/large-feature-spec.md",
        "max_chunk_bytes": 2048
      },
      "output_binding": "feature_spec_chunks"
    },
    {
      "agent_name": "CodeGenerationAgent",
      "task_type": "code_generation",
      "parameters": {
        "instruction": "Implement complete feature from spec",
        "spec_chunks": "{{feature_spec_chunks}}",
        "allowed_files": [
          {"path": "src/feature.ts", "mode": "CreateOrOverwrite"},
          {"path": "src/feature.test.ts", "mode": "CreateOrOverwrite"}
        ]
      }
    }
  ]
}
```

## Related Files

- **Implementation**: `rust-autonomous-sidecar/src/subagents/code_generation_agent.rs`
- **Endpoint**: `rust-llm-sidecar/src/digest.rs`
- **API Docs**: `docs/SPEC_DIGESTION_API.md`
- **Capability Spec**: `docs/ACCION_CAPACIDADES_LATENTES_TOP3.md` (#2 SPEC DIGESTION >2048B)

## Next Session Tasks

1. Implementar lógica de chunked processing en `generate_and_write()`
2. Crear helper `build_chunk_prompt()` que incluya contexto de chunks previos
3. Implementar `merge_files()` para combinar archivos generados por múltiples chunks
4. Agregar test de integración end-to-end con digest-spec + CodeGenerationAgent
5. Actualizar misiones existentes que fallan por specs grandes
