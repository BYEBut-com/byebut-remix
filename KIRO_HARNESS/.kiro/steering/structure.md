---
inclusion: always
---

# Estructura y contexto técnico

Repo local del humano: `C:\Users\byebu\Desktop\ByeBut Remix` (Windows).

## Dónde vive el harness

```
AGENTS.md
.kiro/steering/          # contexto persistente (este directorio)
.kiro/hooks/             # sensores / guards
.kiro/agents/            # perfiles
.kiro/skills/            # workflows on-demand
.kiro/harness/           # scripts deterministas
.kiro/trace/contracts/   # contratos de tarea (commit)
.kiro/trace/decisions/   # ADR mini (commit)
.kiro/trace/deviations/  # desvíos y correcciones (commit)
.kiro/trace/benches/     # último resultado
.kiro/trace/sessions/    # jsonl ruidoso (gitignore)
```

## Cómo usar el repo

- Cambios chicos y quirúrgicos. No reescribas módulos enteros “para dejar lindo”.
- Si un archivo no está en el contract, no se toca.
- Prefijá features nuevas en el árbol existente. No crees un top-level paralelo.
- Ownership: el código es del proyecto. No extraias IP a gists / chats externos.

## Specs Kiro

Trabajo no trivial (≥3 archivos o comportamiento nuevo) va por spec:

```
specs/<feature>/requirements.md
specs/<feature>/design.md
specs/<feature>/tasks.md
```

**Nota**: Specs ahora están consolidados en `specs/` (visible, no oculto), fusionando `.kiro/specs/` y `.harness/specs/`.

Templates en `.kiro/harness/templates/`.
