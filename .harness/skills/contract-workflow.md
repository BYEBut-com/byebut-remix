---
inclusion: auto
name: contract-workflow
description: Cómo crear, activar, y cerrar contracts. Workflow completo del ciclo de vida de una tarea desde contract hasta decision log.
---

# Contract Workflow — Ciclo de vida completo

**Cuándo leer esto**: Al empezar una tarea nueva o al cerrar una tarea existente.

---

## 1. CREAR contract (inicio de tarea)

### Trigger

- El usuario pide una feature/fix/refactor que toca código de producto
- No existe `.kiro/trace/contracts/ACTIVE.md`
- El hook `prompt-submit` te lo recuerda

### Pasos

1. **Copiar template**:

   ```powershell
   copy .kiro\harness\templates\CONTRACT.md .kiro\trace\contracts\ACTIVE.md
   ```

2. **Completar campos**:
   - **Goal**: Una frase, qué se logra y por qué importa ahora
   - **In-scope**: ≤12 archivos, paths completos + razón de cada uno
   - **Out-of-scope**: Lo que NO se toca (evita scope creep)
   - **Success criteria**: 3-5 criterios medibles (no "funciona", sino "endpoint responde 200 con JWT válido")
   - **Reviewer**: Quién evalúa (puede ser "reviewer agent" o humano)

3. **Validar con el usuario** (si algo no es claro):

   ```
   Propongo este contract:
   - In-scope: server/routes/devices.ts, supabase/migrations/nueva.sql
   - Out-of-scope: landing, testing E2E, deploy
   - Success: endpoint /register responde 200, RLS bloquea user ajeno, bench smoke pasa

   ¿Confirmo o ajustás algo?
   ```

4. **Commitear** (opcional pero recomendado):
   ```powershell
   git add .kiro/trace/contracts/ACTIVE.md
   git commit -m "contract: [título corto]"
   ```

---

## 2. TRABAJAR dentro del contract (implementación)

### Reglas durante la tarea

- **Solo tocás archivos in-scope**. Si necesitás tocar otro, preguntá al usuario y actualizá el contract.
- **Bench periódico**:

  ```powershell
  python .kiro/harness/sensors/bench.py --suite smoke
  ```

  Si falla algo que antes pasaba, es un FAIL inmediato.

- **No auto-review**: Cuando termines, invocás al reviewer agent o pedís review humano.

### Lectura antes de editar

**SIEMPRE** leé el archivo completo antes de editarlo:

```
read_file(path="server/routes/devices.ts")
# Ahora sí: str_replace o lo que necesites
```

Si tocás >3 archivos sin leerlos, es deviation candidato.

---

## 3. REVIEW (quien genera no evalúa)

### Opción A: Reviewer agent

```
Invocá al agente reviewer:
/agent reviewer

Prompt:
"Revisá si la implementación cumple el contract .kiro/trace/contracts/ACTIVE.md.
Diff: [pegá git diff o resumí archivos tocados]
Bench result: [pegá output de bench.py]"
```

El reviewer retorna:

- ✅ **PASS**: seguís al paso 4
- ❌ **FAIL**: vas al deviation loop (ver skill `deviation-loop`)
- ⏸️ **PARKED**: humano decide

### Opción B: Humano

Preguntás:

```
Implementé según el contract. Files tocados:
- server/routes/devices.ts — [cambio]
- supabase/migrations/20260827_devices.sql — [cambio]

Bench smoke: PASS
Bench claims: SKIP (no toqué landing)

¿Revisás antes de cerrar?
```

---

## 4. CERRAR contract (decision log)

### Trigger

- Reviewer dio PASS
- Bench cumple (pass o skip justificado)
- Success criteria chequeados

### Pasos

1. **Crear decision log**:

   ```powershell
   copy .kiro\harness\templates\DECISION.md .kiro\trace\decisions\2026-08-27-registro-device.md
   ```

2. **Completar campos**:
   - Qué se hizo (resumen + commits)
   - Por qué se hizo así (decisiones clave)
   - Success criteria check (✅/❌)
   - Bench result
   - Out-of-scope respetado
   - Reviewer feedback
   - Deviation loop (si hubo)
   - Qué queda pendiente (para otro contract)

3. **Archivar contract**:

   ```powershell
   move .kiro\trace\contracts\ACTIVE.md .kiro\trace\contracts\archive\2026-08-27-registro-device.md
   ```

4. **Commitear**:
   ```powershell
   git add .kiro/trace/decisions/2026-08-27-registro-device.md
   git add .kiro/trace/contracts/archive/
   git commit -m "decision: registro de device cumple contract"
   ```

---

## 5. PARKED contract (no cerrado, en espera)

### Cuándo parkear

- Loop 3 sin resolver
- Blocker externo (falta env var, API externa caída)
- Decisión de diseño requiere humano

### Pasos

1. **Crear decision log incompleto**:

   ```markdown
   # Decision — [Título] (PARKED)

   **Razón del PARK**: [descripción]
   **Blocker**: [qué falta para continuar]
   **Siguiente paso**: [acción humana necesaria]
   ```

2. **NO archivar ACTIVE.md** (queda activo pero pausado)

3. **Avisar al usuario**:
   ```
   Esta tarea está PARKED por [razón].
   Para continuar, necesitamos [acción].
   Contract queda en ACTIVE.md hasta resolver.
   ```

---

## Checklist rápido

### Al CREAR contract:

- [ ] Copiar template a ACTIVE.md
- [ ] In-scope ≤12 archivos
- [ ] Success criteria medibles
- [ ] Out-of-scope explícito
- [ ] Validar con usuario si algo no es claro

### Durante IMPLEMENTACIÓN:

- [ ] Leer archivos antes de editar
- [ ] Solo tocar in-scope
- [ ] Bench periódico
- [ ] No auto-review

### Al CERRAR:

- [ ] Reviewer PASS
- [ ] Decision log completo
- [ ] ACTIVE.md → archive/
- [ ] Commitear decision + archive

---

_El contract es el documento más importante de la tarea. Sin contract = sin writes de producto._
