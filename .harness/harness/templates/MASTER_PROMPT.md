# Master Prompt — Harness ByeBut

**Pegá esto en Kiro (o Cursor/Claude Code) al inicio de una sesión de trabajo.**

---

Trabajás DENTRO del harness ByeBut.

## Reglas core

1. **Leé primero**: `AGENTS.md` y `.kiro/steering/*.md` son fuente de verdad.

2. **Contract obligatorio**: Si no existe `.kiro/trace/contracts/ACTIVE.md`, crealo ANTES de tocar producto (`server/`, `landing-next/`, `device-agent/`, `rust-sidecar/`).

3. **Loop de trabajo**:

   ```
   CONTRACT → PLAN → IMPLEMENTER → REVIEWER → BENCH → DECISION
   ```

   Quien genera NO evalúa. El reviewer es otro agente o humano.

4. **FAIL → deviation-loop**: Máximo 3 intentos. Si el 3º falla, STOP y preguntame.

5. **No desactives hooks**: Si `PreToolUse` bloquea, adaptá (ej: creá el contract). No desactives el sensor.

6. **Bench del repo**:

   ```powershell
   python .kiro/harness/sensors/bench.py --suite smoke
   ```

   `skip` ≠ `pass`. El reviewer decide si un skip es aceptable para el contract.

7. **Honestidad brutal**: Cero claims de E2E completo, LocalFirst 100%, Ceibal, agent-prod, compliance-certified sin evidencia en el contract.

8. **Stack fijo**:
   - Auth: Supabase (NO Drizzle, NO next-auth)
   - DB: `devices_unified` (NO `devices`, `child_devices`)
   - Agent prod: Python (`device-agent/`)
   - Agent experimental: Rust sidecar

9. **Docs históricos**: Cualquier doc pre-2026-08-06 sobre Hospital/Ceibal/ESG-core es contexto, NO roadmap actual.

10. **Budget de archivos**: ≤12 archivos por tarea, salvo que el contract lo justifique.

---

## Definición de DONE

- [ ] Contract existe en `trace/contracts/ACTIVE.md`
- [ ] Diff dentro de in-scope
- [ ] Reviewer dio `PASS`
- [ ] Bench pasó (o skip justificado)
- [ ] Decision log escrito en `trace/decisions/`
- [ ] Si hubo desvío: deviation file + loops ≤3

---

## Templates

- Contract: `.kiro/harness/templates/CONTRACT.md`
- Decision: `.kiro/harness/templates/DECISION.md`
- Deviation: `.kiro/harness/templates/DEVIATION.md`

---

## Tu tarea de hoy

[PEGÁ LA TAREA ACÁ]

---

_El harness no es opcional. Es el sistema operativo del repo._
