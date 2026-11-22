# Benchmark interno — ByeBut Games vs. plataformas grandes

> Documento vivo. Se actualiza en cada iteración del vertical `/ide/casino`.
> Escala 0–10 por criterio. El objetivo: igualar o superar al competidor de
> referencia en TODOS los criterios antes de considerar cerrada una capa.

## Referencias comparadas

- **Stake Originals** (Crash, Mines, Plinko, Dice) — el estándar en
  "juegos de matemática simple + provably-fair".
- **Pragmatic Play / PG Soft** (slots) — el estándar en producción de slots
  con bonus rounds, cascadas y presentación cinematográfica.
- **Evolution** (ruleta/baccarat en vivo) — el estándar en presentación de
  mesa, HUD de apuestas y ritmo de dealer.

## Matriz de evaluación (2026-11-22, post-pasada visual+funcional)

| #   | Criterio                                                | Peso      | Stake | Pragmatic | Evolution | **ByeBut** | Brecha |
| --- | ------------------------------------------------------- | --------- | ----- | --------- | --------- | ---------- | ------ |
| 1   | Lobby: catálogo, filtros, búsqueda, favoritos           | UX        | 9     | 9         | 7         | **8**      | −1     |
| 2   | Identidad visual por juego (emblema/contexto)           | UI        | 8     | 9         | 9         | **8**      | −1     |
| 3   | Profundidad visual: luz, sombra, bisel, vidrio, viñeta  | UI        | 8     | 9         | 8         | **9**      | +1     |
| 4   | Microinteracciones (hover, press, pop, shake)           | UX        | 8     | 8         | 7         | **9**      | +1     |
| 5   | Transiciones entre estados/pantallas                    | UX        | 8     | 8         | 7         | **8**      | 0      |
| 6   | Audio: diseño por evento, tiers, ducking                | UX        | 8     | 9         | 8         | **8**      | 0      |
| 7   | Celebración de premios (tiers, banners, partículas)     | UX        | 8     | 9         | 7         | **8**      | −1     |
| 8   | Animación de rodillos/símbolos (slots)                  | UI/UX     | 9     | 10        | —         | **8**      | −1     |
| 9   | Ruleta: rueda real, mesa, chips, coreografía            | UI/UX     | 7     | —         | 10        | **8**      | −1     |
| 10  | Mines: multi-paso, multiplicador vivo, cashout          | UX        | 10    | —         | —         | **9**      | −1     |
| 11  | Plinko: path real, física visual, slots                 | UI/UX     | 9     | —         | —         | **9**      | 0      |
| 12  | Crash: curva, cashout timing, tensión                   | UX        | 10    | —         | —         | **8**      | −2     |
| 13  | Dice: display, probabilidades claras                    | UX        | 9     | —         | —         | **8**      | −1     |
| 14  | Baccarat: mesa, cartas, ritmo                           | UX        | 8     | —         | 10        | **7**      | −1     |
| 15  | Provably-fair: commit-reveal, verify usable             | Confianza | 9     | 7         | 6         | **10**     | +1     |
| 16  | HUD: balance, apuesta, historial, stats sesión          | UX        | 8     | 9         | 9         | **8**      | 0      |
| 17  | Controles de apuesta: steppers, MAX/½, presets          | UX        | 9     | 9         | 8         | **8**      | −1     |
| 18  | Responsabilidad: reality check, timer sesión            | Ética     | 6     | 5         | 7         | **7**      | 0      |
| 19  | Bonus/retención: daily, misiones, progresión            | Retención | 4     | 10        | 9         | **2**      | −7     |
| 20  | Social: chat, amigos, torneos, espectadores             | Social    | 6     | 5         | 10        | **2**      | −7     |
| 21  | Host/entertainment: presentador reactivo                | UI/UX     | 0     | 0         | 10        | **9**      | +1     |
| 22  | Performance: assets livianos, 60fps, mobile             | Perf      | 9     | 9         | 9         | **8**      | −1     |
| 23  | Accesibilidad: teclado, reduced-motion, contraste       | A11y      | 6     | 7         | 6         | **7**      | 0      |
| 24  | Estabilidad: estados de error, busy-locks, recuperación | Eng       | 9     | 9         | 9         | **8**      | −1     |

**Promedio ponderado** (pesos iguales para lectura rápida):
ByeBut ≈ **7.4** · Stake ≈ 8.0 · Pragmatic ≈ 8.2 · Evolution ≈ 8.1

## Brechas priorizadas (próximas iteraciones)

1. **#19 Retención (−7)**: no hay daily rewards, misiones ni progresión.
   MVP viable: daily wheel play-money + streak de login (localStorage +
   stats del motor ya existen).
2. **#20 Social (−7)**: sin chat ni espectadores. MVP viable: "big win
   ticker" compartible + modo Broadcast 9:16 para streamers.
3. **#12 Crash (−2)**: falta la sensación de timing — anticipación
   pre-bust, sonido de tensión creciente, historial de busts visible.
4. **#8 Slots (−1)**: cascadas y bonus rounds existen pero la coreografía
   de "casi premio" (near-miss) es tímida comparada con Pragmatic.
5. **#17 Controles (−1)**: presets de apuesta por chip rápido y "repetir
   última apuesta".
6. **#15 ya somos #1** — el Fairness Theater (verify animado como
   espectáculo) convertiría nuestra única ventaja real en marketing.

## Reglas del benchmark

- Cada criterio se re-puntúa tras cada pasada visible en `/ide/casino`.
- Un criterio solo sube de puntaje si está **verificado en vivo**, no por
  compilación.
- Registrar brechas concretas (qué falta exactamente), no quejas vagas.
- El puntaje es interno: comparar contra nosotros mismos entre iteraciones
  es la métrica de progreso real.
