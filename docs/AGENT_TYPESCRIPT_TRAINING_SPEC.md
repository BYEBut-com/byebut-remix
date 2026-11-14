# Especificación: Capacidades TypeScript/Next.js para Agentes de Rust

## Objetivo

Extender los agentes autónomos de ByeBut (DIANA, SPARK, AutoRepairAgent, CodeGenerationAgent, WorkspaceWriterAgent, etc.) para que puedan escribir y modificar código TypeScript/Next.js, no solo analizar código Rust.

## Contexto Actual

Los agentes actuales están diseñados para:
- Analizar código Rust (métricas, complejidad, deuda técnica)
- Ejecutar tareas específicas programadas en Rust
- Dar insights y recomendaciones sobre arquitectura
- NO pueden escribir código en lenguaje compilado (Rust) ni en lenguajes de scripting (TypeScript, JavaScript)

## Capacidades Requeridas

### 1. CodeGenerationAgent - Generación de TypeScript/Next.js

**Capacidad actual:** Genera código Rust basado en especificaciones.

**Capacidad requerida:** Generar código TypeScript/Next.js para:
- API Routes (`src/app/api/**/route.ts`)
- Componentes React (`src/components/**/*.tsx`)
- Páginas Next.js (`src/app/**/page.tsx`)
- Hooks personalizados (`src/hooks/**/*.ts`)
- Utilidades (`src/lib/**/*.ts`)

**Implementación propuesta:**
```rust
// En rust-autonomous-sidecar/src/subagents/code_generation_agent.rs

pub enum CodeGenerationTarget {
    Rust,
    TypeScript,
    JavaScript,
    NextJS,
    React,
}

pub struct TypeScriptGenerator {
    // Templates para Next.js API routes
    api_route_template: String,
    // Templates para React components
    component_template: String,
    // Templates para hooks
    hook_template: String,
}

impl TypeScriptGenerator {
    pub fn generate_api_route(&self, endpoint: &str, method: &str) -> String {
        // Generar código TypeScript para Next.js API route
    }
    
    pub fn generate_component(&self, component_name: &str, props: Vec<String>) -> String {
        // Generar código TypeScript/React para componente
    }
}
```

### 2. WorkspaceWriterAgent - Escritura de Archivos TypeScript

**Capacidad actual:** Escribe archivos en el workspace (probablemente Rust).

**Capacidad requerida:** Escribir archivos TypeScript/Next.js con:
- Detección automática de lenguaje por extensión de archivo
- Templates específicos para Next.js
- Soporte para TypeScript strict mode
- Generación de tipos TypeScript

**Implementación propuesta:**
```rust
// En rust-autonomous-sidecar/src/subagents/workspace_writer_agent.rs

pub enum FileType {
    Rust,
    TypeScript,
    JavaScript,
    NextJS,
    React,
    JSON,
    Markdown,
}

pub struct WorkspaceWriter {
    language_templates: HashMap<FileType, String>,
}

impl WorkspaceWriter {
    pub fn write_file(&self, path: &Path, content: &str, file_type: FileType) -> Result<()> {
        // Detectar tipo de archivo por extensión
        // Aplicar template específico si es necesario
        // Escribir archivo con encoding UTF-8
    }
}
```

### 3. PatchAgent - Aplicación de Parches TypeScript

**Capacidad actual:** Aplica parches a archivos Rust.

**Capacidad requerida:** Aplicar parches a archivos TypeScript/Next.js:
- Búsqueda y reemplazo de código TypeScript
- Inserción de imports TypeScript
- Modificación de componentes React
- Actualización de tipos TypeScript

### 4. AutoRepairAgent - Reparación de Código TypeScript

**Capacidad actual:** Repara código Rust automáticamente.

**Capacidad requerida:** Reparar código TypeScript/Next.js:
- Detectar errores de TypeScript
- Arreglar problemas de tipos
- Corregir imports faltantes
- Arreglar problemas de JSX/TSX

## Templates Necesarios

### Next.js API Route Template
```typescript
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    // Lógica del endpoint
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Error message' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    // Lógica del endpoint
    return NextResponse.json({ success: true, data: {} });
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Error message' }, { status: 500 });
  }
}
```

### React Component Template
```typescript
'use client';

import { useState, useEffect } from 'react';

interface ComponentNameProps {
  // Props del componente
}

export default function ComponentName({ /* props */ }: ComponentNameProps) {
  const [state, setState] = useState();
  
  useEffect(() => {
    // Lógica de efecto
  }, []);
  
  return (
    <div className="">
      {/* JSX */}
    </div>
  );
}
```

### Custom Hook Template
```typescript
'use client';

import { useState, useEffect, useCallback } from 'react';

export function useCustomHook() {
  const [data, setData] = useState();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      // Lógica de fetch
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }, []);
  
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  
  return { data, loading, error, refetch: fetchData };
}
```

## Integración con el Sistema Actual

### 1. Extender la API de Subagents

```rust
// En rust-autonomous-sidecar/src/subagents/mod.rs

pub enum TaskType {
    // Existentes
    CodeAnalysis,
    CodeGeneration,
    AutoRepair,
    
    // Nuevos para TypeScript/Next.js
    TypeScriptGeneration,
    NextJSGeneration,
    ReactComponentGeneration,
    TypeScriptRepair,
}
```

### 2. Agregar Templates de Lenguaje

```rust
// En rust-autonomous-sidecar/src/language_templates.rs

pub struct LanguageTemplate {
    pub language: String,
    pub framework: String,
    pub api_route: String,
    pub component: String,
    pub hook: String,
    pub utility: String,
}

pub static TYPESCRIPT_TEMPLATES: LanguageTemplate = LanguageTemplate {
    language: "typescript",
    framework: "nextjs",
    api_route: include_str!("templates/nextjs_api_route.ts"),
    component: include_str!("templates/react_component.tsx"),
    hook: include_str!("templates/custom_hook.ts"),
    utility: include_str!("templates/utility.ts"),
};
```

### 3. Actualizar el Router de Tareas

```rust
// En rust-autonomous-sidecar/src/subagents/router.rs

pub fn route_task(task_type: &str, context: &TaskContext) -> AgentSelection {
    match task_type {
        "typescript_generation" => AgentSelection::CodeGenerationAgent,
        "nextjs_generation" => AgentSelection::CodeGenerationAgent,
        "react_component" => AgentSelection::CodeGenerationAgent,
        "typescript_repair" => AgentSelection::AutoRepairAgent,
        // ... otros casos
    }
}
```

## Flujo de Trabajo Propuesto

### Para Generar Código TypeScript/Next.js:

1. **Usuario solicita**: "Crear endpoint /api/v1/energy/discover"
2. **Router detecta**: task_type = "nextjs_generation"
3. **CodeGenerationAgent recibe**:
   - Especificación del endpoint
   - Template de Next.js API route
   - Contexto del proyecto (Next.js 15, React 19, TypeScript)
4. **Agente genera**: Código TypeScript completo
5. **WorkspaceWriterAgent escribe**: Archivo en `src/app/api/v1/energy/discover/route.ts`
6. **AutoRepairAgent verifica**: Sintaxis TypeScript, imports, tipos
7. **Resultado**: Endpoint funcional sin intervención manual

### Para Reparar Código TypeScript:

1. **Usuario reporta**: "Error en componente X"
2. **Router detecta**: task_type = "typescript_repair"
3. **AutoRepairAgent recibe**:
   - Código con error
   - Mensaje de error de TypeScript
   - Contexto del proyecto
4. **Agente analiza**: Error de tipos, imports, JSX
5. **Agente propone**: Corrección específica
6. **PatchAgent aplica**: Parche al archivo
7. **Verificación**: TypeScript compiler check
8. **Resultado**: Código reparado automáticamente

## Métricas de Éxito

- **Generación correcta**: 95%+ de código TypeScript válido
- **Reparación exitosa**: 90%+ de errores corregidos automáticamente
- **Tiempo de respuesta**: <30 segundos para generación simple
- **Compatibilidad**: Soporte para Next.js 15+, React 19+, TypeScript 5+

## Próximos Pasos

1. **Implementar templates base** en Rust
2. **Extender CodeGenerationAgent** con soporte TypeScript
3. **Actualizar WorkspaceWriterAgent** para detectar y escribir TypeScript
4. **Integrar con el sistema de routing** de tareas
5. **Probar con casos reales** del dashboard ByeBut
6. **Iterar basándose en feedback**

## Consideraciones Técnicas

- **TypeScript strict mode**: Los agentes deben generar código que cumpla con strict mode
- **Next.js App Router**: Priorizar App Router sobre Pages Router
- **React Server Components**: Distinguir entre 'use client' y Server Components
- **Type safety**: Generar tipos TypeScript apropiados
- **ESLint/Prettier**: Código debe cumplir con estándares de linting

## Conclusión

Esta especificación define cómo extender los agentes de Rust para que puedan trabajar con TypeScript/Next.js. La implementación requiere modificar el código fuente de los agentes, agregar templates de lenguaje, y actualizar el sistema de routing de tareas.
