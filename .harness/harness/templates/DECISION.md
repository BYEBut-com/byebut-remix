# Decision — [Título del contract cerrado]

**Fecha cierre**: YYYY-MM-DD HH:MM  
**Contract**: `trace/contracts/archive/YYYY-MM-DD-titulo.md`  
**Reviewer**: [Nombre o "reviewer agent"]  
**Resultado**: ✅ PASS | ❌ FAIL con deviation loop | ⏸️ PARKED

---

## Qué se hizo

[Resumen de lo implementado, 2-4 oraciones]

**Commits**:

- `abc1234` — [mensaje]
- `def5678` — [mensaje]

**Archivos modificados** (del diff real):

- `path/to/file1.ts` — [qué cambió]
- `path/to/file2.py` — [qué cambió]

---

## Por qué se hizo así

[Decisiones de diseño/implementación clave. Por qué elegiste X sobre Y]

---

## Success criteria — Check

1. [✅ | ❌] Criterio 1 del contract
2. [✅ | ❌] Criterio 2 del contract
3. [✅ | ❌] Criterio 3 del contract

**Bench result**:

```
PASS: X  FAIL: Y  SKIP: Z
```

---

## Out-of-scope respetado

**Cosas que NO se tocaron** (como prometió el contract):

- ✅ [Módulo X no tocado]
- ✅ [Feature Y pospuesta]

**Cosas que se salieron de scope** (si hubo):

- ⚠️ [Archivo extra tocado] — razón: [por qué fue necesario]

---

## Reviewer feedback

**PASS reasons**:

- [Razón 1]
- [Razón 2]

**Warnings** (no bloqueantes):

- [Warning 1]
- [Warning 2]

---

## Deviation loop (si hubo fails)

| Intento | Qué falló | Fix aplicado | Resultado |
| ------- | --------- | ------------ | --------- |
| 1       | [desc]    | [fix]        | FAIL      |
| 2       | [desc]    | [fix]        | PASS      |

**Máx loops**: 3. Si llegaste a 3, la tarea se parkea y el humano decide.

---

## Qué queda pendiente

**Para el siguiente contract** (no bugs, features nuevas):

- [ ] [Pendiente 1]
- [ ] [Pendiente 2]

**Bugs conocidos** (si encontraste algo roto que no era del scope):

- [ ] [Bug 1] — severidad: low/med/high

---

## Aprendizajes

[Opcional: qué aprendiste que sirve para el próximo contract. Ej: "RLS con JSONB requiere índice GIN"]

---

_Este decision log cierra el contract. ACTIVE.md se mueve a archive/._
