# ByeBut Harness — Instalación y Validación

**Fecha**: 2026-08-27  
**Repo**: ByeBut Remix

---

## ✅ Instalación completa

El harness está instalado. Estructura:

```
.kiro/
├── steering/          # Contexto always-on
│   ├── product-truth.md
│   └── tech-stack.md
├── hooks/             # 5 sensores
│   ├── session-start.json
│   ├── prompt-submit.json
│   ├── pretooluse-guard.json
│   ├── postfilesave-scan.json
│   └── stop-reminder.json
├── agents/
│   └── reviewer.json  # Custom agent readonly
├── skills/            # Auto-inclusion
│   ├── contract-workflow.md
│   ├── deviation-loop.md
│   └── decision-log.md
├── harness/
│   ├── sensors/       # Python scripts
│   │   ├── bench.py
│   │   ├── claim_scan.py
│   │   ├── session_context.py
│   │   ├── pretooluse_guard.py
│   │   └── stop_reminder.py
│   └── templates/     # Templates para tareas
│       ├── MASTER_PROMPT.md
│       ├── CONTRACT.md
│       ├── DECISION.md
│       └── DEVIATION.md
└── trace/             # Memoria
    ├── contracts/
    │   ├── ACTIVE.md (cuando hay tarea activa)
    │   └── archive/
    ├── decisions/
    ├── deviations/
    ├── sessions/ (gitignored)
    └── tmp/ (gitignored)
```

---

## 🐍 Requisito: Python 3.8+

Los sensores requieren Python. **Sin deps externas** (solo stdlib).

### Verificar instalación

```powershell
python --version
# o
python3 --version
```

Si no está instalado:

- **Windows**: https://www.python.org/downloads/ o Microsoft Store
- **WSL/Linux**: `sudo apt install python3`
- **macOS**: `brew install python3`

---

## 🔥 Validación (tarea de fuego)

### 1. Bench smoke (sin tarea activa)

```powershell
python .kiro/harness/sensors/bench.py --suite smoke
```

**Expect**:

```
PASS: 4-5  FAIL: 0  SKIP: 1
```

`SKIP` de "active contract" es normal si no hay tarea. Los demás deben pasar:

- ✅ Git alive
- ✅ Sensors exist
- ✅ Hooks installed
- ✅ Trace structure

### 2. Crear contract de prueba

```powershell
copy .kiro\harness\templates\CONTRACT.md .kiro\trace\contracts\ACTIVE.md
```

Editá `ACTIVE.md`:

```markdown
# Contract — Prueba de harness (NO TOCAR PRODUCTO)

**Goal**: Validar que el harness funciona. NO se toca producto.

**In-scope**:

- `.kiro/harness/README.md` — este archivo
- `.kiro/trace/contracts/ACTIVE.md` — el contract mismo

**Out-of-scope**:

- ❌ TODO el producto (server/, landing-next/, device-agent/, rust-sidecar/)

**Success criteria**:

1. [ ] Bench smoke pasa con contract activo
2. [ ] PreToolUse permite writes a .kiro/ pero bloquea producto sin contract real
3. [ ] Session context inyecta HARNESS CONTEXT

**Reviewer**: Tu (humano)
```

### 3. Re-correr bench

```powershell
python .kiro/harness/sensors/bench.py --suite smoke
```

Ahora "Active contract" debe pasar (contract exists).

### 4. Probar PreToolUse guard (manual en siguiente sesión)

El hook `pretooluse-guard` se activa en la **próxima sesión** de Kiro. Para probarlo:

1. `/chat new` (nueva sesión, hooks se cargan)
2. Intentá: `write .env TEST=123`
3. Expect: BLOCKED por pretooluse-guard

---

## 🎯 Próximo paso: Tarea real

Una vez validado el harness, borrá el contract de prueba y creá uno real:

```powershell
del .kiro\trace\contracts\ACTIVE.md
```

Siguiente tarea real (ejemplo):

```
Contract: Implementar /devices/register
In-scope: server/routes/devices.ts, supabase/migrations/nueva.sql
Success: endpoint responde 200, RLS funciona, bench pasa
```

Pegá este prompt en Kiro:

```
[contenido de .kiro/harness/templates/MASTER_PROMPT.md]

Tu tarea: Implementar endpoint /devices/register según el contract.
```

---

## 📚 Documentación de referencia

- **AGENTS.md** (raíz) — Reglas core, siempre on
- **Playbook**: `KIRO_AGENT_HARNESS_PLAYBOOK.md` (si existe en raíz)
- **Steering**: `.kiro/steering/*.md` — Producto y stack
- **Skills**: `.kiro/skills/*.md` — Workflows on-demand
- **Templates**: `.kiro/harness/templates/*.md` — Copiar y completar

---

## 🚨 Troubleshooting

### Hook no se activa

**Síntoma**: Session start no inyecta context.  
**Fix**: Los hooks se cargan al iniciar sesión. Hacé `/chat new` o reiniciá Kiro.

### PreToolUse no bloquea

**Síntoma**: Pudiste escribir a `.env` sin block.  
**Fix**: Verificá que el hook `pretooluse-guard.json` existe y tiene `matcher` en tools de write.

### Bench falla con "Python not found"

**Síntoma**: `python: command not found`.  
**Fix**: Instalá Python 3.8+ y agregalo al PATH. En Windows, marca "Add to PATH" en el installer.

### Session context vacío

**Síntoma**: SessionStart hook corre pero no muestra contract/decisions.  
**Fix**: Normal si no hay contract activo. Creá `ACTIVE.md` y reiniciá sesión.

---

## 🔄 Mantenimiento

### Cada upgrade de modelo (Claude 3.6, GPT-5, etc.)

Revisá steering y hooks. Algunos pueden ser redundantes si el modelo mejoró.

### Cada mes

Revisá decisions viejos. Si hay >20, archivá los de >3 meses a `docs/_archive/`.

### Nunca

- ❌ Desactivar hooks "porque molestan"
- ❌ Comentar el bench "porque falla"
- ❌ Saltear el reviewer "para ir más rápido"

---

_El harness no es opcional. Es el sistema operativo del repo._
