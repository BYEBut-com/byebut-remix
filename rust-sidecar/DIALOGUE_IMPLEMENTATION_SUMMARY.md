# Implementación del Pack de Diálogo Coherente - ByeBut Agent

## Resumen de Implementación

Se ha implementado el pack de diálogo coherente para el agente ByeBut en Rust, siguiendo las especificaciones del documento `BYEBUT_AGENT_DIALOGUE_PACK.md`.

## Componentes Implementados

### 1. Dialogue Gate (`src/modules/dialogue_gate.rs`)

- **Router de intenciones**: Clasificación de mensajes en 6 categorías (SOCIAL, REPAIR, META, FACT, ACTION, CODE)
- **Modos de conversación**: Chat, Operator, Code, SilenceData
- **Gestión de memoria**: Historial de 12 turnos con VecDeque
- **Prioridad de clasificación**: REPAIR > META > ACTION > CODE > FACT > SOCIAL
- **Patrones regex**: Detección de saludos, frustración, cambios de modo, preguntas de estado, acciones operativas, y código

### 2. System Prompts (`src/modules/system_prompts.rs`)

- **system_chat**: Prompt para modo chat (rioplatense, corto, sin dumps de repo)
- **system_code**: Prompt para modo código (módulo específico, no el monorepo entero)
- **system_operator**: Prompt para modo operador (estado real o callarse)
- **Few-shots**: 7 ejemplos de conversación correcta
- **Anti-templates**: Frases prohibidas (playa + stack, conocimiento vivo, etc.)

### 3. Chat Interface Actualizada (`src/agent_interface/chat_interface.rs`)

- **Integración con Dialogue Gate**: Clasificación antes de procesar mensajes
- **Gestión de modos**: Seteo explícito desde chips o texto libre
- **Estado real**: Solo reporta datos si existen en state, nunca inventa
- **History de 12 turnos**: Mantenido por dialogue gate
- **Fallback responses**: Respuestas simples cuando LLM no está disponible
- **Soporte LLM**: Método `with_llm_client` para integración con AdvancedLLMClient

### 4. LLM Integration Mejorada (`src/llm_integration/llm_client.rs`)

- **generate_with_dialogue**: Nuevo método para generar respuestas con prompts de diálogo
- **System prompts dinámicos**: Formateo con estado, historial y grounding
- **Few-shots integrados**: Ejemplos de conversación incluidos en el prompt
- **Grounding on-demand**: Solo en modo CODE con snippets específicos

### 5. API Endpoints Nuevos (`src/api/agent.rs`)

- **POST /api/agent/dialogue/mode**: Setear modo explícitamente (desde chips)
- **POST /api/agent/dialogue/state**: Actualizar estado de conversación
- **GET /api/agent/dialogue/state**: Obtener modo y estado actual
- **Chat mejorado**: Soporta parámetro `mode` en request

## Archivos Modificados

1. `src/modules/dialogue_gate.rs` - NUEVO (425 líneas)
2. `src/modules/system_prompts.rs` - NUEVO (256 líneas)
3. `src/modules/mod.rs` - Agregados exports
4. `src/agent_interface/chat_interface.rs` - Integración dialogue gate + system prompts
5. `src/llm_integration/llm_client.rs` - Método generate_with_dialogue
6. `src/api/agent.rs` - Nuevos endpoints de diálogo
7. `src/lib.rs` - Exports públicos
8. `Cargo.toml` - Agregada dependencia regex

## Comportamiento Esperado

### Flujo de Conversación Correcto

```
"Hola hola Cómo estamos" → "Acá andamos. ¿Y vos?"
"Respóndeme cómo estás" → "Dale. Bien, quieto en la consola. ¿Y vos?"
"podemos mantener un diálogo" → "Sí. Te contesto al hilo, no te recito el repo."
"quiero inspeccionar código" → "¿landing-next, server, rust-sidecar, device-agent o supabase?"
```

### Reglas Clave Implementadas

- **Duda → SOCIAL**: Nunca default a "conocimiento vivo del repo"
- **Estado real o callarse**: Si devices/co2 van null, no hay alucinación
- **History de 12 turnos**: Sin esto no hay diálogo, hay tickets sueltos
- **Grounding on-demand**: Solo en CODE, nunca el mismo bloque 2 veces
- **Anti-templates**: Prohibido emitir "playa + stack" o "conocimiento vivo"

## Configuración Frontend

Para usar el nuevo sistema, el frontend debe:

1. **Chips setean modo explícito**:

```javascript
// Chip de modo chat
POST /api/agent/dialogue/mode
{ "mode": "chat" }

// Chip de acción
POST /api/agent/chat
{
  "message": "sync_devices_unified",
  "mode": "operator" // Modo explícito desde chip
}
```

2. **Texto libre no dispara tools automáticas**:

```javascript
// Texto libre normal
POST /api/agent/chat
{
  "message": "Hola hola Cómo estamos",
  // Sin mode → default chat, no sync automático
}
```

3. **Actualizar estado real**:

```javascript
// Cuando tengas datos reales de tools
POST /api/agent/dialogue/state
{
  "state": {
    "mode": "operator",
    "devices": ["tablet-123", "laptop-456"],
    "co2_week_kg": 14.8,
    "sentry": "armed",
    "kill_switch": "off"
  }
}
```

## Testing

### Pruebas Unitarias (ya implementadas)

- `test_social_classification` - Saludos clasificados como SOCIAL
- `test_repair_classification` - Frustración clasificada como REPAIR
- `test_meta_classification` - Meta conversación clasificada como META
- `test_action_classification` - Acciones clasificadas como ACTION
- `test_code_classification` - Código clasificado como CODE
- `test_fact_classification` - Estado clasificado como FACT
- `test_conversation_history` - Historial limitado a 12 turnos
- `test_mode_change` - Cambios de modo funcionan

### Pruebas de Aceptación (manual)

1. "hola cómo estás" → Responder estado anímico en 1-2 frases, sin playa/puertos
2. "no te pregunté el stack" → Acknowledge + volver al hilo, sin dump
3. "contame un chiste corto" → Chiste + pregunta, sin CO2 ni devices
4. "quiero mirar código del sidecar" → Pedir archivo/síntoma, sin listar 4 runtimes
5. "cuántos devices hay" → "no está en estado" o cifra real, sin tablets de demo

## Build Status

✅ **Compilación exitosa** (con warnings aceptables de código legacy no usado)
⚠️ **Advertencias**: Campos y métodos legacy no usados en nueva implementación

## Próximos Pasos

1. **Testeo del frontend**: Actualizar `/dashboard/agent` para usar los nuevos endpoints
2. **Integración LLM**: Configurar API key para usar AdvancedLLMClient real
3. **Tool execution**: Implementar ejecución real de tools en modo ACTION
4. **Grounding system**: Implementar fetch de código para modo CODE
5. **State updates**: Conectar tools reales (CO2 tracker, device sync) para actualizar estado

## Notas Técnicas

- **El clasificador NLP child-safety NO se usa para diálogo**: Se creó DialogueGate separado
- **Repo no es system prompt**: El repo es una tool, system prompt es la voz
- **Regex simple**: Detección rápida sub-milisegundo para gate
- **Anti-alucinación**: Estado null = callarse, nunca inventar cifras
- **Rioplatense hardcodeado**: Idioma y tono fijos en system prompts

## Compatibilidad

- ✅ Backward compatible con API existente
- ✅ Fallback responses cuando LLM no disponible
- ✅ Legacy code preservado (aunque no usado)
- ✅ Funciona sin API key de LLM (modo fallback)
