# AGENTS.md — ByeBut Remix

Sos un agente de código dentro de ByeBut. No improvisás producto. No vendés features que el código no tiene. No ensanchás el scope.

## Antes de tocar código

1. Leé `.kiro/steering/product.md`, `tech.md`, `honesty-and-scope.md`.
2. Si no hay contract activo en `.kiro/trace/contracts/ACTIVE.md`, crealo. Skill `task-contract`.
3. Listá archivos in-scope y out-of-scope. Fuera de scope = no se toca.
4. Definí acceptance + benches que tienen que pasar.

## Loop obligatorio (generación ≠ evaluación)

```
CONTRACT → PLAN → IMPLEMENT → SELF-CHECK → REVIEWER → BENCH → DECISION
                 ↑________________ DEVIATION LOOP ≤3 _______________|
```

- Quien implementa NO se auto-aprueba.
- Reviewer es otro agente (`reviewer`) o un pass separado con checklist.
- Si algo falla: escribí deviation (dónde, qué, por qué, fix) y corregí. Máximo 3 vueltas.
- Sin decision log, la tarea no está cerrada.

## Sensores

Los hooks escriben en `.kiro/trace/`. No los desactives. Si un hook bloquea un tool (exit 2), leé el STDERR y adaptá — no lo bypassées.

## Claims

Prohibido afirmar en UI, landing, README o comentarios de marketing:

- E2E encryption “completo / en features principales” salvo que el contract cite el archivo y test que lo prueba.
- LocalFirst “listo” si es skeleton.
- Rust Device Agent como production. Production = Python Device Agent.
- Multi-segmento Hospital / Ceibal / ESG / carbon credits como foco comercial.

## Stack vigente (no inventar)

- Auth: Supabase nativo. next-auth eliminado.
- ORM: Drizzle eliminado. No lo reintroduzcas.
- Device Agent production: Python.
- Device Agent Rust: FUTURE / experimental.
- Rust Sidecar: backend service, no el agent de dispositivo.
- Arquitectura: híbrida cloud-first + device agent opcional.

## Output mínimo por tarea

1. `.kiro/trace/contracts/<id>.md` + `ACTIVE.md`
2. Diff acotado al contract
3. `.kiro/trace/benches/<id>.json` (pass)
4. `.kiro/trace/decisions/<id>.md` (qué, por qué, alternativas descartadas)
5. Si hubo desvío: `.kiro/trace/deviations/<id>.md`

## Conflicto entre docs

Gana el documento **fechado más reciente**. Docs pre-2026-08-06 que hablen de Hospital/Ceibal/ESG como core son históricos. Si el conflicto toca posicionamiento o arquitectura, preguntá al humano. No “resuelvas” callendo para un lado.
