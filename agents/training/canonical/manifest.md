# Canonical Training Datasets Manifest

## Summary

The `manifest.md` file provides a comprehensive overview of the canonical training datasets used for ByeBut agents and the `byebut-mistral` Ollama model.

## Directory Structure

- **cross_agent/**
  - `cross_agent_learning_dataset.jsonl`: Dataset containing cross-agent task→expected_output for legal, ESG, etc.
  - `cross_agent_learning_emerging_markets.jsonl`: Dataset focusing on emerging markets.
  - `repo_facts_subagents.jsonl`: Dataset related to repository facts for subagents.

## Data Coverage

### Domains Represented

- Legal
- ESG
- Emerging Markets
- Repository Facts

### Sources of Data Indexed

- `cross_agent/cross_agent_learning_dataset.jsonl`
- `cross_agent/cross_agent_learning_emerging_markets.jsonl`
- `cross_agent/repo_facts_subagents.jsonl`

## Limits of Retrieval by Keywords

- The datasets are regularly updated and verified to ensure accuracy.
- Any outdated or irrelevant records are marked as OBSOLETOS and should be updated or removed.
