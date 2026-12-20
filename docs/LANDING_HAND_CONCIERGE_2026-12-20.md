# La Mano — Concierge gestual de ByeBut + telemetría de interacción

> Fecha: 2026-12-20. Estado: visión aprobada por el usuario + Fase 0 (data layer) implementada.
> Doc rector de la idea "La Mano": la mano del logo cobra vida en la landing/onboarding,
> guía al visitante con gestos de mago y monetiza el tiempo de scrolleo evitado.

## 1. La idea (visión del usuario)

La mano del logo ByeBut se despierta en la landing con movimiento "mágico":
 sutileza de mago, muñeca que gira, reloj propio. No espera input: observa el
 scrolleo y el tiempo, y cuando detecta que el visitante está perdido o tardaría
 demasiado, interviene:

> "Pará, ¿querés que te muestre? ¿Te la hago corta? ¿Te lo explico?"

Al resolverle la duda, gira la muñeca (palma arriba → reloj) y muestra **cuánto
tiempo de scrolleo le ahorró**. Ese número es medido por nuestra propia
telemetría — claim con datos, no marketing.

### Reglas de comportamiento (pedido explícito)

- La mano se puede **cerrar/despedir**: click, click derecho, doble click en el
  dedo gordo, o cualquier gesto de rechazo del usuario.
- Cuando está quieta no molesta: vive en un rincón, entra en "sueño" (idle
  animation mínima) y solo despierta ante señales reales.
- Nunca bloquea scroll ni interacciones; `prefers-reduced-motion` la apaga.

## 2. Por qué es extraordinaria (tesis)

1. **Delegación como claim**: "la landing que responde en vez de leerse" —
   elimina ~140 min/mes de explicaciones 1:1 del fundador (10 personas/semana
   × 5 min). La landing se vende sola.
2. **La landing nunca es la misma**: cada visita muestra estado real del
   sistema (agentes, verticales, assets generados hoy) — prueba viva del producto.
3. **La mano es la marca hecha carne**: el activo `quantum-hand-atom` ya es el
   fondo de la landing; cobrar vida es coherencia total de identidad.
4. **Moat de datos (ver §5)**: la telemetría de interacción es un dataset
   propietario que nadie más tiene.

## 3. Arquitectura propuesta

### Fase 0 — Data layer (✅ implementada 2026-12-20)

`landing-next/src/hooks/usePointerTelemetry.ts` + wiring en
`LandingPageClient.tsx`. Mide SOLO agregados (nunca coordenadas crudas):

- Puntero: distancia total, velocidad media/máx, inversión de dirección,
  tiempo idle, clicks por botón, doble click.
- Scroll: distancia, velocidad media/máx, profundidad máxima, reversas,
  dwell por sección.
- Contexto: visible/hidden ms, viewport, coarse pointer, reduced-motion.
- Flush cada 15s + `pagehide` → `POST /api/v1/landing/intelligence/track`
  con `section='telemetry:pointer'`, `action='scroll'`,
  `metadata.kind='pointer_session'`.
- Opt-out: `localStorage 'byebut_telemetry_optout'='1'` o `navigator.doNotTrack`.

### Fase 1 — El activo (la fase que define todo)

La mano necesita articulaciones reales (falanges, muñeca). Opciones:

- **SVG articulado** (recomendada): paths por joint + transforms CSS/GSAP.
  Soberana, liviana, coherente con estética procedural. Requiere diseño fino —
  MISMA REGLA QUE EL AVATAR: si no es hermoso, no sale.
- Rig 3D tipo `avatarRig.ts`: overkill para gesto 2D; reservar para avatar
  completo.
- Referencia visual: `public/images/brand/quantum-hand-atom.jpg` y
  `public/byebut-logo.svg` (logo = PNG embebido).

### Fase 2 — Motor de comportamiento

Extender `usePointerTelemetry` con un `useHandConcierge` que detecta señales:

- >Xs en hero sin click | scroll rápido pasando secciones clave | idle largo |
  scroll reverso repetido ("me perdí") | dwell anómalo en pricing/faq.
- Cada señal → gesto + micro-copy contextual (rioplatense, ≤3 líneas).
- Frecuencia: máx 1 intervención cada N segundos; dismiss permanente tras
  rechazo explícito; nunca en `prefers-reduced-motion`.

### Fase 3 — Vocabulario de gestos

Biblioteca de animaciones (GSAP o CSS keyframes parametrizables, easing
"de mago": anticipación + overshoot suave + settle):

- `sleep`/`idle` (respira), `peek` (asoma), `beckon` (llamado), `point`
  (señala sección), `present` (palma arriba), `watch-flip` (gira muñeca →
  muestra tiempo ahorrado), `dismiss`/`close` (se cierra en puño).

### Fase 4 — El payoff del reloj

`tiempo_ahorrado = scroll_distance_que_no_hizo + preguntas_resueltas_por_chat`.
La mano lo calcula con sus propias métricas y lo muestra en `watch-flip`.
Es el claim estrella: *"ByeBut te ahorró X minutos de scrolleo"* — verificable.

### Fase 5 — Cerebro

El gesto abre el chat concierge (texto primero, voz opcional). Reusa
`/api/llm/chat` o endpoint de producto con RAG de la knowledge base.
Pipeline existente: `avatarChat.ts` (sendAvatarChat, synthesizeAvatarSpeech,
streaming NDJSON, memoria `avatar_memories`).

### Fase 6 — Eye tracking (opt-in, fase tardía)

Cámaras web + face mesh (MediaPipe/TF.js lazy-loaded) → métricas de atención
agregadas: gaze dwell por sección, attención en CTA,Patterns de lectura.
**Reglas duras**: opt-in explícito, NUNCA se sube video/frames, solo
agregados de gaze normalizados, indicador visible de cámara activa, revoke
instantáneo. Es la fase que convierte a ByeBut en "la data más verificable
de atención digital" — pero es la más riesgosa en privacidad y la última.

### Fase 7 — Rollout

`/` → medir (scroll depth, time-to-CTA, bounce vs baseline) → 8 onboarding
(`family, enterprise, school, retail, office, healthcare, government,
eco-timing`) → landings públicas (carbon, energy, roi, factcheck).

## 4. Dataset propietario (el foso)

La combinación puntero+scroll+secciones+conversión, correlacionada con
recomendaciones servidas (`rec_top_section` ya viaja en metadata), produce el
loop: medimos → predecimos siguiente acción (`/next-action` ya existe en
`landingIntelligence.ts`) → verificamos conversión → reentrenamos.

Endpoint existente: `GET /api/v1/landing/intelligence/next-action?sessionId=`
y `POST .../intervention` (outcome: shown/dismissed/clicked/converted) —
**La Mano ya tiene su contrato de medición de intervenciones**.

## 5. Privacidad (no negociable)

- Solo agregados; coordenadas jamás salen del navegador.
- Opt-out de 1 flag + DNT respetado.
- Nada de inferencia de rasgos sensibles (sueño, salud, ánimo, datos
  biométricos crudos) — regla ya vigente en PENDIENTES (feedback loop).
- Eye tracking = opt-in separado y revocable.

## 6. Estado de implementación

| Pieza | Estado |
|---|---|
| Telemetría puntero+scroll agregada | ✅ `usePointerTelemetry` + wiring en `LandingPageClient` (2026-12-20) |
| Endpoint track/intervention | ✅ ya existía (`landingIntelligence.ts`) |
| Activo SVG de la mano | ⬜ pendiente — bloquea Fases 1-5 |
| Motor de comportamiento | ⬜ pendiente |
| Gestos | ⬜ pendiente |
| Reloj/payoff | ⬜ pendiente |
| Chat concierge | ⬜ pendiente (reusa pipeline avatar) |
| Eye tracking opt-in | ⬜ fase tardía |
