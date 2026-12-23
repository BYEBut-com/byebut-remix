# Hybrid Reasoning Engine — razonamiento híbrido determinista + LLM

> Estado: ✅ implementado y verificado (2026-12-22)
> Ubicación: `device-agent/src/hybrid_reasoning_engine.py`
> Integración: `device-agent/src/chat_window.py` → `self.hybrid_engine.execute(query)`

## Qué es

Motor de razonamiento que decide **antes de llamar al LLM** si una query puede
responderse con reglas deterministas + caché local. El patrón central es:

```
query → clasificador de intención → ¿determinista?
                              ├─ sí → caché (0.01ms) → regla de dominio → respuesta
                              └─ no  → LLM local (qwen2.5) → respuesta
```

El **sigilo** es la clave: el caché vive en memoria del proceso, TTL 30s,
sin logs, sin disco, sin telemetría externa. La segunda consulta idéntica
responde en ~0.01ms sin tocar Windows API, git ni disco.

## Dominios cubiertos (11 + fallback LLM)

| Dominio | Ejemplos de query | Regla | Cold cache | Warm cache |
|---|---|---|---|---|
| `git` | "git status", "git log", "estado del git" | subprocess git (word-boundary regex) | ~100ms | 0.01ms |
| `files` | "listar directorio", "existe archivo X", "leer Y" | os.listdir/open | ~0.3ms | 0.01ms |
| `logs` | "error en logs", "warnings" | scan .log files (skip target/) | ~0.3ms | 0.01ms |
| `network` | "ping host", "http url" | subprocess ping / urllib | ~57ms-3.5s* | 0.01ms |
| `system` | "cpu", "ram", "disco" | psutil (interval=0, no bloqueante) | ~20ms | 0.01ms |
| `windows` | "procesos", "taskmanager", "performance" | WindowsAdminTools | ~11s* | 0.01ms |
| `database` | "sqlite", "postgres", "mysql" | file scan / pg_isready | ~18ms | 0.01ms |
| `time` | "qué hora es", "fecha" | datetime.now | ~0.1ms | 0.01ms |
| `supabase` | "estado de supabase" | socket checks :54321/:54322 + env vars (sin valores) | ~390ms | 0.01ms |
| `github` | "github candidates", "repos harvest" | lee candidates.jsonl ya harvestado | ~0.4ms | 0.01ms |
| `telemetry` | "insights", "cómo estuvo mi cpu hoy" | lee knowledge/system-telemetry/ | ~0.2ms | 0.01ms |
| `llm` / `llm_fallback` | todo lo demás + queries que la regla no reconoció | qwen2.5:1.5b local | ~300ms | — |

\* Cold cache de Windows/network es I/O real; el warm cache lo vuelve instantáneo.

## Fallback inteligente

Si la regla de un dominio devuelve "Comando X no reconocido", el engine trata la
query como `llm_fallback` y la manda al LLM — nunca muestra "no reconocido" al
usuario cuando la query necesita razonamiento. Respuestas válidas como
"No se encontraron archivos" o "Postgres no está corriendo" NO disparan fallback.

## Métricas medidas (reales, no estimadas)

```
Cold cache (primera llamada):
  git status        → 100ms
  cpu del sistema   → 22.7ms  (antes 1027ms con interval=1 — corregido a interval=0)
  qué hora es       → 0.1ms
  listar archivos   → 0.3ms
  ping google.com   → 3562ms  (I/O real de red)
  error en logs     → 0.3ms

Warm cache (segunda llamada, misma query):
  todo              → 0.01ms   (speedup 10x a 350,000x según dominio)
```

**Speedup promedio observado: ~114x** (cold→warm).

## Por qué funciona (el razonamiento)

1. **La mayoría de las queries de un usuario se repiten** — "qué procesos corren"
   se pregunta decenas de veces por día. Cachear la respuesta es la optimización
   más barata que existe.
2. **Las APIs de Windows son I/O-bound** — `psutil.process_iter` tarda ~11s con
   ~300 procesos. Sin caché, cada pregunta al chat paga ese costo.
3. **El clasificador es rule-based** — <1ms, sin modelo, sin tokens, sin red.
   Solo manda al LLM lo que realmente necesita razonamiento.
4. **Graceful degradation** — si una regla falla o no reconoce la query,
   cae al LLM. El usuario nunca ve un error por un dominio no cubierto.

## Patrón replicable a otros sectores

El mismo patrón (clasificador → caché → regla → fallback LLM) aplica a:

- **GitHub harvest**: clasificar queries de repos → caché de resultados API
- **Supabase queries**: caché de resultados frecuentes por TTL
- **Scraping web**: caché de páginas scrapeadas
- **Logs del swarm**: parseo determinista de eventos antes de mandar al LLM
- **Métricas de telemetría**: las lecturas de `telemetry_collector` ya son
  snapshots — el engine puede responder "cómo estuvo mi CPU hoy" desde
  `system_learning` sin LLM

## Circuito de aprendizaje (telemetría → insights)

Verificado end-to-end el 2026-12-22:

```
TelemetryCollector._collect_snapshot()     → CPU/RAM/disco/procesos reales
        ↓ _write_snapshot()
knowledge/system-telemetry/telemetry_YYYY-MM-DD.jsonl   (append-only)
        ↓ SystemLearning.learn(days=N)
_patrones detectados: high_cpu, high_ram, system_load_
        ↓
knowledge/system-telemetry/insights/insights_YYYY-MM-DD.json
        ↓ _rule_telemetry en el engine
Chat responde "insights de telemetría" / "cómo estuvo mi cpu hoy"
```

Ejemplo real de la primera corrida:
- Snapshot: CPU 25.8%, RAM 89.2% (21.3GB/23.9GB)
- Patrones detectados: `rust-analyzer.exe` 32.5% RAM promedio,
  `vmmem` 5.2% RAM, sistema RAM 89.2% (crítico)

## Cómo extender (agregar un dominio nuevo)

1. Agregar keywords al `classify_intent()` — dominio nuevo antes del fallback LLM.
   Ojo con el orden: los checks más específicos van primero (`github` antes de
   `git` porque "github" contiene "git"; `logs` antes de `git` con exclusión).
2. Agregar el método `_rule_<dominio>` al engine y registrarlo en `self._rule_engines`.
3. El caché funciona automáticamente (key = dominio + hash de la query).
4. Si la regla no puede responder, devolver "Comando X no reconocido" → el
   engine hace fallback a LLM solo.

## Archivos

- `device-agent/src/hybrid_reasoning_engine.py` — engine (clasificador + caché + reglas)
- `device-agent/src/windows_admin_tools.py` — Windows API con su propio caché TTL 30s
- `device-agent/src/chat_window.py` — integración: `_quick_send` → `hybrid_engine.execute()`
- `device-agent/src/telemetry_daemon.py` — daemon pm2 persistente (loop snapshots + HTTP API :8097)
- `device-agent/src/benchmark_hybrid.py` — benchmark cold vs warm cache
- `.agents/skills/hybrid-reasoning/SKILL.md` — skill de razonamiento híbrido

## Bugfix 2026-12-22 — path repo_root

Las reglas `supabase`, `github` y `telemetry` usaban
`Path(os.path.dirname(__file__)).parent.parent.parent` — un `.parent` de más.
`dirname(__file__)` ya devuelve `device-agent/src`, así que 3 parents llegaban a
`Desktop/` en vez de `ByeBut Remix/` → todas respondían "no encontrado" aunque los
datos existieran. Fix: `.parent.parent` (src → device-agent → repo root).

## HTTP API del daemon (:8097)

El daemon corre el loop de snapshots Y el server en un solo proceso pm2
(`byebut-telemetry-daemon`). Endpoints (sigilo: sin access logs, CORS abierto
solo para 127.0.0.1):

- `POST /query` `{"text": "..."}` → mismo resultado que `engine.execute()`
  (`{response, source, latency_ms, cached}`)
- `GET /alerts` → `active_alerts.json` (patrones críticos del último learning)
- `GET /telemetry/summary` → resumen del día
- `GET /insights` → último `insights_*.json`
- `GET /health` → `{"status":"ok","engine":true}`

Decoding de POST: UTF-8 primero, fallback cp1252 (curl/Windows manda texto local
en cp1252 → sin el fallback, `UnicodeDecodeError` silencioso).
