> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Manual de Entrenamiento Multi-Lenguaje para Agentes Rust

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> **Versión**: 1.0  
> **Fecha**: 2025-01-XX  
> **Propósito**: Capacitar a los agentes de Rust para generar código profesional en cualquier lenguaje de programación soportado.

---

## 1. Visión General

Los agentes de Rust de ByeBut han sido extendidos con capacidades multi-lenguaje. Esta documentación sirve como manual de referencia para entender cómo funciona el sistema y cómo usarlo efectivamente.

### 1.1 Arquitectura del Sistema

```
┌─────────────────────────────────────────────────────────────┐
│                    CodeGenerationAgent                       │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐       │
│  │   Language   │  │   Template   │  │   Training   │       │
│  │  Templates   │  │   Registry   │  │   Registry   │       │
│  │  (20 langs)  │  │  (7 types)   │  │  (style+patterns)│   │
│  └──────────────┘  └──────────────┘  └──────────────┘       │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Prompt Builder (Multi-Language)          │   │
│  │  - Detecta lenguaje por extensión o parámetro        │   │
│  │  - Inyecta instrucciones específicas del lenguaje    │   │
│  │  - Incluye style guide y best practices              │   │
│  │  - Agrega ejemplos del lenguaje                      │   │
│  └──────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐   │
│  │              Ollama (qwen2.5-coder)                   │   │
│  │  - Genera código basado en el prompt enriquecido     │   │
│  └──────────────────────────────────────────────────────┘   │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐   │
│  │              WorkspaceWriterAgent                    │   │
│  │  - Escribe archivos de forma segura                  │   │
│  └──────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### 1.2 Lenguajes Soportados

#### Lenguajes de Programación (20)

| Lenguaje   | Extensión                             | Nivel de Soporte |
| ---------- | ------------------------------------- | ---------------- |
| TypeScript | `.ts`, `.tsx`                         | Completo         |
| JavaScript | `.js`, `.jsx`, `.mjs`, `.cjs`         | Completo         |
| Python     | `.py`, `.pyi`                         | Completo         |
| Rust       | `.rs`                                 | Completo         |
| Go         | `.go`                                 | Completo         |
| Java       | `.java`                               | Básico           |
| C++        | `.cpp`, `.cc`, `.cxx`, `.hpp`, `.hxx` | Básico           |
| C#         | `.cs`                                 | Básico           |
| PHP        | `.php`, `.phtml`                      | Básico           |
| Ruby       | `.rb`                                 | Básico           |
| Swift      | `.swift`                              | Básico           |
| Kotlin     | `.kt`, `.kts`                         | Básico           |
| Scala      | `.scala`, `.sc`                       | Básico           |
| Haskell    | `.hs`, `.lhs`                         | Básico           |
| Elixir     | `.ex`, `.exs`                         | Básico           |
| Dart       | `.dart`                               | Básico           |
| Lua        | `.lua`                                | Básico           |
| Perl       | `.pl`, `.pm`                          | Básico           |
| R          | `.r`, `.R`                            | Básico           |
| Julia      | `.jl`                                 | Básico           |

#### Idiomas Naturales (28)

| Idioma     | Código ISO | Soporte  |
| ---------- | ---------- | -------- |
| Inglés     | `en`       | Completo |
| Español    | `es`       | Completo |
| Francés    | `fr`       | Básico   |
| Alemán     | `de`       | Básico   |
| Italiano   | `it`       | Básico   |
| Portugués  | `pt`       | Básico   |
| Ruso       | `ru`       | Básico   |
| Chino      | `zh`       | Básico   |
| Japonés    | `ja`       | Básico   |
| Coreano    | `ko`       | Básico   |
| Árabe      | `ar`       | Básico   |
| Hindi      | `hi`       | Básico   |
| Neerlandés | `nl`       | Básico   |
| Polaco     | `pl`       | Básico   |
| Turco      | `tr`       | Básico   |
| Sueco      | `sv`       | Básico   |
| Noruego    | `no`       | Básico   |
| Danés      | `da`       | Básico   |
| Finés      | `fi`       | Básico   |
| Griego     | `el`       | Básico   |
| Hebreo     | `he`       | Básico   |
| Tailandés  | `th`       | Básico   |
| Vietnamita | `vi`       | Básico   |
| Indonesio  | `id`       | Básico   |
| Malayo     | `ms`       | Básico   |
| Catalán    | `ca`       | Básico   |
| Vasco      | `eu`       | Básico   |
| Gallego    | `gl`       | Básico   |
| Asturiano  | `ast`      | Básico   |

---

## 2. Uso del Sistema

### 2.1 Generación de Código con Lenguaje Específico

Para generar código en un lenguaje específico, usa el endpoint `/api/v1/subagents/execute` con el agente `CodeGenerationAgent`:

```json
{
  "task_id": "gen-001",
  "agent_name": "CodeGenerationAgent",
  "task_type": "code_generation",
  "required_capability": "local_code_generation",
  "parameters": {
    "instruction": "Crear una función que calcule la suma de dos números",
    "allowed_files": [
      {
        "path": "src/utils/math.ts",
        "mode": "Create"
      }
    ],
    "language": "typescript",
    "natural_language": "spanish"
  }
}
```

### 2.2 Detección Automática de Lenguaje

Si no especificas `language`, el sistema detecta automáticamente por la extensión del archivo:

```json
{
  "parameters": {
    "instruction": "Crear una clase de usuario",
    "allowed_files": [
      {
        "path": "src/models/user.py",
        "mode": "Create"
      }
    ]
  }
}
```

→ Detecta Python automáticamente por `.py`

### 2.3 Generación Multi-Archivo

Para generar múltiples archivos del mismo lenguaje:

```json
{
  "parameters": {
    "instruction": "Crear una API REST completa con modelos, rutas y tests",
    "allowed_files": [
      { "path": "src/models/user.ts", "mode": "Create" },
      { "path": "src/routes/users.ts", "mode": "Create" },
      { "path": "src/tests/user.test.ts", "mode": "Create" }
    ],
    "language": "typescript"
  }
}
```

---

## 3. Guías de Estilo por Lenguaje

### 3.1 TypeScript/JavaScript

**Convenciones de nomenclatura:**

- Variables: `camelCase`
- Constantes: `UPPER_SNAKE_CASE`
- Funciones: `camelCase`
- Clases: `PascalCase`
- Interfaces: `PascalCase`
- Archivos: `kebab-case.ts/tsx`

**Mejores prácticas:**

- Usar TypeScript estricto (`strict: true`)
- Preferir `const` sobre `let`
- Usar `async/await` en lugar de Promises
- Componentes funcionales en React
- Custom hooks para lógica reutilizable
- Zod para validación en runtime
- Manejo de errores con `try/catch`

**Anti-patrones a evitar:**

- ❌ Usar `any`
- ❌ `console.log` en producción
- ❌ Mutar props
- ❌ Estilos inline en React
- ❌ `useEffect` para data fetching (usar SWR/React Query)

**Frameworks principales:**

- React 18+
- Next.js 14+
- Tailwind CSS
- Framer Motion
- Lucide React

### 3.2 Python

**Convenciones de nomenclatura:**

- Variables: `snake_case`
- Constantes: `UPPER_SNAKE_CASE`
- Funciones: `snake_case`
- Clases: `PascalCase`
- Interfaces: `PascalCase` (Protocol)
- Archivos: `snake_case.py`
- Paquetes: `snake_case`

**Mejores prácticas:**

- Usar type hints
- Usar dataclasses para estructuras de datos
- Usar context managers (`with`)
- List comprehensions para transformaciones simples
- f-strings para formateo
- Virtual environments
- Seguir PEP 8

**Anti-patrones a evitar:**

- ❌ Argumentos por defecto mutables
- ❌ `except` sin tipo específico
- ❌ Variables globales
- ❌ `from module import *`
- ❌ Anidamiento profundo

**Frameworks principales:**

- FastAPI
- Pydantic
- SQLAlchemy
- Pandas
- NumPy
- pytest

### 3.3 Rust

**Convenciones de nomenclatura:**

- Variables: `snake_case`
- Constantes: `SCREAMING_SNAKE_CASE`
- Funciones: `snake_case`
- Clases: `PascalCase` (structs/enums)
- Interfaces: `PascalCase` (traits)
- Archivos: `snake_case.rs`
- Paquetes: `snake_case`

**Mejores prácticas:**

- Usar ownership y borrowing correctamente
- Usar `Result<T, E>` para manejo de errores
- Usar `Option<T>` para valores nullable
- Usar iteradores en lugar de loops cuando sea posible
- Usar derive macros para traits comunes
- Usar `cargo clippy` para linting
- Usar `cargo fmt` para formateo

**Anti-patrones a evitar:**

- ❌ `unwrap()` en código de producción
- ❌ `clone()` cuando se puede usar borrowing
- ❌ `String` cuando `&str` es suficiente
- ❌ `Vec` cuando slices son suficientes
- ❌ `Box<dyn Trait>` cuando generics funcionan

**Frameworks principales:**

- Axum
- Actix-web
- Tokio
- Serde
- Tracing

---

## 4. Patrones Comunes por Lenguaje

### 4.1 TypeScript/JavaScript

#### API Route Handler (Next.js)

```typescript
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    const data = await fetchData();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
```

#### Custom Hook (React)

```typescript
import { useState, useEffect, useCallback } from 'react';

export function useData<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(url);
      const json = await res.json();
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
```

### 4.2 Python

#### FastAPI Route

```python
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter()

class ItemCreate(BaseModel):
    name: str
    price: float

@router.post("/items")
async def create_item(item: ItemCreate):
    try:
        # Create item logic
        return {"success": True, "data": item}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

### 4.3 Rust

#### Async Handler (Axum)

```rust
use axum::{routing::get, Router, Json};
use serde::Serialize;

#[derive(Serialize)]
struct Response {
    success: bool,
    data: Vec<String>,
}

async fn handler() -> Json<Response> {
    Json(Response {
        success: true,
        data: vec![],
    })
}

pub fn router() -> Router {
    Router::new().route("/", get(handler))
}
```

---

## 5. Idiomas Naturales

### 5.1 Comentarios y Documentación

El sistema soporta generación de comentarios y documentación en 28 idiomas naturales. Para especificar el idioma, usa el campo `natural_language`:

```json
{
  "parameters": {
    "instruction": "Crear función de utilidad",
    "allowed_files": [{ "path": "src/utils.ts", "mode": "Create" }],
    "language": "typescript",
    "natural_language": "japanese"
  }
}
```

### 5.2 Estilos de Documentación por Idioma

| Idioma  | Estilo de Comentario | Ejemplo                |
| ------- | -------------------- | ---------------------- |
| Español | `// Comentario`      | `// Calcula la suma`   |
| Inglés  | `// Comment`         | `// Calculate sum`     |
| Japonés | `// コメント`        | `// を`                |
| Chino   | `// `                | `// `                  |
| Alemán  | `// Kommentar`       | `// Berechne Summe`    |
| Francés | `// Commentaire`     | `// Calculer la somme` |

### 5.3 Frases Comunes

El sistema incluye traducciones de frases comunes como `TODO`, `FIXME`, `NOTE`, `WARNING`:

```typescript
// TODO: Implementar validación
// FIXME: Corregir manejo de errores
// NOTA: Esta función requiere autenticación
// ADVERTENCIA: No usar en producción
```

---

## 6. Mejores Prácticas de Uso

### 6.1 Especificar el Lenguaje Correctamente

✅ **Correcto:**

```json
{
  "language": "typescript",
  "allowed_files": [{ "path": "src/component.tsx" }]
}
```

❌ **Incorrecto:**

```json
{
  "language": "ts", // Usar nombre completo
  "allowed_files": [{ "path": "src/component.jsx" }] // Inconsistente
}
```

### 6.2 Usar Detección Automática

Para archivos simples, deja que el sistema detecte el lenguaje:

```json
{
  "allowed_files": [{ "path": "src/utils.py" }] // Detecta Python automáticamente
}
```

### 6.3 Generación Multi-Archivo

Para proyectos complejos, genera múltiples archivos relacionados:

```json
{
  "instruction": "Crear una API REST completa",
  "allowed_files": [
    { "path": "src/models/user.ts", "mode": "Create" },
    { "path": "src/routes/users.ts", "mode": "Create" },
    { "path": "src/middleware/auth.ts", "mode": "Create" },
    { "path": "src/tests/user.test.ts", "mode": "Create" }
  ],
  "language": "typescript"
}
```

### 6.4 Idioma Natural para Documentación

Especifica el idioma para comentarios y documentación:

```json
{
  "language": "rust",
  "natural_language": "spanish",
  "instruction": "Crear una estructura de datos"
}
```

---

## 7. Limitaciones Conocidas

### 7.1 Nivel de Soporte

- **Completo**: TypeScript, JavaScript, Python, Rust (templates detallados + style guides completos)
- **Básico**: Otros lenguajes (templates básicos + instrucciones generales)

### 7.2 Contexto del Modelo

El modelo subyacente (qwen2.5-coder) tiene límites de contexto. Para archivos muy grandes o proyectos complejos:

- Divide la generación en múltiples archivos
- Usa instrucciones específicas y detalladas
- Proporciona contexto relevante en la instrucción

### 7.3 Validación

El sistema genera código pero no valida automáticamente:

- Sintaxis del lenguaje
- Tipos correctos
- Lógica de negocio
- Estándares de seguridad

**Recomendación**: Siempre revisar y probar el código generado.

---

## 8. Ejemplos Prácticos

### 8.1 Crear una API REST en TypeScript

```json
{
  "task_id": "api-001",
  "agent_name": "CodeGenerationAgent",
  "task_type": "code_generation",
  "required_capability": "local_code_generation",
  "parameters": {
    "instruction": "Crear una API REST para gestionar usuarios con endpoints GET, POST, PUT, DELETE. Usar Next.js App Router y TypeScript estricto.",
    "allowed_files": [
      { "path": "src/app/api/users/route.ts", "mode": "Create" },
      { "path": "src/app/api/users/[id]/route.ts", "mode": "Create" },
      { "path": "src/types/user.ts", "mode": "Create" }
    ],
    "language": "typescript",
    "natural_language": "spanish"
  }
}
```

### 8.2 Crear una Función en Python

```json
{
  "task_id": "py-001",
  "agent_name": "CodeGenerationAgent",
  "task_type": "code_generation",
  "required_capability": "local_code_generation",
  "parameters": {
    "instruction": "Crear una función que procese datos de CSV y retorne un DataFrame de pandas",
    "allowed_files": [{ "path": "src/data_processor.py", "mode": "Create" }],
    "language": "python",
    "natural_language": "english"
  }
}
```

### 8.3 Crear Código en Japonés

```json
{
  "task_id": "jp-001",
  "agent_name": "CodeGenerationAgent",
  "task_type": "code_generation",
  "required_capability": "local_code_generation",
  "parameters": {
    "instruction": "ユーザーのためのJWTトークンを",
    "allowed_files": [{ "path": "src/auth/jwt.rs", "mode": "Create" }],
    "language": "rust",
    "natural_language": "japanese"
  }
}
```

---

## 9. Solución de Problemas

### 9.1 Error: "Lenguaje no soportado"

**Causa**: El lenguaje especificado no está en la lista de soportados.

**Solución**: Verificar que el nombre del lenguaje sea correcto:

- ✅ `"typescript"`, `"python"`, `"rust"`
- ❌ `"ts"`, `"py"`, `"rs"` (usar nombre completo)

### 9.2 Error: "Prompt supera el límite"

**Causa**: La instrucción es demasiado larga.

**Solución**:

- Simplificar la instrucción
- Dividir en múltiples tareas
- Usar archivos más pequeños

### 9.3 Código Generado Incorrecto

**Causa**: Instrucción ambigua o falta de contexto.

**Solución**:

- Ser más específico en la instrucción
- Proporcionar ejemplos en la instrucción
- Especificar el framework/librería a usar
- Dividir en tareas más pequeñas

---

## 10. Referencias

### 10.1 Archivos del Sistema

- `rust-autonomous-sidecar/src/language_templates.rs` - Templates de lenguajes
- `rust-autonomous-sidecar/src/code_training.rs` - Guías de estilo y patrones
- `rust-autonomous-sidecar/src/subagents/code_generation_agent.rs` - Agente de generación

### 10.2 Documentación Adicional

- [AGENT_TYPESCRIPT_TRAINING_SPEC.md](./AGENT_TYPESCRIPT_TRAINING_SPEC.md) - Especificación original
- [SUBAGENT_REGISTRY.md](./SUBAGENT_REGISTRY.md) - Registro de subagentes

---

## 11. Changelog

### v1.0 (2025-01-XX)

- ✅ Soporte para 20 lenguajes de programación
- ✅ Soporte para 28 idiomas naturales
- ✅ Templates específicos por lenguaje
- ✅ Guías de estilo y mejores prácticas
- ✅ Detección automática de lenguaje
- ✅ Generación multi-archivo
- ✅ Documentación completa

---

_Documento generado como parte del sistema de entrenamiento de agentes ByeBut._
