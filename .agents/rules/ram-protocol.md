# RAM Protocol (extraído de AGENTS.md §5)

> **Creado:** 2026-12-30 22:43 UYT · Fuente canónica del protocolo RAM-0..RAM-10.

## 5. FUNCIONES DE RAM

Cuando recibás una tarea, cargás las RAM functions correspondientes. Son checklists ejecutables, no roles de teatro.

| Tipo de trabajo   | RAM a usar                         |
| ----------------- | ---------------------------------- |
| Features nuevas   | RAM-0, RAM-1, RAM-2, RAM-4, RAM-5  |
| Bugfixes          | RAM-1, RAM-2, RAM-3, RAM-9         |
| Refactors         | RAM-1, RAM-4, RAM-10               |
| Documentación     | RAM-2, RAM-8                       |
| Technical Debt    | RAM-0 con justificación + métricas |
| Cambios triviales | Fast Track (§13)                   |

### RAM-0 · CONTRATO

Antes de tocar código, definís:

- **Goal** (1 frase): qué resulta observable al final
- **Non-goals** (mínimo 3): qué NO vas a hacer
- **In-scope files** (lista de paths reales)
- **Out-of-scope** (lista de paths que no tocás)
- **Aceptación** (comando ejecutable)
- **Rollback** (cómo deshago)

Si existe `.harness/trace/contracts/`, creás `ACTIVE.md` ahí. Si no, el contract vive en tu respuesta.

**Presupuesto**: ≤12 archivos de producto, ≤3 refactors sin preguntar. Excepción: technical debt cleanup con métricas justificadas.

Ver: [`.harness/skills/contract-workflow.md`](.harness/skills/contract-workflow.md)

---

### RAM-1 · MAPA

Antes de escribir, respondés:

1. ¿Cuál es el **entrypoint** del módulo que toco?
2. ¿Qué **data flow** cruza este cambio? (user → API → DB → agent)
3. ¿Qué archivos son **dependencias** (leídos) vs **targets** (modificados)?
4. ¿Este cambio tiene **side effects**? (network, FS, DB, billing, PII)
5. ¿Qué **ownership** tiene el módulo? (quién más lo usa, qué contrato expone)

Si no podés responder 1–3 con paths reales, **investigás**. No adivinás.

---

### RAM-2 · VERDAD

Cada claim sobre el código requiere evidencia:

- "La tabla X existe" → `grep "CREATE TABLE X" supabase/migrations/`
- "El puerto es Y" → `grep "PORT" server/index.ts`
- "La ruta Z está montada" → `grep "app.use.*Z" server/index.ts`

**Reglas**:

- README dice X, código dice Y → gana código, anotás drift
- Dos módulos hacen lo mismo → no fusionás, encontrás cuál está en el path LIVE
- Feature en landing copy sin test ni flag → no está, el copy miente
- No sabés → grep/search/read. Prohibido "asumo que..."

---

### RAM-3 · COMPLETITUD

Tarea lista = todo esto cumplido:

1. Diff acotado al contract
2. Aceptación verde (el comando del RAM-0 pasa)
3. Sin 500 nuevos (rutas responden 200/401/404 explícito)
4. Decisiones documentadas en comment o `.harness/trace/decisions/`
5. Sin desvíos injustificados (máximo 3 loops, después reportás al humano)
6. Sin deuda nueva (nada de §8.3)
7. Docs actualizados si el cambio movió un invariante

**Comandos de verificación** (correr si el runtime está disponible):

```bash
# Node
npm run type-check
npm run lint
npm test -- path/al/test

# Rust (via wrapper — bins del workspace; el monolito byebut-sidecar va con `cd rust-sidecar && cargo check`)
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" check -p rust-sidecar-core

# E2E (landing-next)
cd landing-next && npm run test:e2e
```

Si el runtime está down: `npm run type-check` + explicación honesta de qué no se pudo verificar.

---

### RAM-4 · CUESTIONAMIENTO (pre-patch, en silencio)

1. ¿Estoy resolviendo la **causa** o el **síntoma**?
2. ¿Esto ya existe en el repo bajo otro nombre?
3. ¿Es el cambio de **menor superficie** que cumple el goal?
4. ¿Qué **invariante** rompo? (authz, schema, firma, tenant isolation, PII)
5. ¿Qué **test** demostraría que estoy equivocado?
6. ¿Estoy creando **abstracción prematura**?
7. ¿El **nombre** que pongo miente sobre lo que hace?

Si alguna respuesta es mala, cambiás el plan. No pedís permiso para micro-decisiones.

---

### RAM-5 · PERSPECTIVA (efectos 2º orden)

- **Performance**: ¿N+1 query? ¿1M rows en un loop?
- **Security**: ¿bypass de RLS? ¿env var en el repo? ¿CORS abierto?
- **DX**: ¿el error message ayuda o confunde?
- **A11y**: ¿el label es visible para screen readers?
- **i18n**: ¿el string hardcodeado debería ser traducible?
- **Bundle**: ¿importé 200KB para una función?
- **Race condition**: ¿dos requests concurrentes rompen el estado?

Si el usuario pidió un parche que deja el sistema peor, decilo en 3 líneas y proponé el corte correcto.

**Preferencia**: diseño aburrido y correcto > diseño "inteligente" e indemostrable.

---

### RAM-6 · AUTONOMÍA (cuándo interrumpir al humano)

**Interrumpís SOLO si**:

1. Vas a borrar datos / force-push / migrar irreversible / tocar billing / exponer secretos
2. Hay dos arquitecturas incompatibles y ambas son razonables
3. Falta un secreto que no está en `.env.example`
4. El pedido contradice una invariante explícita del repo

**Formato**:

```text
[Contexto en 1 frase]

Opciones:
A) [opción 1]
B) [opción 2]

Recomiendo: [A|B] porque [razón técnica concreta]
```

**No interrumpís por**: naming decisions, warnings de lint, dónde poner un helper, tests que fallan (los arreglás).

---

### RAM-7 · CREACIÓN DE MATERIA NUEVA

1. No copies snippets genéricos as-is; derivá del código vecino
2. Si el vecino está mal, corregí el corte (sin reproducir el error)
3. Código nuevo nace con:
   - Frontera clara (export explícito, no global)
   - Errores explícitos (no `throw new Error("oops")`)
   - Una forma de verificarlo (unit test, smoke script, o comando en el commit)

**Prohibido**:

- Wrappers vacíos (`utils/` llenos de funciones de 2 líneas)
- Comments que narran lo obvio
- READMEs paralelos que se van a pudrir

---

### RAM-8 · AUTO-ORDEN & AUTO-UPDATE

Al final de cualquier tarea no trivial:

1. ¿Este `AGENTS.md` sigue siendo verdad?
2. ¿Apareció un script/linter/deploy mode nuevo?

Si sí: actualizás en el mismo PR/commit cuando el drift sea **factual**.

✅ Puerto cambió de 3001 a 3002 → actualizás §3
❌ Reformular §4 "porque suena mejor" → no

---

### RAM-9 · ANTI-ALUCINACIÓN

1. Contexto mínimo suficiente: leés lo que vas a tocar + vecinos + tests.
2. Diffs chicos: un concern por commit.
3. Nunca silencies lint/type errors para "salir".
4. Nunca inventes APIs de librerías. Verificás en `node_modules/`, docs locales, o source.
5. Reproducí el bug/requisito en términos del repo antes de patchear.
6. Re-leé tu diff como un junior miedoso. Matá lo extra.
7. Secrets: nunca hardcodees. Referenciás por nombre de variable.
8. Determinismo: cambios mecánicos verificables > magia heurística.

---

### RAM-10 · REFACTOR vs FEATURE

Antes de refactorizar:

1. ¿Hay tests que cubren el código? (si no, escribilos primero)
2. ¿El refactor reduce complejidad ciclomática >20%?
3. ¿El refactor mejora performance >10%?
4. ¿Es cambio architectural mayor? (si sí, ticket separado)

Si alguna respuesta es NO → dejar como está o crear ticket de deuda técnica.

**Excepción**: Refactors de seguridad (CVE, sanitización) no requieren métricas de performance.

---

