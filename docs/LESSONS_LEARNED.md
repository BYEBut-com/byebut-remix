# LESSONS LEARNED — Registro de incidentes y patrones de falla

> **Propósito**: Documentar casos concretos de cosas que salieron mal, por qué fallaron y cómo evitar que se repitan.  
> **Regla**: Cada entrada tiene fecha, contexto, qué falló, causa raíz y cómo prevenirlo.  
> **Estado volátil**: No va acá (eso es `docs/STATE.md`).  
> **Doctrina de trabajo**: Eso es `AGENTS.md`.

---

## 2026-12-05 — GPT Luna 6: Delegación bloqueada por infraestructura desincronizada

### Contexto

- **Agente**: GPT Luna 6 (sesión anterior en BC Code / VS Code Copilot)
- **Tarea**: Implementar los ocho gaps del plan de innovación (capacidades de media local + TTS)
- **Fecha**: 2026-12-05 (análisis post-hoc en sesión Devin)

### Los ocho gaps pendientes

Según `docs/PROMPT_VSCODE_COPILOT_SUBAGENTS_ORCHESTRATION.md`:

1. **TTS local** - síntesis de voz neural con Kokoro-82M (reemplazar Flite básico)
2. **Voice Interface local** - pipeline speech-to-speech con Whisper + Ollama + Flite
3. **Image-to-Video (FFmpeg-based)** - transformación de imagen a video
4. **Conversational Editing (Chat-based)** - edición de imágenes via chat
5. **9 Aspect Ratios** - soporte para 9 ratios de aspecto (parcialmente implementado)
6. **Video Extension** - extensión de videos
7. **Catálogo local de plugins** - marketplace de plugins
8. **Speech-to-Speech** - endpoint speech-to-speech

### Qué falló

#### Falla #1: Endpoint UMS respondió 404

- **Endpoint**: `GET /api/v1/metrics/query` (Universal Measurement System)
- **Comportamiento**: El proceso Express activo en `:3102` respondió 404
- **Código fuente**: El router está correctamente montado en `server/routes/loader.ts`
- **Problema**: El proceso corre `tsx server/index.ts` sin watch mode
- **Resultado**: Código nuevo vs proceso viejo desincronizado

#### Falla #2: Delegación bloqueada por política del entorno

- **Tarea**: Ejecutar writers para los ocho gaps vía el swarm
- **Bloqueo**: El acceso de ejecución al sidecar local quedó bloqueado por la política del entorno
- **Respeto a restricciones**: El agente NO eludió:
  - Autenticación (`x-sidecar-key`)
  - Gate Nervio (sistema nervioso central)
- **Resultado**: Ningún writer se ejecutó, UMS y Nervio permanecen abiertos

### Causa raíz

1. **Infraestructura desincronizada**: Cambios en código sin reinicio del servicio correspondiente
2. **Falta de canal autorizado**: El entorno no tenía un canal habilitado para writers en el sidecar local
3. **Ausencia de pre-flight**: No se corrió `npm run session:check` antes de delegar tareas

### Cómo prevenir que se repita

#### Antes de delegar tareas al swarm

1. **Verificar sincronización de runtime**:
   - Si hubo cambios en `server/routes/loader.ts` o rutas Express, reiniciar el proceso
   - Usar `pm2 restart byebut-api` o control de servicio apropiado
   - Reprobar endpoints críticos después de reiniciar

2. **Verificar canal autorizado para escritura**:
   - Asegurar que `BYEBUT_NERVIO_HOOK=on` y `BYEBUT_NERVIO_GATE=on` estén configurados
   - Verificar que el sidecar local tenga el canal de writers habilitado
   - Consultar `docs/COPILOT_NERVIO_GUIDE.md` para coordinación de writes

3. **Correr pre-flight obligatorio**:
   - `npm run session:check` antes de cualquier tarea de implementación
   - Si exit code 1 → hay críticos caídos, levantarlos primero
   - El output del check indica cómo levantar servicios (`dev.mjs up`, `pm2 resurrect`)

#### Durante la ejecución

4. **Si un endpoint devuelve 404**:
   - NO marcar como bloqueado de inmediato
   - Reiniciar el servicio correspondiente
   - Reprobar antes de concluir que hay un problema

5. **Coordinación con Nervio**:
   - Usar el skill `byebut-nervio` para coordinar writes concurrentes
   - Emitir `write_intent` antes de tocar archivos
   - Emitir `implement` cuando termine
   - Ver `docs/COPILOT_NERVIO_GUIDE.md` para flujo completo

#### Post-verification

6. **Test/typecheck específico**:
   - Correr el test más específico del cambio realizado
   - Ej: si se tocó rutas metrics → `npm --prefix server test -- server/routes/metrics.test.ts`

7. **Actualizar estado volátil**:
   - Si cambió estado de sidecars, puertos o features → actualizar `docs/STATE.md`
   - Si hubo conocimiento reusable → destilar a battery canónica (skill `byebut-knowledge-distill`)

8. **Re-verificar infraestructura**:
   - Si se tocaron servicios/infra → correr `npm run session:check` de nuevo
   - Asegurar que todo esté healthy antes de cerrar

### Referencias

- Guía Nervio para Copilot/GPT/Luna: `docs/COPILOT_NERVIO_GUIDE.md`
- Guía Duo para Copilot/GPT/Luna: `docs/COPILOT_DUO_GUIDE.md`
- Estado actual del sistema: `docs/STATE.md`
- Manual operativo: `AGENTS.md`
- Pre-flight: `scripts/setup/session-check.mjs`

---

## Plantilla para futuros incidentes

Cuando agregues un nuevo caso, seguí esta estructura:

```markdown
## FECHA — Título corto

### Contexto
- **Agente/Sesión**: ...
- **Tarea**: ...
- **Fecha**: ...

### Qué falló
- Falla #1: ...
- Falla #2: ...

### Causa raíz
1. ...
2. ...

### Cómo prevenir que se repita
#### Antes de ...
#### Durante ...
#### Post-verification ...

### Referencias
- ...
```
