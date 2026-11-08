# Canonical Training Dataset — ByeBut (FASE 1.4)

**Status**: Consolidation Complete (2026-11-07)
**Total Examples**: 210
**Schema Version**: 2.0
**Maintenance**: Active

---

## Overview

The canonical training dataset is the **single source of truth** for all agent training, fine-tuning, and retrieval-augmented generation (RAG) in ByeBut.

### Key Facts

- **Location**: `.agents/training/canonical/`
- **Format**: JSONL (JSON Lines, one record per line)
- **Schema**: Multi-format (see `SCHEMA.json`)
- **Integration**: `rust-shared-modules::llm::canonical_rag` + Ollama `byebut-mistral`
- **Reload Endpoint**: `POST /api/v1/autonomous/reload-dataset` (port 8084)

---

## Directory Structure

```
canonical/
├── MANIFEST.md                          # Inventory & usage guide
├── SCHEMA.json                          # Unified v2 schema definition
├── README.md                            # This file
├── codebase/
│   └── codebase_facts.jsonl            # Repo structure, agents, endpoints (16 ex)
├── cross_agent/
│   ├── cross_agent_learning_dataset.jsonl     # Task→output pairs (34 ex)
│   ├── cross_agent_learning_emerging_markets.jsonl  # Market pain points (34 ex)
│   └── repo_facts_subagents.jsonl      # Subagent registry (4 ex)
├── fusion/
│   └── fusion_calculations.jsonl       # DPG, CAG, CO2 fusion math (4 ex)
├── operations/
│   └── agent_operations.jsonl          # How-to: endpoints, engines, API (18 ex)
├── pricing/
│   └── pricing_calculations.jsonl      # SSOT: tiers, ROI, billing formulas (6 ex)
├── prompts/
│   ├── ultra_maestro_rust_excellence.jsonl       # Rust code patterns (10 ex)
│   └── ultra_master_ide_dashboards_ux.jsonl      # UI/UX design (10 ex)
├── research/
│   ├── construction_ai_training_dataset.jsonl    # Job market data (10 ex)
│   ├── esg_research_context.jsonl                # ESG standards (10 ex)
│   ├── esg_unified_dataset.jsonl                 # ESG task→output (27 ex)
│   └── monetization_research_context.jsonl       # Legal-tech India market (8 ex)
└── self_generated/
    └── self_training.jsonl             # Agent self-training (append-only, 19 ex)
```

### Domain Distribution

| Domain         | Count | Purpose                                         |
| -------------- | ----- | ----------------------------------------------- |
| Codebase       | 20    | Repo facts, module ownership, subagent registry |
| Cross-Agent    | 68    | Task execution, market research, learning       |
| Fusion         | 4     | Mathematical formulas for fusion engines        |
| Operations     | 18    | API endpoints, how-to guides, troubleshooting   |
| Pricing        | 6     | Revenue models, billing calculations            |
| Prompts        | 20    | Code excellence, design principles              |
| Research       | 65    | ESG, construction, monetization, market context |
| Self-Generated | 19    | Agent-validated examples (append-only)          |

---

## Usage

### 1. Load Dataset for RAG

```rust
use rust_shared_modules::llm::canonical_rag::CanonicalDataset;

// Load from disk
let dataset = CanonicalDataset::load(".agents/training/canonical")?;
println!("Loaded {} examples", dataset.len());

// Or load with repo docs
let dataset = CanonicalDataset::load_repo(".")?;

// Retrieve top-k relevant examples
let hits = dataset.retrieve("how do subagents register?", 3);
for ex in hits {
    println!("Domain: {}, Query: {}", ex.domain, ex.query);
}
```

### 2. Reload Dataset at Runtime

**Endpoint**: `POST /api/v1/autonomous/reload-dataset`
**Port**: 8084 (rust-autonomous-sidecar)

```bash
curl -X POST http://localhost:8084/api/v1/autonomous/reload-dataset \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Response**:

```json
{
  "status": "success",
  "examples_loaded": 210,
  "schema_version": "2.0",
  "fingerprint": "sha256:canonical-dataset-v2",
  "reload_timestamp": "2026-11-07T12:34:56Z"
}
```

### 3. Ollama Integration

The dataset is used in **few-shot prompting** with Ollama:

```bash
# Generate with dataset context
ollama run byebut-mistral "How do we handle autonomous agent failures?"
# → Uses RAG to inject relevant examples from canonical/operations/
```

**Model**: `byebut-mistral:7b-instruct-q4_K_M`
**System Prompt**: Hardcoded in `canonical_rag.rs::BYEBUT_SYSTEM_PROMPT`

---

## Schema Formats

### Format 1: SFT (Supervised Fine-Tuning)

Used for direct prompt→response training.

```json
{
  "domain": "Technology",
  "input": {
    "query": "What is a circuit breaker in Rust?"
  },
  "expected_output": {
    "answer": "...",
    "code_example": "..."
  },
  "confidence": 1.0,
  "source": "verified"
}
```

### Format 2: Knowledge Records

Used for market research and contextual retrieval.

```json
{
  "domain": "ESG",
  "pain_point": "Companies need ISO 14001 certification",
  "solution": "ByeBut ESG Certification Module",
  "capability_byebut": "Automate verification workflows",
  "region": "LATAM",
  "vertical": "Legal-Tech"
}
```

### Format 3: Repository Facts

Used for codebase-grounded answers.

```json
{
  "domain": "codebase",
  "source_file": "AGENTS.md",
  "query": "Where is the canonical_rag module?",
  "output": "rust-shared-modules/src/llm/canonical_rag.rs"
}
```

---

## Maintenance

### Adding Examples

1. **New research or manual curation**: Add to the matching subdirectory
   - `research/` for market/domain knowledge
   - `prompts/` for code/design patterns
   - `operations/` for API/how-to guides

2. **Agent self-training**: Append to `self_generated/self_training.jsonl`
   - Must have `input.query` + `expected_output` + `confidence`
   - Endpoint rejects `[SIMULATED]` outputs
   - Dataset reloaded in-memory after each append

### Deduplication

```bash
# Check for duplicate queries
jq -r '.input.query' canonical/*/*.jsonl | sort | uniq -d

# Fingerprint entire dataset
sha256sum <(cat canonical/*/*.jsonl | sort) > canonical.fingerprint
```

### Validation Rules

- **No simulated outputs**: Examples from `[SIMULATED]` agents are rejected
- **UTF-8 required**: All text must be valid UTF-8
- **Domain enum**: Must match `SCHEMA.json::field_schema.domain.values`
- **Required fields**: `prompt`, `response`, `domain` (varies by schema)

---

## Integration Points

### Rust Modules

| Module                                    | Usage                                       |
| ----------------------------------------- | ------------------------------------------- |
| `rust-shared-modules::llm::canonical_rag` | Loads & retrieves examples                  |
| `rust-shared-modules::llm::ollama`        | Generates embeddings for semantic retrieval |
| `rust-autonomous-sidecar`                 | Reloads dataset, appends self-training      |

### Express Routes

| Endpoint                             | Method | Purpose                                          |
| ------------------------------------ | ------ | ------------------------------------------------ |
| `/api/v1/autonomous/reload-dataset`  | POST   | Reload canonical dataset at runtime              |
| `/api/v1/subagents/dataset/examples` | POST   | Append validated examples to self_training.jsonl |

### Ollama

- **Model**: `byebut-mistral:latest`
- **System Prompt**: Injected from `BYEBUT_SYSTEM_PROMPT`
- **Few-shot Context**: Top-3 retrieved examples prepended to user query

---

## Performance

| Operation              | Latency | Notes                                |
| ---------------------- | ------- | ------------------------------------ |
| Load dataset           | ~50ms   | 210 examples, JSONL parsing          |
| Retrieve (keyword)     | ~5ms    | HashSet tokenize + score             |
| Retrieve (semantic)    | ~20ms   | Cosine similarity, 210 embeddings    |
| Rebuild semantic index | ~2s     | Batch embed via Ollama, 32 at a time |
| Reload endpoint        | <500ms  | In-memory refresh, no I/O            |

**Optimization**: Semantic index built on-demand with throttle (120s between retries on failure).

---

## Testing

```bash
# Load canonical dataset
cargo test -p rust-shared-modules canonical_rag::tests::loads_canonical_dataset -- --nocapture

# Verify retrieval
cargo test -p rust-shared-modules canonical_rag::tests::retrieves_relevant_examples -- --nocapture

# Test with repo docs
cargo test -p rust-shared-modules canonical_rag::tests::load_repo_indexes_docs -- --nocapture
```

---

## Troubleshooting

### Dataset Not Loading

```
Error: "Directorio canónico no encontrado: .agents/training/canonical"
```

**Solution**: Run from workspace root. Or use absolute path:

```rust
let ds = CanonicalDataset::load("/full/path/to/.agents/training/canonical")?;
```

### Reload Endpoint 404

```
curl: (7) Failed to connect to localhost port 8084
```

**Solution**: Verify `rust-autonomous-sidecar` is running:

```bash
cargo run -p rust-autonomous-sidecar --release
# Port 8084 must be listening
```

### Low Semantic Index Quality

**Solution**: Rebuild index after dataset changes:

```rust
dataset.rebuild_semantic_index("http://localhost:11434", "nomic-embed-text").await?;
```

---

## See Also

- `MANIFEST.md` — Inventory of all datasets and usage rules
- `SCHEMA.json` — Formal field definitions and validation
- `.agents/training/` — Related Ollama Modelfile, training scripts
- `rust-shared-modules/src/llm/` — Implementation code
- `docs/TRAINING_LOOP.md` — End-to-end agent learning workflow

---

**Last Updated**: 2026-11-07
**Maintained By**: ByeBut Agent Team
**License**: Internal use only (ByeBut Trade Secret)
