# LLM Routing — puntero de compatibilidad

Este archivo existía como matriz de tiers sobre Ollama local (qwen2.5, byebut-mistral, qwen2.5-coder). Esa arquitectura fue reemplazada: la inferencia vigente es remota (Gemini/Groq/Claude via Kaggle proxy/OpenAI Astra) con route_table + UCB1 aprendido, sirviendo `rust-llm-sidecar` en `:8092`.

**Fuente de verdad canónica: `docs/LLM_ROUTING.md`** (verificado contra código y runtime; precedencia: código > ese doc).

No mantener una segunda matriz aquí — contradice el routing vivo y configura modelos que ya no existen. Si una regla de tier sigue vigente, vive en el doc canónico.
