# Contract — [Título corto de la tarea]

**Fecha**: YYYY-MM-DD  
**Autor**: [Tu nombre o "Kiro + usuario"]  
**Reviewer**: [Quién va a revisar, puede ser "otro agente" o humano]

---

## Goal

[Una o dos frases: qué se va a lograr y por qué importa ahora]

---

## In-scope

**Archivos/módulos que SE TOCAN**:

- `path/to/file1.ts` — [razón]
- `path/to/file2.py` — [razón]
- `supabase/migrations/YYYYMMDD_descripcion.sql` — [razón]

**Máximo archivos**: 12 (default). Si necesitás más, justificá.

---

## Out-of-scope

**Lo que NO se toca en esta tarea** (para evitar scope creep):

- ❌ [Módulo/feature X]
- ❌ [Refactor de Y]
- ❌ [Testing E2E completo]
- ❌ [Deploy a producción]

---

## Success criteria

**Done = estas condiciones se cumplen**:

1. [ ] [Criterio medible 1, ej: endpoint `/devices/register` responde 200 con JWT]
2. [ ] [Criterio medible 2, ej: RLS policy bloquea user_id ajeno]
3. [ ] [Criterio medible 3, ej: claim-scan pasa sin hits]

**Bench mínimo**:

- `smoke`: debe pasar
- `claims`: debe pasar si tocaste landing/README
- `schema`: debe pasar o skip con razón

---

## Non-goals explícitos

**Cosas que parecen relacionadas pero NO son parte de este contract**:

- [Feature similar que queda para después]
- [Optimización que no es bloqueante]
- [Doc exhaustiva (solo lo mínimo)]

---

## Reviewer checklist

**El reviewer va a verificar**:

- [ ] Diff solo toca archivos in-scope
- [ ] Success criteria cumplen
- [ ] No hay claims falsos (si aplica)
- [ ] No se rompió lo que ya funcionaba (smoke bench)
- [ ] Hay decision log al cerrar

---

## Notas

[Cualquier contexto adicional, links a docs, decisiones previas relevantes]

---

_Este contract se copia a `.harness/trace/contracts/ACTIVE.md` al empezar la tarea._
_Al terminar, se mueve a `archive/YYYY-MM-DD-titulo.md` y se crea el decision log._
