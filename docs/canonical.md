# Canonical Training Datasets — ByeBut

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

**Created**: 2026-11-06 (Ola 2.5 of `reports/FLOW_INCONSISTENCY_AUDIT_2026-11-06.md`)
**Last verified against disk**: 2026-11-11 (post-restore `c5314b60` de `rust-sidecar/` — los facts que digan "rust-sidecar eliminado" están OBSOLETOS, ver §Rules)
**Purpose**: Single source of truth for all datasets used to train/fine-tune ByeBut agents and the `byebut-mistral` Ollama model.

## Layout

| Dir            | Files                                         | Domain                                              | Records |
| -------------- | --------------------------------------------- | --------------------------------------------------- | ------- |
| `cross_agent/` | `cross_agent_learning_dataset.jsonl`          | Cross-agent task→expected_output (legal, ESG, etc.) | 34      |
| `cross_agent/` | `cross_agent_learning_emerging_markets.jsonl` | Emerging markets analysis                           | 12      |
