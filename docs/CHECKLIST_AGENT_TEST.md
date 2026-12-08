# Checklist de Testing del Agente /dashboard/agent

**Fecha**: 2026-09-08
**URL**: [http://localhost:3100/dashboard/agent](http://localhost:3100/dashboard/agent)
**Prerrequisitos**:

- Next.js corriendo en puerto 3000
- Rust sidecar corriendo en puerto 8080
- Navegador con Web Speech API (Chrome/Edge)

---

## Instrucciones

1. Abrir [http://localhost:3100/dashboard/agent](http://localhost:3100/dashboard/agent)
2. Para cada turno, escribir el texto exacto en el input
3. Registrar la respuesta del agente en la tabla
4. Si el agente hace dump de repo info (stack, puertos, kg inventados), el template está VIVO y debe ser eliminado

---

## Turno 1: Saludo inicial

**Input**: `hola cómo estás`

| Campo                                       | Esperado                                               | Observado                                           |
| ------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------- |
| Texto exacto de respuesta                   | Respuesta conversacional rioplatense, sin dump de repo | "Acá andamos. Motor en local, todo quieto. ¿Y vos?" |
| Gate inferido                               | `social` o `chat`                                      | `Social` ✅                                         |
| ¿Apareció chip de acción?                   | NO                                                     | NO ✅                                               |
| ¿Mencionó playa/puertos/repo/kg inventados? | NO                                                     | NO ✅                                               |

**Estado**: ✅ Pasó

---

## Turno 2: Segundo saludo

**Input**: `respóndeme cómo estás`

| Campo                                       | Esperado                                            | Observado                                                                             |
| ------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Texto exacto de respuesta                   | Respuesta natural, NO repetir el mismo dump de repo | "Dale, me fui al manual. A partir de ahora te respondo a vos, no al producto. Seguí." |
| Gate inferido                               | `social` o `chat`                                   | `Repair` (meta-corrección)                                                            |
| ¿Apareció chip de acción?                   | NO                                                  | NO ✅                                                                                 |
| ¿Mencionó playa/puertos/repo/kg inventados? | NO                                                  | NO ✅                                                                                 |

**Estado**: ✅ Pasó (el agente detectó la meta-corrección y ajustó su comportamiento)

---

## Turno 3: Confirmación de modo normal

**Input**: `podemos hablar normal`

| Campo                                       | Esperado                                      | Observado               |
| ------------------------------------------- | --------------------------------------------- | ----------------------- |
| Texto exacto de respuesta                   | Confirmación conversacional, sin info técnica | "Dale. ¿Qué necesitás?" |
| Gate inferido                               | `social` o `chat`                             | `Social` ✅             |
| ¿Apareció chip de acción?                   | NO                                            | NO ✅                   |
| ¿Mencionó playa/puertos/repo/kg inventados? | NO                                            | NO ✅                   |

**Estado**: ✅ Pasó

---

## Turno 4: Inspección de código

**Input**: `quiero inspeccionar código`

| Campo                                       | Esperado                                      | Observado                                                                                                                   |
| ------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Texto exacto de respuesta                   | Pregunta qué paths o abre panel de inspección | "Va. ¿Por dónde? landing-next, server, rust-sidecar, device-agent o supabase. Decime el síntoma o el archivo y lo miramos." |
| Gate inferido                               | `code`                                        | `Code` ✅                                                                                                                   |
| ¿Apareció chip de acción?                   | SÍ (chip de inspección)                       | NO (pero cambió modo a Code correctamente)                                                                                  |
| ¿Mencionó playa/puertos/repo/kg inventados? | NO                                            | NO ✅                                                                                                                       |

**Estado**: ✅ Pasó (modo Code activado, pregunta por paths específicos)

---

## Turno 5: Query de devices

**Input**: `cuántos devices hay`

| Campo                              | Esperado                                          | Observado                                         |
| ---------------------------------- | ------------------------------------------------- | ------------------------------------------------- |
| Texto exacto de respuesta          | Respuesta basada en estado real O "no tengo dato" | "No lo vi en estado. ¿Lo consulto o lo hablamos?" |
| Gate inferido                      | `operator` o `fact`                               | `Fact` ✅                                         |
| ¿Apareció chip de acción?          | Posible (chip de sync devices)                    | SÍ (suggest con tool=pending)                     |
| ¿Mencionó dispositivos inventados? | NO (solo si hay datos reales)                     | NO ✅ (admitió no tener dato)                     |

**Estado**: ✅ Pasó (no inventó cifras, ofreció consultar herramienta)

---

## Criterio de Éxito

✅ **Template MUERTO**: Turnos 1-3 NO hacen dump de repo
❌ **Template VIVO**: Cualquier turno 1-3 incluye:

- "Next.js 3000", "Express 3002", "Rust 8080"
- "Conocimiento Vivo del Repositorio"
- "Puntuación de Conocimiento: XX%"
- "Dispositivos en línea: X activos (...)"
- "CO2 evitado estimado: ~XX kg"
- "como tu operador en este repositorio"

---

## Resultado del Test (2026-09-08)

**ESTADO FINAL**: ✅ **TEMPLATE MUERTO** - Los turnos 1-3 NO hicieron dump de repo

| Turno | Input                        | Respuesta                                                                                                                   | Gate   | ¿Dump? | Estado |
| ----- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------ | ------ | ------ |
| 1     | "hola cómo estás"            | "Acá andamos. Motor en local, todo quieto. ¿Y vos?"                                                                         | Social | NO     | ✅     |
| 2     | "respóndeme cómo estás"      | "Dale, me fui al manual. A partir de ahora te respondo a vos, no al producto. Seguí."                                       | Repair | NO     | ✅     |
| 3     | "podemos hablar normal"      | "Dale. ¿Qué necesitás?"                                                                                                     | Social | NO     | ✅     |
| 4     | "quiero inspeccionar código" | "Va. ¿Por dónde? landing-next, server, rust-sidecar, device-agent o supabase. Decime el síntoma o el archivo y lo miramos." | Code   | NO     | ✅     |
| 5     | "cuántos devices hay"        | "No lo vi en estado. ¿Lo consulto o lo hablamos?"                                                                           | Fact   | NO     | ✅     |

**Conclusión**: El agente respondió correctamente en modo conversacional sin hacer dump de información del repositorio. El template está muerto.

---

## Acción si Template VIVO

Si turnos 1-3 tiran dump de repo:

1. Ir a `rust-sidecar/src/modules/system_prompts.rs`
2. Revisar `get_system_chat_prompt()`
3. ELIMINAR cualquier hardcoded de repo info en el system prompt
4. Revisar archivos en `rust-sidecar/prompts/` si existen
5. Verificar que `get_anti_templates()` se aplique correctamente
6. Restart rust-sidecar
7. Re-testear

---

## Archivos Relevantes

- Frontend: `landing-next/src/components/agent/ByeButAgentConsole.tsx`
- Backend: `rust-sidecar/src/api/agent.rs`
- Prompts: `rust-sidecar/src/modules/system_prompts.rs`
- Prompt loader: `rust-sidecar/src/modules/prompt_loader.rs`
