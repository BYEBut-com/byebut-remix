# LLM Quota Report — 2026-12-09T23:28:03.884Z (window: todo)

Total: 95040 requests, ok=90.9%, tokens=6.998.980

## Modelos (top por volumen)

| modelo | n | ok% | avg ms | tokens |
|---|---|---|---|---|
| nomic-embed-text:latest | 86629 | 96.5% | 29393 | 2.643.367 |
| gemini-embedding-001 | 4332 | 4.8% | 887 | 4.182 |
| gemini-flash-lite-latest | 3021 | 69.5% | 2943 | 4.134.282 |
| qwen2.5:1.5b-instruct | 450 | 48.2% | 42062 | 114.900 |
| byebut-mistral:latest | 317 | 33.4% | 684095 | 24.909 |
| openai/gpt-oss-120b | 174 | 23.0% | 610 | 51.109 |
| qwen2.5-coder:7b | 54 | 42.6% | 502186 | 22.343 |
| gemini-3.6-flash | 40 | 85.0% | 18485 | 2.065 |
| gemini-3.1-flash-lite | 6 | 83.3% | 1403 | 1.672 |
| GLM-5.3 | 3 | 100.0% | 0 | 0 |
| deepseek-chat | 2 | 0.0% | 1033 | 0 |
| gemini-3.5-flash | 2 | 100.0% | 255426 | 12 |
| openai/gpt-oss-20b | 2 | 50.0% | 449 | 133 |
| Meta-Llama-3.3-70B-Instruct | 1 | 0.0% | 1024 | 0 |
| gemini-2.5-flash | 1 | 0.0% | 1126 | 0 |

**Mejor chat model (evidencia):** `gemini-3.6-flash` — ok 85%, n=40, avg 18485ms

## Task types con modelo

| task_type | modelo | n | ok% | avg ms |
|---|---|---|---|---|
| analysis | gemini-3.6-flash | 3 | 100% | 0 |
| audit | gemini-3.6-flash | 3 | 100% | 0 |
| audit_report | gemini-3.6-flash | 1 | 100% | 0 |
| classification | gemini-flash-lite-latest | 1 | 100% | 796 |
| code | openai/gpt-oss-120b | 1 | 100% | 0 |
| code_analysis | openai/gpt-oss-120b | 2 | 100% | 0 |
| code_generation | openai/gpt-oss-120b | 5 | 100% | 0 |
| doc_verify | gemini-3.6-flash | 3 | 100% | 0 |
| document_summary | gemini-flash-lite-latest | 1 | 100% | 0 |
| documentation | gemini-3.6-flash | 1 | 0% | 1534 |
| e2e_tasktype_probe | qwen2.5-coder:7b | 1 | 100% | 39269 |
| e2e_tasktype_probe | gemini-3.6-flash | 1 | 100% | 0 |
| fusion:Test fusion session | qwen2.5-coder:7b | 1 | 100% | 65774 |
| fusion_delegate | qwen2.5:1.5b-instruct | 1 | 100% | 32104 |
| fusion_delegate_manual | qwen2.5:1.5b-instruct | 2 | 100% | 5698 |
| fusion_turn | qwen2.5-coder:7b | 3 | 100% | 222414 |
| general | gemini-3.6-flash | 4 | 100% | 0 |
| insight | gemini-3.6-flash | 1 | 100% | 0 |
| llm | gemini-3.6-flash | 1 | 100% | 0 |
| selfplay_llm | gemini-flash-lite-latest | 557 | 97.5% | 3067 |
