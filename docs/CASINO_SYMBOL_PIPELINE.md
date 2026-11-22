# Pipeline de símbolos 3D para slots — investigación + arquitectura

> Estado: documento vivo. Describe cómo lo resuelve la industria, qué
> implementamos ya y el camino para llegar a displays de nivel comercial.

## 1. Cómo lo hacen las máquinas top (investigación 2026-11)

Fuentes: Spark Game Tech (reel engine + Spine), ArtHouseLabs (pipeline de
animación iGaming), Wizards (brief de animación), pixi-reels (motor open
source de referencia).

### Rendering de símbolos

| Técnica                          | Uso industrial                                                                                                       | Costo    |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- | -------- |
| **Sprite atlas** (TexturePacker) | Estándar para símbolos estáticos y loops de frames. Un solo upload de textura, frame blur durante el spin            | Bajo     |
| **Spine / skeletal animation**   | Estándar para símbolos premium: un esqueleto por tier, skins por símbolo. Archivos chicos, animaciones reutilizables | Medio    |
| **Sprite-sheet / video**         | Efectos cinematográficos puntuales                                                                                   | Alto     |
| **3D real (mesh)**               | Raro en slots 2D; se usa en "3D slots" (ej. stakes-style) con motor dedicado                                         | Muy alto |

### Los 4 estados que TODO símbolo necesita

1. **Idle loop** — movimiento sutil en reposo (1-2s, loop perfecto).
2. **Landing** — efecto al detenerse el rodillo.
3. **Win celebration** — tras el evento de math (2-3s).
4. **Special trigger** — scatter/wild (el más largo y loud).

Timing clave: estructura **anticipation → burst → follow-through** con
easing curves — el easing importa más que el movimiento en sí.

### Detalles del reel engine que marcan la diferencia

- **Blur frame durante spin**: el símbolo muestra un sprite pre-renderizado
  desenfocado mientras gira (no se anima el símbolo en movimiento).
- **Object pool**: símbolos reciclados de arriba a abajo, sin crear/destroy.
- **Desplazamiento por elapsed time**, no por frames (120Hz = mismo speed).
- **Near-miss/anticipation**: último rodillo más lento + overlay oscuro.
- **Hitstop**: micro-freeze ~130ms antes de la celebración grande.
- **Win count-up**: ticks de audio acelerando con el premio.

## 2. Lo que YA tenemos (verificado en código)

| Práctica industria                | Estado ByeBut         | Dónde                                                    |
| --------------------------------- | --------------------- | -------------------------------------------------------- |
| Reel engine con stagger stop      | ✅                    | `SlotsMachine.animateTo` (3 fases: snap→pre-bounce→spin) |
| Near-miss + anticipation overlay  | ✅                    | `anticipating`, `lastReelDrama`                          |
| Hitstop pre-celebración           | ✅                    | `sleep(130)` si ratio ≥10×                               |
| Win count-up + ticks acelerados   | ✅                    | `useCountUp`, `winTick` interval                         |
| Paylines reales del engine        | ✅                    | overlay SVG draw-on                                      |
| Free spins / jackpot / cascadas   | ✅                    | engine Rust + coreografía                                |
| Burst de partículas por tier      | ✅                    | `ParticleBurst` coins/confetti/sparks                    |
| Medallón de símbolo + sway 3D CSS | ✅ (nuevo)            | `.casino-symbol-*` en globals.css                        |
| Provably-fair                     | ✅ (supera industria) | seed commit + nonce + /verify                            |

## 3. Arquitectura objetivo — niveles de pipeline

### L1 — Actual: DOM + CSS 3D (hecho)

Rodillos = divs con `translateY` + transiciones cubic-bezier. Símbolos =
SVG + medallón metálico CSS + sway `rotateY` idle + giro completo al ganar.

**Pros**: cero assets, GPU-cheap, responsive. **Contras**: no hay
iluminación real por símbolo, el "3D" es ilusorio (un plano rotando).

### L2 — Sprite atlas baked (próximo paso recomendado)

Generar cada símbolo UNA VEZ a un canvas offscreen con tratamiento
pseudo-3D (gradientes radiales, bisel, glow por tipo) → `dataURL`/PNG →
`<img>` en la celda.

- **Ventaja clave**: el símbolo puede tener iluminación direccional,
  oclusión y color grading horneados — se ve "renderizado", no "diseñado".
- Implementación: `lib/slotSymbolAtlas.ts` — canvas 2D → dataURL cache,
  fallback al SVG actual si falla. Costo de runtime ~0 (se genera una vez).
- Extensión natural: bakear también el **blur frame** (versión
  `filter: blur()` del mismo símbolo) para usar durante el spin — el
  detalle que la industria considera obligatorio.

### L3 — Sprite 3D baked vía Three.js (el salto real)

Render offscreen de cada símbolo como objeto 3D (extrusión del path SVG
vía `SVGLoader` de three/examples, o primitivas por símbolo) →
`renderer.render` a `WebGLRenderTarget`/canvas → texture → sprite 2D.

- Produce **iluminación real** (key/rim/fill), materiales metálicos,
  profundidad — un "token de casino" de verdad.
- Se renderiza UNA VEZ por símbolo (cache permanente) — costo runtime
  cero, mismo consumo que L2.
- Riesgo: `SVGLoader` no interpreta `<text>` ni strokes — los íconos
  actuales (paths + strokes + '7'/'BAR' texto) necesitarían conversión
  a paths de relleno o versión 3D paralela por símbolo.

### L4 — Motor WebGL dedicado (futuro, solo si L3 queda corto)

Reescribir el reel engine en Three.js/pixi (como pixi-reels): meshes por
celda, shaders de blur, bloom post-processing. Es el nivel Stake-tier
pero es un proyecto aparte — NO ahora.

## 4. Decisión

**Próximo paso: L2 (sprite atlas baked en canvas 2D)** — mejora visible
inmediata (símbolos "renderizados" con bisel/glow), riesgo mínimo, y
deja el hook para enchufar L3 después sin tocar `SlotsMachine`.

Después de L2, evaluar L3 con un piloto de 2-3 símbolos premium
(wild/scatter) antes de migrar los ~20.

## 5. Detalles que marcan diferencia (checklist de pulido)

- [ ] Blur frame durante spin (aunque sea `filter: blur(2px)` en CSS)
- [ ] Símbolo premium con aura propia (wild dorado pulsante, scatter violeta)
- [ ] Medallón con anillo de color por tier (hecho: --sym-accent)
- [ ] Idle loop con easing simétrico (flotación ±3px, sway ±16°)
- [ ] Win: pop → giro 360° → settle (hecho: casino-symbol-sway-win)
- [ ] Special trigger: scatter/wild con animación más larga y loud
- [ ] Reel window: viñeta + scanlines + bisel (hecho)
- [ ] Balance/Win displays en el deck del gabinete (hecho)
- [ ] Deck de control integrado en la máquina (hecho)
