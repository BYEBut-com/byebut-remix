# Robot Twin FPV — Spec de Diseño

> **Estado**: 🟡 MVP parcial implementado (2026-12-22): `device-agent/src/camera_agent.py` (detections-only, cv2 opcional) + `POST /api/v1/device-agent/camera/detections` (deviceAgent.ts) + tabla `robot_detections` (migración 20261222040000). Pendiente: aplicar migración, wiring de CameraAgent en main.py, emisión Nervio `robot:detection`, viewer FPV. Inspirado en el documental "Tecnologías chinas" (gemelos digitales + robots con cámaras), invertido: ByeBut hace lo mismo pero **self-hosted y soberano** — el video nunca sale del dispositivo.
> **Verticales destino**: Familias (núcleo), Seguridad/Sentry, Agro, Empresas/Logística, Gobierno/B2G.
> **Regla madre**: esto es observabilidad de agentes, NO vigilancia. Todo lo que sube al server es descriptor cifrado o frame bajo demanda explícita — nunca video crudo continuo (ver §6).

## 1. Qué es

Sistema que permite **ver desde dentro lo que ve un agente-robot**: la cámara del dispositivo como "ojos", superpuesta sobre un gemelo digital (mapa/escena 2D-3D) del entorno que el agente está observando, más un stream de "pensamientos" (decisiones, detecciones, alertas) sincronizado por timestamp.

Tres capas sincronizadas:

1. **FPV (primera persona)**: stream de video de la cámara con anotaciones de detección (bounding boxes, etiquetas, confianza) en tiempo real.
2. **Twin (dónde está)**: representación del entorno — mapa del hogar/oficina/establecimiento con pose del agente y su frustum de visión dibujado.
3. **Thought stream (por qué)**: log de decisiones del agente — qué detectó, qué regla aplicó, qué alertó.

La magia no es cada capa sola: es que las tres estén **alineadas por timestamp** (`ts_ms`), de modo que podés hacer click en un evento del thought stream y ver el frame exacto que lo originó.

## 2. Arquitectura

```
[EDGE — dispositivo del agente]
  device-agent (Python) + módulo camera.py
    ├─ captura frames (cv2, N ms)
    ├─ CV on-device (MediaPipe/YOLO-nano) → detecciones
    ├─ IMU/pose si hay (opcional)
    └─ cifrado Crypto Envelope de payloads sensibles
        │
        │  WSS /api/v1/robot-twin/stream  (frames + eventos)
        ▼
[SERVER — express-api :3102]
  routes/robotTwin.ts  → proxy + auth + rate limit
        │
        ├──▶ rust-media-sidecar :8083   (decode/process frames si hace falta)
        ├──▶ rust-autonomous-sidecar :8084 (CV pesado / VQA / clasificación)
        ├──▶ rust-llm-sidecar :8092     (narración: "qué está viendo")
        └──▶ Nervio (event bus)         (publica robot:* events)
        │
        ▼
[VIEWER — interno primero]
  /ide → panel "Robot Twin" (NO público hasta madurar)
    ├─ FPV: video + overlay detecciones
    ├─ Twin: mapa/escena + pose + frustum
    └─ Thought: timeline de eventos con seek al frame
```

## 3. Contratos

### 3.1 WebSocket de stream (edge → server)

`WSS /api/v1/robot-twin/stream?agent_id=<id>&token=<session>`

Mensajes JSON (binarios solo para frames JPEG):

```jsonc
// frame (binario, header JSON previo o envelope msgpack — decidir en impl.)
{ "type": "frame", "ts_ms": 1734800000000, "seq": 1042, "w": 640, "h": 480 }

// detecciones (por frame o batch)
{ "type": "detections", "ts_ms": 1734800000000, "seq": 1042,
  "items": [ { "label": "person", "conf": 0.91, "bbox": [x,y,w,h],
               "track_id": 7, "on_device_model": "yolo-nano-v3" } ] }

// pose / telemetría (si disponible)
{ "type": "pose", "ts_ms": ..., "x": 1.2, "y": 0.4, "yaw_deg": 87.3 }

// evento de decisión (thought)
{ "type": "thought", "ts_ms": ..., "kind": "rule_applied|alert|vqa",
  "text": "persona detectada en zona restringida — horario 22:00",
  "refs": { "seq": 1042 } }

// heartbeat / control
{ "type": "ping" }  /  { "type": "pong" }
```

Reglas:
- `seq` monótono por agente → permite reordenar y hacer seek.
- Todo mensaje lleva `ts_ms` (mismo reloj que Nervio, UTC).
- El server **no persiste frames** por defecto: reenvía a viewers suscriptos y descarta (ring buffer en RAM de últimos ~30s para "rewind").

### 3.2 Eventos Nervio

Usar `EventKind::Custom(String)` (ya existe en `rust-sidecar/crates/nervio/src/event.rs`):

- `robot:frame_meta` — solo metadata (seq, ts, detecciones count). **NUNCA** el frame.
- `robot:detection` — detección significativa (conf > umbral o clase sensible: person, face, weapon...).
- `robot:alert` — el agente decidió alertar (conecta con Security Sentry).
- `robot:pose` — throttled (1 Hz máx.) para no inundar el bus.

Esto hace que cualquier sidecar/agente del swarm pueda suscribirse a "ojos" de otros agentes — base del modo manada (§5 fase 3).

### 3.3 Schema de detección (persistible)

```sql
-- detecciones agregadas (no video): sirve para analytics y "rewind" semántico
robot_detections(
  id, agent_id, ts_ms, seq,
  label, conf, bbox_json, track_id,
  thought_ref,          -- FK lógico al evento Nervio que la originó
  encrypted_payload     -- Crypto Envelope si lleva contexto sensible
)
```

## 4. Componentes nuevos vs. existentes

| Pieza | Estado | Trabajo |
|---|---|---|
| `device-agent` cámara | NO existe (hoy: psutil, screen-time, APScheduler) | Nuevo `src/camera_agent.py`: captura cv2, corre detector on-device, emite WS. Reusa heartbeat/registro existentes. |
| Endpoint WS en express | NO existe | `server/routes/robotTwin.ts`: auth (mismo gate que device-agent), proxy a viewers, rate limit. |
| Viewer FPV | NO existe | Página interna en `/ide` (protegida por `checkAdminAccess` o flag dev). React + `<video>`/canvas overlay. |
| Twin 2D | Parcial | Mapa SVG/Canvas del entorno + pose + frustum. Fase 2 puede ser 2D — el 3D (Godot/Unity vía game-dev-sidecar) es fase posterior. |
| CV pesado | Catálogo existe | `computer_vision.rs` (autonomous-sidecar) hoy es enum `VisionTask` sin implementación — este spec le da primer caso de uso real. |
| Narración VQA | LLM-sidecar | "¿Qué está viendo el robot?" on-demand, no continuo (costo). |
| Privacidad | Crypto Envelope | Superpoder existente — cifrar payloads sensibles end-to-end. |

## 5. Fases

- **Fase 0 — PoC latencia** (validar antes de escribir código de producto): script Python standalone que capture webcam local → WS local → viewer HTML mínimo. Métrica: latencia frame-a-frame < 500 ms, sin tocar device-agent ni server.
- **Fase 1 — "Un ojo"**: módulo `camera_agent.py` en device-agent + route WS + viewer `/ide` con FPV + detecciones on-device. Sin twin todavía.
- **Fase 2 — "El espejo"**: twin 2D del entorno (plano del hogar/oficina editable), pose del agente, frustum de cámara, click-en-evento → seek al frame (ring buffer 30s).
- **Fase 3 — "La manada"**: multi-agente vía Nervio — grid de FPVs del swarm, orquestador ve todo. Casos: cámaras del hogar (familia), flota logística, fiscalización agro con drones.
- **Fase 4 — Twin 3D**: escena Godot/Unity (game-dev-sidecar ya tiene plugins) para establecimientos; gemelo "fotográfico" queda fuera de scope (costo/beneficio malo).

## 6. Privacidad — el diferenciador vs. China

El video muestra el modelo opuesto: cámaras que alimentan un centro de control centralizado. ByeBut invierte eso:

1. **On-device first**: detección corre en el dispositivo (YOLO-nano/MediaPipe). Solo suben *descriptores* (label, conf, bbox, track_id) — ~200 bytes por frame vs ~50KB de imagen.
2. **Frame bajo demanda**: el video crudo solo se transmite cuando un humano autenticado lo pide explícitamente ("ver ahora"), con consentimiento registrado (evento `Override`/`Commit` en Nervio).
3. **Crypto Envelope**: todo payload con contexto sensible (quién está, dónde) cifrado E2E — el server actúa de relay, no de lector.
4. **Ring buffer efímero**: frames en RAM 30s, nunca disco por defecto.
5. **Audit trail**: cada acceso a FPV queda en Nervio (`robot:fpv_access`) — vendible como claim "visión soberana y auditable".

Esto además resuelve el problema legal: en UY la captación de imagen de menores tiene restricciones (Agesic / ley de protección de datos) — procesar on-device y no persistir video minimiza exposición.

## 7. Casos de uso por vertical (MVP → expansión)

| Vertical | MVP | Expansión |
|---|---|---|
| Familias | "Ojo del device-agent": padre ve escena con detecciones (no video crudo) del dispositivo del menor | Alertas contextuales (VQA: "está viendo video de YouTube de animales") |
| Seguridad/Sentry | Cámaras hogareñas → detecciones → `robot:alert` → SecurityAgent | Modo "ausente": grid FPV bajo demanda |
| Agro | Dron/cámara fija en campo → detecciones de plagas/animales | Fiscalización territorial B2G |
| Empresas/Logística | Robot de depósito con FPV para supervisión | Manada: N robots + orquestador |
| Gobierno | Sensores/cámaras públicos → capa de eventos | Gemelo digital municipal (fase 4+) |

## 8. Verificación (definition of done por fase)

- Fase 0: script standalone corre, latencia medida y documentada en este doc.
- Fase 1: `npm run session:check` verde + test E2E: frame → detección → evento Nervio `robot:detection` visible en el bus.
- Fase 2: seek temporal funciona (click en thought → frame correcto ±1 seq).
- Todo: `npm run docs:verify` si se tocan docs generados; tests específicos del route/device-agent.

## 9. Riesgos y preguntas abiertas

- **Ancho de banda**: frames JPEG 640×480@2fps ≈ 100-200 KB/s por agente — aceptable en LAN, revisar para WAN (bajar fps/resolución on-device antes de subir).
- **CPU edge**: YOLO-nano en laptop vieja puede consumir 30-50% un core — mitigar con inferencia cada N frames + tracking entre frames.
- **¿WS nativo en Express?** `ws` package o Socket.IO — revisar qué usa ya el server (hay proxies a sidecars; verificar convención).
- **¿Dónde vive el ring buffer?** express en RAM vs sidecar dedicado — decidir en fase 1 según carga.
- **Naming**: "Robot Twin" vs "Agent Eyes" vs "FPV" — definir antes de crear rutas/endpoints.

## 10. Qué NO es este spec

- No es reconocimiento facial (prohibido por diseño en fase MVP — solo detección de objetos/personas genéricas).
- No es streaming público — viewer siempre interno/autenticado.
- No reemplaza Security Sentry: lo alimenta con "ojos".
- No es el gemelo digital municipal completo (eso sería spec aparte, más grande).
