---
inclusion: auto
name: deviation-loop
description: Qué hacer cuando el reviewer da FAIL o el bench falla. Loop de corrección máximo 3 intentos, después STOP.
---

# Deviation Loop — Corrección estructurada

**Cuándo leer esto**: El reviewer dio FAIL, el bench falló, o detectaste que te saliste de scope.

---

## Regla de oro

**Max 3 loops. En el 3er FAIL → STOP y humano decide.**

No "seguir intentando". Si algo falló 3 veces con enfoques distintos, hay un problema de diseño o asunción incorrecta que requiere humano.

---

## 1. DETECTAR deviation

### Fuentes de FAIL

| Origen              | Ejemplo                                              |
| ------------------- | ---------------------------------------------------- |
| **Reviewer FAIL**   | "El endpoint no valida device_id"                    |
| **Bench FAIL**      | `bench.py --suite smoke` → sensors_exist FAIL        |
| **Scope creep**     | Tocaste archivo fuera de in-scope sin justificación  |
| **Claim detectado** | `claim_scan.py` encontró "E2E completo" sin contract |

---

## 2. CREAR deviation file

### Template

```powershell
copy .kiro\harness\templates\DEVIATION.md .kiro\trace\deviations\2026-08-27-registro-device-loop-1.md
```

### Campos críticos

1. **Dónde**: Archivo + líneas exactas
2. **Qué falló**: Descripción concreta (no "algo no funciona")
3. **Por qué falló**: Causa raíz (asunción incorrecta, falta de context, etc.)
4. **Fix aplicado**: Cambio específico + diff
5. **Resultado**: PASS/FAIL/STOP

---

## 3. ANALIZAR causa raíz

**No parchear. Diagnosticar.**

### Checklist de diagnóstico

- [ ] **¿Leí el archivo antes de editarlo?** (lectura < 50% del contenido = probable fail)
- [ ] **¿El contract define esto?** (si no, el contract está mal, no la implementación)
- [ ] **¿Es asunción sobre código existente?** (ej: "asumí que device_id siempre existe")
- [ ] **¿Es scope mal definido?** (ej: "pensé que solo era routes, pero falta middleware")
- [ ] **¿Es claim falso?** (ej: "landing dice LocalFirst 100% pero solo es cloud")

**Causa raíz ≠ síntoma**:

- ❌ Síntoma: "el endpoint responde 500"
- ✅ Causa raíz: "falta validación de device_id porque asumí que siempre viene del middleware, pero el middleware solo valida en /heartbeat, no en /register"

---

## 4. APLICAR fix (loop N)

### Loop 1: Fix directo

**Si la causa es clara**, aplica fix y re-evalúa:

````markdown
## Fix aplicado (loop 1)

**Cambio**: Agregué validación Zod de device_id en /register

**Archivos**:

- server/routes/devices.ts — línea 23, agregué schema.parse()

**Diff**:

```diff
+ const body = deviceRegisterSchema.parse(req.body);
- const device = await createDevice(req.body);
+ const device = await createDevice(body);
```
````

**Re-bench**:

```powershell
python .kiro/harness/sensors/bench.py --suite smoke
```

**Re-review**:

- Si PASS → cerrar deviation, seguir con contract
- Si FAIL → loop 2

````

### Loop 2: Enfoque distinto

**No parchear el patch**. Si loop 1 falló, el enfoque puede estar mal.

Preguntá:
1. ¿El contract pide esto realmente?
2. ¿Hay otra forma de resolver que sea más simple?
3. ¿Necesito tocar otro archivo (con justificación)?

Ejemplo:
- Loop 1: Intentaste validar en el route
- Loop 2: Moviste la validación a un middleware compartido (mejor diseño)

### Loop 3: STOP automático

**Si loop 2 también falló → STOP**

```markdown
## Loop 3 — STOP

**Razón**: Dos enfoques distintos fallaron. Probable:
- Contract mal definido (success criteria no alcanzables)
- Blocker externo (falta env var, API externa)
- Decisión de diseño requiere humano

**Acción**: PARK el contract. Decision log con status PARKED.

**Siguiente paso**: [Usuario humano decide]
````

---

## 5. CERRAR deviation (si PASS)

### Cuando el fix funciona

1. **Completar deviation file** con resultado PASS
2. **Commitear**:
   ```powershell
   git add .kiro/trace/deviations/2026-08-27-registro-device-loop-1.md
   git commit -m "deviation: fix validación device_id (loop 1 PASS)"
   ```
3. **Continuar con contract** → volver a review

---

## 6. ESCALATE (si loop 3)

### Decision log con PARKED

```markdown
# Decision — [Título] (PARKED)

**Razón del PARK**: Loop 3 alcanzado sin resolver

**Deviations**:

- Loop 1: [intenté X] → FAIL por [Y]
- Loop 2: [intenté enfoque Z] → FAIL por [W]
- Loop 3: STOP automático

**Blocker**: [causa raíz persistente]

**Siguiente paso**: Humano revisa el contract o el código existente.
Posible problema: [hipótesis de qué está mal]
```

### Avisar al usuario

```
Esta tarea alcanzó loop 3 sin resolver.

Deviation files:
- .kiro/trace/deviations/2026-08-27-registro-device-loop-1.md
- .kiro/trace/deviations/2026-08-27-registro-device-loop-2.md

Contract parked en ACTIVE.md.

¿Querés que ajuste el contract o revisás el código base?
```

---

## Ejemplos de buenas y malas correcciones

### ❌ MAL (patch incremental)

```
Loop 1: Agregué try-catch
Loop 2: Agregué más try-catch
Loop 3: Agregué console.log en el try-catch
```

Esto es patch sobre patch. No resuelve causa raíz.

### ✅ BIEN (enfoques distintos)

```
Loop 1: Validé en el route → FAIL (el error viene de antes)
Loop 2: Moví validación a middleware → FAIL (device_id puede ser optional en registro)
Loop 3: STOP — el contract no define si device_id es required u optional en /register
```

Cada loop prueba una hipótesis distinta. Loop 3 identifica problema en el contract.

---

## Checklist rápido

### Al detectar FAIL:

- [ ] Crear deviation file (loop N/3)
- [ ] Diagnosticar causa raíz (no síntoma)
- [ ] ¿Es el 1er loop? → fix directo
- [ ] ¿Es el 2do loop? → enfoque distinto (no patch)
- [ ] ¿Es el 3er loop? → STOP automático

### Al aplicar fix:

- [ ] Cambio específico documentado
- [ ] Re-bench
- [ ] Re-review
- [ ] Si PASS → cerrar deviation y continuar
- [ ] Si FAIL y loop < 3 → siguiente loop
- [ ] Si loop = 3 → PARK contract

### Al PARK:

- [ ] Decision log con status PARKED
- [ ] Avisar al usuario
- [ ] NO archivar ACTIVE.md
- [ ] Commitear deviations

---

_El loop de corrección no es infinito. Es un diagnóstico estructurado con límite de 3._
