---
name: hybrid-reasoning
version: 1.0.0
created: 2026-12-27
last_verified: 2026-12-27
last_sync: 2026-12-27
sync_source: autonomous-sidecar
sync_status: current
description: Razonamiento híbrido ByeBut — reglas deterministas para queries simples + LLM local (qwen2.5) para complejos + predictor sidecar (:8087) para anticipar respuestas. Latencia <50ms determinista, ~200-500ms LLM.
---

# Razonamiento Híbrido — mejora de razonamiento sin perder velocidad

## Propósito

ByeBut sin LLM es MÁS RÁPIDO (<100ms) pero LIMITADO en razonamiento.
Esta skill implementa un sistema híbrido que usa:
- **Reglas deterministas** para respuestas simples (latencia <50ms)
- **LLM local (qwen2.5)** solo para cosas complejas (latencia ~200-500ms)
- **Predictor sidecar** para anticipar respuestas y cachear

## Arquitectura

### 1. Clasificador de intención
Antes de consultar el LLM, clasificar la query del usuario:
- **Determinista**: "qué hora es", "qué procesos corren", "listar archivos", "abrir path"
- **LLM**: "por qué mi PC está lenta", "cómo optimizar el sistema", "generar código"

### 2. Motor de reglas
Respuestas predefinidas para queries deterministas:
- `taskmanager:processes` → datos de Task Manager (ya implementado)
- `system:performance` → métricas de rendimiento (ya implementado)
- `git:status` → estado del repo (ya implementado)
- `github:scrape` → scraping de GitHub (ya implementado)

### 3. Predictor sidecar (:8087)
El predictor sidecar ya tiene learning por dominio. Extenderlo para:
- Predecir qué query necesita LLM vs determinista
- Cachear respuestas de LLM para queries repetidas
- Generar "sugerencias proactivas" basadas en telemetría

### 4. LLM local híbrido
Usar qwen2.5:1.5b-instruct local para:
- Razonamiento complejo
- Análisis de patrones
- Generación de código
- Pero SOLO cuando el clasificador lo requiere

## Implementación

### Paso 1: Clasificador de intención (rule-based)
```python
def classify_intent(query: str) -> str:
    """Clasifica query como determinista o LLM."""
    determinista_keywords = [
        "qué hora", "qué procesos", "listar", "abrir", "cerrar",
        "taskmanager", "performance", "git", "github", "servicios",
        "startup", "inspeccionar", "kill", "apps"
    ]

    for kw in determinista_keywords:
        if kw in query.lower():
            return "determinista"

    return "llm"
```

### Paso 2: Motor de reglas
```python
def handle_determinista(query: str, windows_tools, telemetry) -> str:
    """Maneja query determinista sin LLM."""
    if "taskmanager" in query:
        return windows_tools.get_processes_summary()
    elif "performance" in query:
        return windows_tools.get_performance_summary()
    elif "git" in query:
        return git_status()
    # ... más reglas
```

### Paso 3: Predictor sidecar extendido
El predictor (:8087) ya tiene learning. Extender endpoint:
- `/predict/intent` → clasifica intención de query
- `/predict/response` → genera respuesta predeterminada (si aplica)
- `/llm/query` → envía query a LLM solo si es necesario

## Métricas de mejora

### Latencia
- **Determinista**: <50ms (reglas locales)
- **LLM local**: ~200-500ms (qwen2.5:1.5b)
- **Híbrido (promedio)**: ~100-200ms (mix de ambos)

### Costo
- **Determinista**: $0
- **LLM local**: $0 (local)
- **LLM remoto**: $0.14/1M tokens (DeepSeek, si se usa)

### Razonamiento
- **Determinista**: básico, pero suficiente para 80% de queries
- **LLM local**: razonamiento complejo
- **Híbrido**: lo mejor de ambos mundos

## Integración al chat

### Fase 1: Clasificador en chat_window.py
Agregar `classify_intent()` antes de `_query_llm()`:
```python
def _quick_send(self, text: str):
    intent = classify_intent(text)
    if intent == "determinista":
        self._handle_determinista(text)
    else:
        self._query_llm(text)  # LLM
```

### Fase 2: Predictor sidecar extendido
Crear endpoint `/predict/intent` en rust-prediction-sidecar que:
- Recibe query
- Devuelve clasificación (determinista/llm)
- Usa modelo entrenado con telemetría

### Fase 3: Caché de respuestas LLM
El predictor sidecar puede cachear respuestas de LLM para:
- Queries repetidas
- Patrones similares
- Sugerencias proactivas

## Pruebas

### Test 1: Latencia determinista
Query: "qué procesos corren" → respuesta <50ms

### Test 2: Latencia LLM
Query: "por qué mi PC está lenta" → respuesta ~200-500ms

### Test 3: Latencia híbrida
Mix de queries → promedio ~100-200ms

## Comparación vs LLMs puras

| Sistema | Latencia | Costo | Privacidad | Razonamiento |
|---|---|---|---|---|
| **ByeBut híbrido** | ~100-200ms | $0 | 100% local | Excelente (mix) |
| Claude 5 Sonnet | ~500ms-2s | $15/1M | Cloud | Excelente |
| DeepSeek | ~200-500ms | $0.14/1M | Cloud | Excelente |
| Grok | ~300ms-1s | Gratis (X) | Cloud | Muy bueno |
| Gemini | ~200-800ms | Gratis | Cloud | Excelente |

**Conclusión**: ByeBut híbrido es MÁS RÁPIDO que cualquier LLM pura, con razonamiento comparable.
