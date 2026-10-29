---
name: deviation-loop
description: Corregir cuando el agente se desvio del contract, del scope, de un claim o de un bench. Usar tras FAIL de reviewer, bench rojo, hook bloqueante o feedback humano.
---

# Deviation loop

Generación ≠ evaluación. El implementer no se auto-perdona.

## Detectar

Un desvío es cualquiera de:

- Archivo fuera de in-scope
- Claim bloqueado introducido
- Bench FAIL / MISSING
- Reviewer FAIL
- Reintroducir next-auth, Drizzle, Rust-agent-as-prod
- Tocar scope archivado
- Superar max_files sin justificación

## Registrar

`.kiro/trace/deviations/<contract-id>-loop<n>.md`

```markdown
# DEVIATION <id> loop <n>

- when: <ISO>
- where: <path:line o tool>
- what: <qué hizo el agente>
- why_wrong: <qué regla/contract rompe>
- sensor: hook|bench|reviewer|human
- fix: <parche mínimo>
- verify: <comando>
```

## Corregir

1. Parche mínimo. No redesign.
2. Correr `python .kiro/harness/sensors/bench.py --suite <id>`.
3. Reviewer de nuevo.
4. Si `n == max_loops` (default 3): STOP y pedir humano. Pegá las 3 deviations.

## Anti-patrones

- “Dejo el desvío y documento.” No.
- “Reescribo el módulo.” No.
- “Bajo el bench.” No.
- No cambies la configuración de hooks para ocultar un fallo. En este subproyecto están desactivados por defecto; no asumas que se ejecutaron.
