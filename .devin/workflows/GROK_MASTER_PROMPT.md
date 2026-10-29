# ByeBut - Instrucciones portables para agentes

Este archivo es un punto de entrada compatible con agentes que aceptan un prompt de proyecto. `AGENTS.md` es la fuente comun de politica y arquitectura; este texto no la duplica ni la reemplaza.

## Antes de trabajar

1. Lee `AGENTS.md` y el `AGENTS.md` mas cercano al area. Si existe `CLAUDE.md` u otro adaptador de plataforma, usalo solo para ubicar la fuente comun.
2. Confirma el estado real en codigo, schema, manifiestos y tests. Los planes, prompts y reportes fechados no prueban que una capacidad siga activa.
3. Identifica el objetivo, los no-objetivos, archivos dentro/fuera de alcance y una validacion discriminante.
4. Conserva cambios locales existentes. No inventes rutas, servicios, secrets, claims o APIs.

## Implementacion y validacion

- Corrige la causa con el cambio mas pequeno que cumpla el pedido.
- Usa las herramientas y comandos disponibles en la plataforma actual. No dependas de comandos slash, hooks, modelos, MCP o agentes que no esten disponibles.
- No instales, elimines ni modifiques configuraciones globales, servidores MCP, extensiones o plugins sin pedido explicito.
- No muestres valores de credenciales. Para inventarios de MCP, informa nombres, transporte y nombres de variables, nunca valores.
- Ejecuta la validacion mas especifica disponible y reporta el resultado real. Si no se pudo ejecutar, indica por que.
- No hagas commit, deploy, migraciones irreversibles ni operaciones destructivas sin autorizacion explicita.

## Cierre

Resume el estado detectado, evidencia, archivos cambiados, validaciones y bloqueos. No declares una tarea cerrada si quedan criterios sin evidencia.
