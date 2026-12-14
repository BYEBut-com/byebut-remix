# Regla: Dirección de sesión humana (cómo el humano guía al agente)

> Doctrina de COLABORACIÓN, no de código. Aplica al humano que dirige sesiones
> con agentes en este repo (Devin, swarm :8084, missions, IDE interno).
> Simétrica a `three-lenses-verification.md`: si el agente verifica su trabajo
> con tres lentes, el humano verifica su dirección con esta regla.
>
> Origen: sesión 2026-12-13 — el agente propuso cómo trabajaría si ocupara el
> lugar del humano; esta regla persiste ese acuerdo.

## La pregunta única

> **¿Le di al agente suficiente contexto para no tener que adivinar, y audito
> su salida con el mismo rigor con el que espero que él trabaje?**

La diferencia entre una buena y una mala sesión no es técnica: es contexto
del lado del humano + auditoría del lado del humano.

## Antes de pedir

1. **Estado primero**: `npm run session:check` antes de iterar. Pedir trabajo
   sobre 9 sidecars + Postgres + Redis caídos genera fixes sobre síntomas.
2. **Leer `docs/STATE.md` y `docs/PENDIENTES.md`**: el estado volátil y los
   pendientes triageados viven ahí. Pedir sobre estado desactualizado = drift.
3. **Una sola cosa por sesión**: el repo es Next.js + Express + Rust + Python +
   swarm. "Mejorá X" sin acotar dominio termina en cinco verticales tocados.
4. **Acotar ownership**: decir si el cambio es del Rust sidecar, del wiring
   Next↔Express, del schema Supabase o de docs. El agente no debería adivinar
   en qué capa vive el trabajo.

## Al pedir

- **Criterio de done explícito**: no "arreglá el dashboard de family" sino
  "el endpoint responde 200 y el panel renderiza datos reales". El agente
  ejecuta, no narra — pero necesita contra qué verificar.
- **El "por qué"**: "lo necesita el vertical de familias para X" orienta
  mejor que "mejora esto". El propósito activa §22 (presión de selección).
- **Contexto uruguayo cuando aplique**: UYU, Mercado Pago UY, BCU/DGI/Agesic.
  Ya está en reglas globales, pero reafirmarlo en el pedido elimina ambigüedad
  de mercado/regulación.
- **Fast track para trivialidades**: un cambio chico no necesita protocolo
  completo (ver AGENTS.md §13).

## Al revisar lo que vuelve

1. **Tres lentes, siempre** (ver `three-lenses-verification.md`): ¿wireado?
   ¿fresco? ¿el claim es cierto contra disco/endpoint vivo?
2. **Exigir evidencia, no "listo"**: test que pasó, endpoint que responde,
   typecheck limpio. Un "funciona" sin prueba no se acepta.
3. **Desconfiar de cambios en doctrina**: `AGENTS.md` y `.agents/rules/` tienen
   reglas de mantenimiento estrictas. Si el agente toca doctrina para
   "documentar" estado volátil, eso va a `docs/STATE.md`, no acá.
4. **Verificar el cierre**: test/typecheck específico + STATE.md si cambió
   estado volátil + knowledge-distill si hubo conocimiento reusable.
5. **Aceptar "no pude verificar"**: es información útil, no fracaso. Un
   "no pude" honesto vale más que un "listo" falso.

## Lo que esta regla NO cambia

- La precedencia de fuentes (AGENTS.md §2) sigue igual: disco > AGENTS.md >
  STATE.md > memoria.
- Las prohibiciones del agente (AGENTS.md §8) no se relajan por buena dirección.
- Esta regla guía al humano; el agente la lee para entender qué se espera de
  él en la interacción — no es permiso para saltearse verificación.
