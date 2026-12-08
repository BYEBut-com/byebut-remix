# Spec Digestion API

**Endpoint**: `POST /api/v1/llm/digest-spec`  
**Service**: rust-llm-sidecar (puerto 8092)  
**Status**: ✅ Implemented (2026-12-05)

## Overview

El endpoint `digest-spec` divide especificaciones grandes (>2KB) en chunks inteligentes basados en la estructura markdown, permitiendo que CodeGenerationAgent procese specs sin alucinar field names ni perder contexto.

## Request

```json
{
  "spec": "# Large Spec\n\n## Section 1\n\nContent...",
  "max_chunk_bytes": 2048
}
```

### Parameters

- **spec** (string, required): El contenido completo del spec en formato markdown
- **max_chunk_bytes** (number, optional): Tamaño máximo por chunk en bytes. Default: 2048

## Response

```json
{
  "status": "success",
  "chunks": [
    {
      "index": 0,
      "section": "1. Introduction",
      "content": "## 1. Introduction\n\nThis is...",
      "instruction": "Implement the '1. Introduction' section",
      "bytes": 1116
    }
  ],
  "total_chunks": 26,
  "total_bytes": 10754
}
```

### Response Fields

- **status**: "success" si la operación fue exitosa
- **chunks**: Array de chunks procesados
  - **index**: Índice del chunk (0-based)
  - **section**: Nombre de la sección markdown
  - **content**: Contenido del chunk (texto completo)
  - **instruction**: Instrucción contextual para CodeGenerationAgent
  - **bytes**: Tamaño del chunk en bytes
- **total_chunks**: Número total de chunks generados
- **total_bytes**: Total de bytes procesados

## Algoritmo

### 1. Detección de Headers

Detecta headers markdown de cualquier nivel (##, ###, ####):

```rust
fn header_level(line: &str) -> Option<usize> {
    // Detecta nivel del header por cantidad de #
    // Retorna Some(2) para ##, Some(3) para ###, etc.
}
```

### 2. División por Secciones

Agrupa el contenido por secciones coherentes:

```rust
fn split_by_sections(spec: &str) -> Vec<(String, String)> {
    // Divide por headers markdown
    // Retorna [(section_name, section_content), ...]
}
```

### 3. Subdivisión por Párrafos

Si una sección excede `max_chunk_bytes`, se subdivide por párrafos:

```rust
fn split_by_paragraphs(section_name: &str, content: &str, max_bytes: usize) -> Vec<(String, String)> {
    // Divide la sección en sub-chunks manteniendo párrafos completos
    // Genera nombres: "Section 2 (part 1)", "Section 2 (part 2)", etc.
}
```

### 4. Generación de Metadata

Cada chunk incluye:

- **section**: Nombre descriptivo de la sección
- **instruction**: Instrucción contextual para el agente ("Implement the 'X' section")
- **bytes**: Tamaño para validación

## Examples

### Example 1: Small Spec (Fit in One Chunk)

**Request**:

```bash
curl -X POST http://127.0.0.1:8092/api/v1/llm/digest-spec \
  -H "Content-Type: application/json" \
  -d '{"spec": "# Small Spec\n\n## Intro\n\nShort content.", "max_chunk_bytes": 2048}'
```

**Response**:

```json
{
  "status": "success",
  "chunks": [
    {
      "index": 0,
      "section": "Small Spec",
      "content": "# Small Spec",
      "instruction": "Implement the 'Small Spec' section",
      "bytes": 13
    },
    {
      "index": 1,
      "section": "Intro",
      "content": "## Intro\n\nShort content.",
      "instruction": "Implement the 'Intro' section (chunk 2/2)",
      "bytes": 25
    }
  ],
  "total_chunks": 2,
  "total_bytes": 38
}
```

### Example 2: Large Spec (11KB → 26 Chunks)

**Input**: 11KB spec con 9 secciones principales  
**Output**: 26 chunks de ~415-1500 bytes cada uno

Verificado con `test-digest-simple.ps1` - ver resultado en test output.

## Integration with CodeGenerationAgent

### Before (Hallucination Risk)

```typescript
// CodeGenerationAgent recibía spec completo de 11KB
const result = await generateCode({
  instruction: entireSpec, // ❌ 11KB → truncated/hallucinated
  model: 'byebut-mistral',
});
```

### After (Chunked Processing)

```typescript
// 1. Digest the spec
const digestResponse = await fetch('http://127.0.0.1:8092/api/v1/llm/digest-spec', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    spec: largeSpec,
    max_chunk_bytes: 2048,
  }),
});

const { chunks } = await digestResponse.json();

// 2. Process each chunk sequentially
const results = [];
for (const chunk of chunks) {
  const result = await generateCode({
    instruction: chunk.instruction,
    spec_content: chunk.content, // ✅ ~1500 bytes → no truncation
    context: results.slice(-2), // Include previous 2 chunks for continuity
    model: 'byebut-mistral',
  });
  results.push(result);
}

// 3. Merge results
const finalCode = mergeCodeChunks(results);
```

## Testing

### Unit Tests

```bash
cd rust-llm-sidecar
cargo test digest
```

Tests incluidos:

- `test_header_detection`: Verifica detección de headers markdown
- `test_extract_header_text`: Extrae texto sin símbolos #
- `test_small_spec`: Spec pequeño → pocos chunks
- `test_large_section_splitting`: Sección grande → subdivisión correcta

### Integration Test

```powershell
.\test-digest-simple.ps1
```

Verifica:

- ✅ Spec 2.6KB → 6 chunks (límite 1500 bytes)
- ✅ Spec 11KB → 26 chunks (límite 2048 bytes)
- ✅ Subdivisión por párrafos cuando sección excede límite
- ✅ Metadata correcta (section, instruction, bytes)

## Performance

- **Latency**: <50ms para specs de 11KB
- **Memory**: O(n) donde n = tamaño del spec
- **Concurrency**: Stateless, soporta requests concurrentes

## Error Handling

```json
{
  "error": "invalid or missing API key"
}
```

El endpoint requiere autenticación si `BYEBUT_LLM_API_KEYS` está configurado.

## Future Enhancements

1. **Smart Context Window**: Ajustar `max_chunk_bytes` según el modelo target
2. **Semantic Chunking**: Usar embeddings para agrupar contenido relacionado
3. **Chunk Overlap**: Incluir overlap configurable entre chunks para mejor continuidad
4. **Custom Delimiters**: Soportar delimiters custom además de headers markdown

## Related

- **Capability**: #2 SPEC DIGESTION >2048B en `docs/ACCION_CAPACIDADES_LATENTES_TOP3.md`
- **Implementation**: `rust-llm-sidecar/src/digest.rs`
- **Endpoint Registration**: `rust-llm-sidecar/src/main.rs` línea 149
- **Consumer**: CodeGenerationAgent (TODO: actualizar para usar chunks)
