---
inclusion: auto
name: decision-log
description: Cómo escribir decision logs al cerrar tareas. Qué incluir, qué omitir, y por qué es el ledger del proyecto.
---

# Decision Log — Ledger del proyecto

**Cuándo leer esto**: Al cerrar un contract (reviewer PASS + bench ok) o al parkear una tarea.

---

## Por qué importa

El decision log es el **ledger** del proyecto. No es documentación técnica. Es memoria de:

- **Qué** se hizo (commits + files)
- **Por qué** se hizo así (decisiones clave, no obviedades)
- **Qué NO** se hizo (out-of-scope respetado)
- **Qué quedó pendiente** (para el siguiente contract)

Sin decision log, el proyecto tiene amnesia. El siguiente agente (o humano en 3 meses) no sabe por qué existe el código.

---

## 1. CREAR decision log

### Trigger

- Reviewer dio PASS
- Bench cumple (pass o skip justificado)
- Success criteria del contract chequeados

### Comando

```powershell
copy .kiro\harness\templates\DECISION.md .kiro\trace\decisions\YYYY-MM-DD-titulo-corto.md
```

**Naming**:

- `2026-08-27-registro-device.md` ✅
- `decision-1.md` ❌ (no dice qué)
- `fix-bug.md` ❌ (no tiene fecha)

---

## 2. COMPLETAR campos

### Header

```markdown
# Decision — Registro de dispositivo en devices_unified

**Fecha cierre**: 2026-08-27 14:30
**Contract**: `trace/contracts/archive/2026-08-27-registro-device.md`
**Reviewer**: reviewer agent
**Resultado**: ✅ PASS
```

### Qué se hizo (facts, no narrativa)

```markdown
## Qué se hizo

Implementé endpoint `/devices/register` con JWT device y RLS.

**Commits**:

- `abc1234` — feat: endpoint /devices/register con validación Zod
- `def5678` — feat: migration devices_unified con RLS policy
- `ghi9012` — fix: validación device_id opcional en registro

**Archivos modificados**:

- `server/routes/devices.ts` — endpoint POST /register, genera JWT
- `supabase/migrations/20260827_devices_unified.sql` — tabla + RLS
- `server/middleware/auth.ts` — verificación JWT device
```

**NO escribas**:

- "Primero intenté X pero no funcionó" (eso va en deviation)
- "El código anterior estaba mal" (innecesario)
- "Fue difícil" (nadie lo va a leer)

### Por qué se hizo así (decisiones, no código)

```markdown
## Por qué se hizo así

1. **JWT device en vez de session cookie**: El device agent no maneja cookies. JWT es stateless y funciona en Python/Rust.

2. **RLS policy por user_id**: Un padre no debe ver devices de otro. Policy en DB > check en aplicación (menos bugs).

3. **device_id opcional en /register**: En el 1er registro el device no tiene ID. Se genera server-side y se retorna en el JWT.
```

**Decisiones > implementación**. No expliques cómo funciona Zod. Explica por qué elegiste Zod sobre Joi.

### Success criteria — Check

```markdown
## Success criteria — Check

1. [✅] Endpoint `/devices/register` responde 200 con JWT válido
2. [✅] RLS policy bloquea devices de user_id ajeno (probado con SQL manual)
3. [✅] Bench smoke pasa (sensors, hooks, git, contract activo)

**Bench result**:
```

PASS: 5 FAIL: 0 SKIP: 2 (claims skip porque no toqué landing, schema skip porque no hay findstr en WSL)

```

```

### Out-of-scope respetado

```markdown
## Out-of-scope respetado

**Cosas que NO se tocaron** (como prometió el contract):

- ✅ Landing (no se tocó)
- ✅ Testing E2E (pendiente para otro contract)
- ✅ Deploy a Railway (manual, no automático)

**Cosas que se salieron de scope**:

- ⚠️ `server/middleware/auth.ts` — no estaba en in-scope original, pero fue necesario para verificar JWT. Justificación: sin middleware, cada route duplica la lógica.
```

Si te saliste de scope, **justificalo**. Si no había justificación, es deviation.

### Reviewer feedback

```markdown
## Reviewer feedback

**PASS reasons**:

- Success criteria cumplen
- Diff solo toca in-scope (+ middleware justificado)
- Bench smoke pasa
- No claims falsos detectados

**Warnings** (no bloqueantes):

- Falta test unitario de JWT (pero contract no lo pedía)
- Migration no tiene rollback (agregar en siguiente contract)
```

### Deviation loop (si hubo)

```markdown
## Deviation loop

| Intento | Qué falló                                        | Fix aplicado                          | Resultado                                     |
| ------- | ------------------------------------------------ | ------------------------------------- | --------------------------------------------- |
| 1       | Bench FAIL: devices_unified no existe en server/ | Agregué import en routes/devices.ts   | FAIL (import correcto pero faltaba migration) |
| 2       | Migration sin ejecutar                           | Corrí migration en Supabase dashboard | PASS                                          |

**Lecciones**: Ejecutar migrations antes de tocar código. Bench schema debería detectar esto.
```

Si no hubo deviation, omitir sección.

### Qué queda pendiente

```markdown
## Qué queda pendiente

**Para el siguiente contract** (no bugs, features nuevas):

- [ ] Heartbeat endpoint `/devices/heartbeat`
- [ ] Migration rollback script
- [ ] Test unitario de JWT generation

**Bugs conocidos** (si encontraste algo roto que no era del scope):

- [ ] Endpoint `/auth/login` responde 500 si user no existe (severidad: low, no bloqueante para registro)
```

**Pendiente ≠ bug**. Pendiente es trabajo futuro. Bug es algo que debería funcionar y no funciona.

---

## 3. ARCHIVAR contract

```powershell
move .kiro\trace\contracts\ACTIVE.md .kiro\trace\contracts\archive\2026-08-27-registro-device.md
```

El nombre del archive debe matchear el decision log.

---

## 4. COMMITEAR

```powershell
git add .kiro/trace/decisions/2026-08-27-registro-device.md
git add .kiro/trace/contracts/archive/2026-08-27-registro-device.md
git commit -m "decision: registro de device cumple contract"
```

**NO commitees**:

- Session logs (`.kiro/trace/sessions/` está gitignored)
- Trace tmp (`.kiro/trace/tmp/` está gitignored)

**SÍ commitea**:

- Decisions (son ledger)
- Deviations (son aprendizajes)
- Contracts archivados (son historia)

---

## 5. PARK vs CLOSE

### CLOSE (normal)

```markdown
**Resultado**: ✅ PASS
```

Contract archivado, decision log completo, tarea cerrada.

### PARK (bloqueado)

```markdown
**Resultado**: ⏸️ PARKED

**Razón del PARK**: Loop 3 sin resolver / blocker externo / decisión de diseño

**Blocker**: [qué falta para continuar]

**Siguiente paso**: [acción humana necesaria]
```

**ACTIVE.md NO se archiva** (queda pausado). Decision log marca PARKED pero no cierra.

---

## Qué NO escribir

### ❌ Narrativa

```markdown
Primero pensé en usar cookies, pero después me di cuenta de que...
```

Nadie lee eso. Decisión directa: "JWT > cookies porque el device agent no maneja cookies."

### ❌ Código duplicado

````markdown
El código quedó así:

```js
function register() { ... }
```
````

````

El código está en git. No lo dupliques en el decision log.

### ❌ Proceso obvio
```markdown
Leí el archivo, después lo edité, después corrí el bench...
````

El proceso es siempre el mismo (contract → implementer → reviewer → bench). No lo narres.

### ❌ Emociones

```markdown
Fue difícil pero lo logramos!
```

Decision log es técnico, no motivacional.

---

## Checklist rápido

### Al CREAR:

- [ ] Copiar template
- [ ] Naming: `YYYY-MM-DD-titulo-corto.md`
- [ ] Fecha + contract + reviewer + resultado

### Al COMPLETAR:

- [ ] Qué se hizo (commits + files)
- [ ] Por qué se hizo así (decisiones clave)
- [ ] Success criteria check
- [ ] Bench result
- [ ] Out-of-scope respetado
- [ ] Reviewer feedback
- [ ] Deviation loop (si hubo)
- [ ] Qué queda pendiente

### Al CERRAR:

- [ ] Archivar ACTIVE.md → archive/
- [ ] Commitear decision + archive
- [ ] NO commitear sessions ni tmp

---

_El decision log es el único lugar donde queda por qué elegiste X sobre Y. Sin él, el proyecto tiene amnesia._
