# Deviation — [Título del problema]

**Fecha**: YYYY-MM-DD HH:MM  
**Contract**: `trace/contracts/ACTIVE.md` (o archive si ya cerró)  
**Loop número**: 1 | 2 | 3  
**Tipo**: reviewer FAIL | bench FAIL | scope creep | claim detectado

---

## Dónde

**Archivo(s) afectado(s)**:

- `path/to/file.ts` — líneas X-Y

**Tool/acción que falló**:

- [Ej: str_replace en línea 45, bench suite claims, reviewer reject]

---

## Qué falló

[Descripción concreta del problema. No "algo no funciona", sino "el endpoint devuelve 500 porque falta validación de device_id"]

**Evidencia**:

```
[Stack trace, error message, bench output, reviewer comment]
```

---

## Por qué falló

[Causa raíz. Ej: "asumí que device_id siempre existe, pero puede ser null en registro inicial"]

**Relacionado con**:

- [ ] Scope mal definido en contract
- [ ] Asunción incorrecta sobre el código existente
- [ ] Falta de context (no leí el archivo antes de editarlo)
- [ ] Claim falso (marketing no alineado con producto)
- [ ] Otro: [desc]

---

## Fix aplicado

**Cambio**:

- [Descripción del fix. Ej: "agregué validación Zod de device_id como optional en registro, required en heartbeat"]

**Archivos tocados en el fix**:

- `path/to/file.ts` — [cambio específico]

**Diff del fix** (si es chico):

```diff
- const device = await getDevice(body.device_id)
+ const device = body.device_id ? await getDevice(body.device_id) : null
```

---

## Resultado del fix

- [ ] ✅ PASS — el problema se resolvió, bench/reviewer ok
- [ ] ❌ FAIL — persiste, necesita loop 2 (o 3)
- [ ] ⏸️ STOP — llegamos a loop 3, humano decide

**Bench post-fix** (si aplica):

```
PASS: X  FAIL: Y  SKIP: Z
```

---

## Próximo paso

**Si PASS**: seguir con el contract, cerrar con decision log.  
**Si FAIL y loop < 3**: crear deviation-02.md, intentar enfoque distinto (no patch incremental).  
**Si loop = 3**: STOP. Crear issue/nota para humano. NO seguir intentando.

---

## Aprendizaje

[Qué aprendiste para evitar este desvío en el próximo contract]

---

_Deviations se nombran: `YYYY-MM-DD-contract-titulo-loop-N.md`_  
_Max 3 loops. Después de 3: humano toma control._
