# Debate Generator — Audio Overview auto-hospedado

> ✅ Implementado v1 (2026-12-16). Genera debates audio estilo NotebookLM
> Audio Overview, pero 100% local: el guion JSON se destila directo a la
> battery canónica sin Whisper ni servicios externos de TTS.

## Qué hace

`docs/fuentes → LLM (:8092) → guion JSON → Piper TTS ×2 voces → ffmpeg → MP3`

Dos personas debaten el material fuente: por defecto **Atenea** (defiende lo
que funciona y el potencial) vs **Némesis** (escéptica: ataca gaps, errores,
deuda y riesgos). El resultado es audio + guion estructurado + transcript.

## Uso

```bash
node scripts/debate/gen-debate.mjs \
  --sources docs/MISSING_CAPABILITIES_2026-12-04.md docs/PENDIENTES.md \
  --topic "¿Qué le falta a ByeBut para ser production-grade?" \
  --turns 16 --emit-jsonl \
  --out debates/2026-12-16-gaps
```

Opciones útiles:

| Flag | Default | Qué hace |
|------|---------|----------|
| `--sources` | — | Archivos md/txt fuente (máx ~60k chars c/u, head+tail) |
| `--topic` | derivado | Tema explícito del debate |
| `--persona-a/b` | Atenea / Némesis | Posturas personalizables |
| `--turns` | 20 | Turnos totales (8-40) |
| `--model` | gemini-flash-lite-latest | Modelo del :8092 |
| `--voice-a/b` | es_AR-daniela-high / es_ES-davefx-medium | Voces Piper |
| `--from-script FILE` | — | Salta el LLM: re-voice un script.json existente |
| `--no-tts` | — | Solo guion + transcript |
| `--emit-jsonl` | off | Destila a `session_learnings.jsonl` |
| `--extract-actions` | off | Extrae acciones del guion → `actions.json` + ledger |
| `--pendientes` | off | Además appendiza items a `docs/PENDIENTES.md` |
| `--gap-ms` | 400 | Silencio entre turnos |

## Salidas (`--out`, default `debates/<fecha>-<slug>/`)

- `script.json` — guion estructurado, la fuente de verdad
- `transcript.md` — versión legible
- `llm_raw.txt` — respuesta cruda del LLM (debug)
- `audio/turno_*.wav` — un wav por turno + silencios
- `debate.mp3` — audio final

`debates/` está gitignored (artefactos generados).

## Piezas

- **LLM**: `POST :8092/api/chat` protocolo Ollama. OJO: el sidecar usa
  `max_tokens` default **512** para modelos remotos — el script pasa
  `options.num_predict: 8192`. El cache del sidecar (key = model+messages)
  se bustea con un system message que incluye timestamp.
- **TTS**: `tools/piper/piper/piper.exe` + voces en `tools/piper/voices/`.
  Texto por stdin, `--espeak_data tools/piper/piper/espeak-ng-data`.
- **Concat**: ffmpeg concat demuxer → mp3 22050Hz mono.

## Gotchas aprendidos (v1)

1. **Voces Piper rotas o robóticas**: `es_ES-sharvard-medium` crashea con
   `"aɪ" is not a single codepoint (ids=161,)` en cualquier español (bug de
   mapeo fonemas). `es_MX-ald-medium` funciona pero suena robótico y
   `es_MX-claude-high` habla ~25% más lento que daniela (ritmo arrastrado).
   **`es_ES-davefx-medium`** (peninsular) tiene ritmo casi idéntico a
   daniela-high (5.04s vs 4.89s en frase test) — voz B default.
   `es_AR-daniela-high` (femenina, rioplatense) anda bien (RTF ~0.7-1.2).
2. **Piper crashea flaky en turnos largos**: `"X is not a single codepoint"`
   aunque el mismo texto funcione standalone. El script reintenta partiendo
   por oraciones y concatenando los wavs parciales.
3. **El LLM mete "Nombre:" y `**` dentro del texto** → seStrippea antes
   de TTS/transcript (sino la voz dice "Atenea:" en voz alta).
4. **JSON del LLM**: `gemini-flash-lite` a veces emite escapes `\uXXXX`
   rotos → `extractJson` sanitiza `\\u` inválidos antes de parsear.
5. **`Array.map(basename)`**: `basename` recibe el índice como `suffix`
   → usar `(f) => basename(f)`.

## Destilación (sin Whisper)

`--emit-jsonl` agrega un record a
`.agents/training/canonical/self_generated/session_learnings.jsonl` con
`domain: debate:<slug>`, el guion completo como `expected_output` y
provenance (modelo, voces, fuentes). CanonicalRAG lo hereda a los agentes.

Ventaja vs NotebookLM: el audio es para humanos; **el JSON es para el
sistema** — conocimiento que se absorbe solo, sin ida y vuelta por ASR.

## Pipeline (v4 — temas + cierres con acuerdo)

1. **`--live`**: fetch `GET :9084|:8084/api/v1/subagents/capacity` (header
   `x-sidecar-key`, default `SIDECAR_API_KEY` de `.env`) → snapshot de
   capacity_pct_attributable, agent_faults, failure_scopes de los peores
   y mejores agentes. Los debatientes citan estos números.
2. **Briefing + temas** (1 llamada LLM, JSON): síntesis de fuentes +
   datos vivos + **3-4 temas ordenados** → `briefing.txt`.
3. **Bloques por tema**: cada tema tiene ~TURNS/temas turnos; los últimos
   2 son **cierre** (`kind:"propose"`/`"respond"`): propuesta de conclusión
   concisa + solución concreta + idea innovadora, y respuesta que deja
   acuerdo o disenso explícito. Turnos llevan `kind` y `theme` en
   script.json; transcript.md agrupa por `## tema` y marca cierres con ✦.
4. **Turnos reactivos** (una llamada LLM por turno): cada speaker ve solo
   el transcript hasta ese momento → interrupciones, citas textuales,
   cambios de opinión. Speaker forzado por alternancia estricta.
5. **Anti-tics**: regla de variación de energía en el prompt + dedup
   determinista de muletillas de apertura (>50% de turnos con el mismo
   opener → se diluye a 1 de cada 2).
6. TTS ×2 voces → ffmpeg concat → MP3.

Flags nuevos: `--live`, `--sidecar-url`, `--sidecar-key`, `--from-script`.

## Debate → trabajo (`--extract-actions`)

El debate no es solo audio: `--extract-actions` corre una llamada LLM extra
que convierte objeciones/acuerdos en **acciones concretas**:

```bash
node scripts/debate/gen-debate.mjs --from-script debates/X/script.json \
  --no-tts --extract-actions --pendientes
```

- `actions.json` por debate: `{title, detail, priority P0-P3, kind
  fix|feature|investigate|validate|decide, theme, evidence, suggested_agent}`
- **`.agents/data/debate_actions.jsonl`**: ledger canónico cross-debate
  (una línea por acción, status `pending`) — acá se acumula el trabajo
  que los debates producen
- `--pendientes`: appendiza sección fechada a `docs/PENDIENTES.md`

Pipeline completo del loop: `fuentes → debate audio → guion → acciones →
agentes/PENDIENTES → eventos medidos → session_learnings → mejor debate`.

## v2 — roadmap

- [ ] Inyección de datos vivos del sistema (success rates de `/capacity`,
      gaps de MISSING_CAPABILITIES, métricas del event hub) en el prompt
- [ ] Tercera persona "juez" que puntúa argumentos débiles y regenera
- [ ] Voces del panteón por rol (Atenea/Némesis ya son los defaults)
- [ ] Modo cron/semanal: auto-auditoría del sistema
- [ ] Output a `knowledge/audio-overviews/` para pipeline de transcripción
      batch como alternativa al emit-jsonl

## Dispatch al swarm (`scripts/debate/dispatch-actions.mjs`) ✅

Convierte las acciones `pending` del ledger en tasks reales del enjambre:

```bash
node scripts/debate/dispatch-actions.mjs [--dry-run] [--max N] [--status pending]
node scripts/debate/collect-outcomes.mjs --map <taskPrefix>=<actionId> ...
```

- Pre-flight contra `GET /api/v1/subagents/agents` (skip si no registrado)
- Dispatch `POST /api/v1/subagents/execute` (background) con delay entre
  acciones (`BYEBUT_DEBATE_DISPATCH_DELAY_MS`, default 5s — regulador)
- Poll de `/tasks/{id}` hasta estado terminal (timeout
  `BYEBUT_DEBATE_TASK_TIMEOUT_MS`, default 15min); auto-aprueba
  `repair-approvals` (`BYEBUT_DEBATE_AUTO_APPROVE`, default on)
- Cada dispatch y cada outcome se ancla en la blockchain L1:
  `kind=debate_action` / `debate_action_rejected` / `debate_action_outcome`
- Ledger update con `status` (done/failed/timeout), `task_id_sidecar`,
  `wall_time_ms`, `execution_time_ms`, `finished_at`

### Hallazgos de calibración (primera corrida real, 2026-12-16)

- La API de tasks devuelve `{status, response:{success, wall_time_ms,
  execution_time_ms, result}}` — las métricas viven en `.response`.
- `.env` es CRLF: `.` no matchea `\r`, hay que strippear antes del `$`.
- `parameters` de CodeGenerationAgent usa `deny_unknown_fields`:
  solo acepta `instruction, allowed_files[{path,mode:Create|Overwrite|
  Append}], evidence_files, language, natural_language, target_workspace,
  spec_chunks`. El wrapper genérico `{action: ...}` es rechazado.
- Nervio gate: `write_intent` puede ser rechazado por ownership/commitment
  conflict — los writes pasan por la médula, no por el agente suelto.
- `post_write_gate` rechaza contenido con markers literales (`###FILE`).
- Auto-modificación (un agente editándose a sí mismo) está gated por
  diseño — acciones de debate que piden eso van a fallar hasta que exista
  un canal formal de proposal→approval.

### Adapters por agente (schema estricto) ✅

`dispatch-actions.mjs` tiene `AGENT_ADAPTERS`: agentes con
`deny_unknown_fields` reciben `parameters` con la forma exacta de su
request en vez del wrapper genérico `{action:...}`. Hoy:

- **CodeGenerationAgent**: requiere `action.codegen = {path, mode:
  Create|Overwrite|Append, language?}` en la línea del ledger → mapea a
  `CodeGenerationRequest` (`instruction`, `allowed_files`, `language`,
  `natural_language`) + `required_capability: local_code_generation`.
- Restricción real: `post_write_gate` (DocumentWriterAgent) rechaza
  contenido con `###FILE` literal → no se puede Overwritear
  `code_generation_agent.rs` por esta vía. Acciones de escritura deben
  apuntar a archivos nuevos (`Create`) o sin ese marker.
- Verificado end-to-end (2026-12-16): acción "fragmentación de specs"
  → `spec_chunker.rs` (8.5KB, hash-chain SHA-256 + validate_chunks +
  5 tests) escrito por el agente, `mod spec_chunker;` cableado,
  `cargo test spec_chunker` 5/5 OK. Pendiente: rebuild+deploy del
  sidecar para que entre en runtime.
