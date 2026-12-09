# Solicitud de Patente Provisional (borrador de trabajo)

> **Estado**: borrador técnico para revisión con agente de patentes.
> **Titular propuesto**: ByeBut / ByeBut Foundation Sovereign Core.
> **Fecha de divulgación**: 2026-12-09.
> **Inventor**: Andrés Pereira / ByeBut.
> **SHA-256 del documento** (excluyendo esta línea): `d97cbe7d5312c50b629b177aa0107156cd1304937f976dfaed9e6b0cc41db55e`
> **Aviso**: esto NO es una presentación ante oficina de patentes; es la
> documentación técnica que la sustenta. La prioridad se ancla
> criptográficamente vía `patent-forge vault` (Merkle SHA-256 sobre el
> estado del repo) en `.patent-forge/ledger.jsonl`. Revisar con
> profesional de PI antes de presentar (prior art search formal
> pendiente).

---

## 1. Título

**Sistema y método de sala de consejo virtual en primera persona para
interacción conversacional con enjambres de agentes autónomos
embodimentados, con delegación de tareas verificable y separación
ejecutor/validador.**

(Concepto: "Consejo VR" — dashboard inmersivo donde los agentes del
Panteón ocupan roles físicos en una oficina virtual y el usuario les
habla como si compartiera el espacio.)

## 2. Resumen (Abstract)

Un sistema de interfaz gráfica inmersiva implementado por computadora
que presenta un espacio virtual tridimensional en perspectiva de
primera persona ("camera-ego view") en el que múltiples agentes de
software autónomos —cada uno con una identidad visual persistente
("figura del Panteón"), un rol funcional y una persona conversacional
propia— aparecen embodied en posiciones fijas de una sala de reunión
(p.ej., una mesa de conferencias en una oficina). El sistema:

1. renderiza a los agentes como avatares riggeados con animación
   procedural (idle, atención, gesto, reacción emocional) dentro de una
   escena 3D navegable por el usuario;
2. detecta la "entrada" del usuario al espacio y dispara comportamientos
   de presencia por agente (mirada dirigida al usuario, emote de
   bienvenida, toma de palabra) de forma independiente por agente;
3. mantiene por agente un canal de chat persistente con persona
   inyectada en el prompt del modelo de lenguaje, donde el agente puede
   (a) responder conversacionalmente, (b) proponer una acción delegable
   mediante un marcador estructurado, y (c) tras confirmación explícita
   del usuario (frase o gesto de UI), invocar la ejecución real del
   subagente correspondiente en un orquestador externo, devolviendo el
   resultado al canal conversacional;
4. enruta consultas de nicho entre agentes ("consultas cruzadas") de
   modo que un agente que requiere un dato específico solicita la
   respuesta a otro agente especialista del enjambre y la incorpora a
   su respuesta, registrando la consulta en el ledger de eventos;
5. separa las funciones de ejecución y validación: cada tarea delegada
   puede ser contrastada por un agente validador distinto
   (fact-checker / revisor), mostrando ambos resultados en el espacio
   virtual.

## 3. Campo técnico

Interfaces humano-agente (HAI), visualización inmersiva de sistemas
multi-agente, embodiment de agentes de software, orquestación de
tareas con aprobación humana, separación de funciones
seguridad-por-diseño (executor/verifier), avatares procedurales.

## 4. Antecedentes

- Los sistemas multi-agente existentes (AutoGen, CrewAI, MetaGPT,
  Devin-like orchestrators) exponen agentes como texto o APIs; no
  existe un espacio navegable donde cada agente tenga presencia física
  persistente, rol visible y comportamiento de "estar en la sala".
- Los chatbots con avatar (ANAM, Tavus, HeyGen) animan un único
  avatar reactivo; no representan un *consejo* de agentes con
  identidades, dominios y capacidades heterogéneas coexistiendo en un
  mismo espacio con división executor/validador.
- Los entornos virtuales tipo "reunión" (Gather, Virbela, Horizon
  Workrooms) representan humanos; extenderlos a agentes de software
  autónomos con delegación real de tareas verificables no es conocido
  en el estado del arte.

## 5. Descripción detallada

### 5.1 Escena y embodiment

- Escena 3D (Three.js/WebGL) con una oficina/sala de reuniones:
  mesa, sillas, iluminación, fondo. Las "sillas" están pre-asignadas a
  los agentes del consejo (Panteón): cada agente tiene un `seat_id`, un
  `agent_name` técnico, una `figure` (nombre propio) y un `domain`.
- Avatar riggeado por agente (cuerpo + cabeza + brazos + props
  opcionales: anteojos, herramientas) con estados de animación:
  `idle`, `listening`, `thinking`, `speaking`, `celebrating`,
  `concerned`. Los emotes se disparan por eventos del canal de chat
  (mensaje entrante → listening; generación en curso → thinking;
  respuesta TTS → speaking).
- Cámara en primera persona: el usuario "entra" a la sala (transición
  de puerta/spawn) y los agentes ejecutan una coreografía de
  bienvenida: gira de cabeza hacia el usuario (sistemas de mirada
  procedural), emote `wave`/`happy` escalonado con jitter temporal
  para evitar sincronización robótica.

### 5.2 Canal conversacional por agente

- Cada agente del consejo mantiene su propia sesión de chat
  persistente (historial por `agent_name`), con persona inyectada en
  el estado del sistema del LLM: figura mitológica como guía de estilo,
  dominio funcional como especialidad, regla "si no sabés, decilo".
- El usuario selecciona con qué agente habla (UI de selector con
  avatar del agente) o se dirige por voz/espacio: "Atenea, ¿qué plan
  harías con X?".

### 5.3 Marcador de delegación y confirmación dual

- La persona del agente incluye la instrucción de cerrar propuestas de
  trabajo real con un marcador estructurado (p.ej., `[DELEGAR?]`).
- La UI detecta el marcador, lo oculta del texto visible y presenta una
  acción explícita: botón "Delegar" y/o detección de frases de
  confirmación ("dale", "confirmo", "hacelo").
- Al confirmarse, el frontend invoca el endpoint de ejecución del
  orquestador de subagentes con `agent_name` del agente seleccionado,
  `parameters.goal` = tarea acordada en la conversación, y
  `parameters.chat_context` = extracto reciente del diálogo.
- La ejecución puede ser síncrona o asíncrona (`background: true` +
  polling de `/tasks/{id}`); la UI muestra estados intermedios
  ("Atenea está planificando…") y renderiza el resultado como mensaje
  del agente en el canal.

### 5.4 Consulta cruzada entre agentes (agent-to-agent)

- Cuando un agente necesita un dato que excede su dominio (p.ej.,
  Atenea necesita un cálculo predictivo), el sistema ejecuta una
  consulta al agente especialista correspondiente y devuelve su
  respuesta como contexto para la respuesta del agente consultante —
  patrón ya usado internamente por el orquestador (consultor del
  predictor antes de planificar), generalizado a cualquier par de
  agentes del registro.
- Cada consulta cruzada se registra en el event bus (tipo
  `agent.consult`) con `from_agent`, `to_agent`, `query_digest` y
  `latency_ms`, alimentando métricas de colaboración.

### 5.5 Separación ejecutor/validador visible

- Las tareas delegadas que producen artefactos verificables (docs,
  código, claims) se enrutan automáticamente a un agente validador
  (fact-checker / revisor de diffs) cuyo veredicto se muestra en el
  espacio virtual como una segunda "voz" (p.ej., Némesis/Temis
  levantan la mano o muestran un panel de verificación).

## 6. Reivindicaciones (borrador)

1. **Reivindicación independiente (método)**: método implementado por
   computadora para interacción humano-agente en un espacio virtual
   tridimensional en perspectiva de primera persona, que comprende:
   renderizar una escena 3D que contiene una pluralidad de avatares de
   agentes de software en posiciones predefinidas; mantener por cada
   agente un canal de chat con persona persistente; recibir una entrada
   del usuario dirigida a un agente seleccionado; y, tras confirmación
   explícita del usuario, invocar la ejecución de una tarea por el
   agente correspondiente en un orquestador externo y devolver el
   resultado al canal conversacional.
2. **Reivindicación dependiente**: el método de la reivindicación 1,
   donde cada agente ejecuta un comportamiento de presencia
   independiente al detectar la entrada del usuario, incluyendo
   orientación de mirada procedural y emote de bienvenida con jitter
   temporal.
3. **Reivindicación dependiente**: el método de la reivindicación 1,
   donde la respuesta del agente incluye un marcador estructurado que
   habilita una acción de delegación confirmable por el usuario mediante
   gesto de UI o frase de confirmación.
4. **Reivindicación dependiente**: el método de la reivindicación 1,
   donde un agente emite una consulta a un segundo agente especialista
   del enjambre para obtener un dato fuera de su dominio, y el segundo
   agente devuelve una respuesta que se incorpora al contexto del
   primero.
5. **Reivindicación dependiente**: el método de la reivindicación 1,
   donde el resultado de la tarea delegada es contrastado por un agente
   validador distinto del agente ejecutor y ambos veredictos se
   presentan al usuario en el espacio virtual.
6. **Reivindicación de sistema**: sistema que comprende un renderizador
   WebGL de escena 3D en primera persona, un orquestador de chat con
   inyección de persona por agente, un cliente del endpoint de ejecución
   de subagentes y un registro de eventos de consulta cruzada entre
   agentes.

## 7. Notas para el agente de patentes

- **Prior art search pendiente**: verificar contra patentes de
  "virtual agents meeting space", "embodied conversational agents",
  "multi-agent UI dashboards" (posibles clases G06F 3/01, G06F 9/50,
  G06T 19/00, H04L 67/52).
- **Diferenciadores defendibles**: (a) persona persistente por agente
  inyectada en estado del LLM con regla anti-invención; (b) marcador
  estructurado de delegación con confirmación dual UI/frase;
  (c) consulta cruzada agente-a-agente registrada en event bus;
  (d) separación ejecutor/validador *visible en el espacio*;
  (e) coreografía de entrada con mirada procedural por agente.
- **Modo de protección**: candidata a patente de utilidad (método +
  sistema) y/o modelo de utilidad si se implementa como diseño
  ornamental de la sala. Trade-secret anchor ya sellado por
  patent-forge vault.
- **Relación con otras divulgaciones ByeBut**: complementa
  `IP_REGISTRATION_API_AGENT_RS_...` (chat con agente del Panteón),
  `IP_REGISTRATION_GOAL_PIPELINE_RS_...` (consulta cruzada en
  pipelines) y `IP_REGISTRATION_REBUILD_SIDECAR_MJS_NERVIO` (infra de
  ejecución). Esta invención cubre la **capa de presentación inmersiva
  + interacción**, no la ejecución en sí.
