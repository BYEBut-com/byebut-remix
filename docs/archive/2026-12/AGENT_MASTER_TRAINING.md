> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Manual Maestro de Entrenamiento para Agentes Autónomos ByeBut

> ⚠️ **NOTA DE ARQUITECTURA (2026-11-28)**: este documento puede referenciar Ollama / `byebut-mistral` / `:11434` / llama.cpp local, infraestructura **retirada**. El LLM vigente es `rust-llm-sidecar` en `:8092` con providers remotos gratuitos (Groq `openai/gpt-oss-120b`, Gemini `gemini-3.6-flash`/`flash-lite`, embeddings `gemini-embedding-001`), cache semántico y envs canónicos `BYEBUT_LLM_*`/`BYEBUT_EMBED_URL`. Ver `docs/LLM_ROUTING.md`.

> **Versión**: 2.0  
> **Fecha**: 2025-01-XX  
> **Propósito**: Transformar los agentes de Rust en agentes autónomos de nivel profesional capaces de realizar cualquier tarea de desarrollo de software.

---

## 1. Visión General del Sistema de Entrenamiento

### 1.1 Objetivos del Entrenamiento

Los agentes de Rust de ByeBut deben alcanzar las siguientes capacidades:

#### Nivel 1: Generación de Código (Básico)

- ✅ Generar código en 20+ lenguajes de programación
- ✅ Crear endpoints REST/GraphQL
- ✅ Implementar componentes UI
- ✅ Escribir tests unitarios e integración
- ✅ Generar documentación técnica

#### Nivel 2: Análisis y Comprensión (Intermedio)

- ✅ Analizar código existente en cualquier lenguaje
- ✅ Identificar patrones y anti-patrones
- ✅ Sugerir refactorizaciones
- ✅ Detectar vulnerabilidades de seguridad
- ✅ Optimizar performance

#### Nivel 3: Predicción y Planificación (Avanzado)

- ✅ Predecir bugs antes de que ocurran
- ✅ Planificar arquitecturas de software
- ✅ Estimar tiempos de desarrollo
- ✅ Identificar dependencias y riesgos
- ✅ Optimizar recursos

#### Nivel 4: Ejecución Autónoma (Experto)

- ✅ Ejecutar pipelines completos de CI/CD
- ✅ Gestionar proyectos end-to-end
- ✅ Coordinar múltiples agentes
- ✅ Aprender de feedback del usuario
- ✅ Adaptarse a nuevos requerimientos

#### Nivel 5: Conocimiento Multidisciplinario (Maestro)

- ✅ Entender 28+ idiomas naturales
- ✅ Generar documentación en cualquier idioma
- ✅ Traducir código y documentación
- ✅ Entender contexto cultural y de negocio
- ✅ Comunicar de forma efectiva

### 1.2 Arquitectura del Sistema de Entrenamiento

```
┌─────────────────────────────────────────────────────────────────┐
│                    SISTEMA DE ENTRENAMIENTO                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐           │
│  │  Language    │  │   Pattern    │  │   Context    │           │
│  │  Templates   │  │  Recognition │  │  Understanding│          │
│  │  (20+ langs) │  │   (ML/AI)    │  │   (NLP)      │           │
│  └──────────────┘  └──────────────┘  └──────────────┘           │
│         │                │                │                      │
│         └────────────────┼────────────────┘                      │
│                          │                                       │
│                    ┌─────▼─────┐                                │
│                    │  Training  │                                │
│                    │  Engine    │                                │
│                    └─────┬─────┘                                │
│                          │                                       │
│  ┌──────────────┐  ┌─────▼─────┐  ┌──────────────┐           │
│  │   Feedback   │  │  Execution │  │  Learning    │           │
│  │   Loop       │  │   Engine   │  │   Loop       │           │
│  └──────────────┘  └─────────────┘  └──────────────┘           │
│                                                                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Capacidades Fundamentales

### 2.1 Generación de Código Multi-Lenguaje

#### Lenguajes Soportados (Nivel 1)

| Categoría         | Lenguajes                         | Nivel de Soporte |
| ----------------- | --------------------------------- | ---------------- |
| **Web Frontend**  | TypeScript, JavaScript, JSX, TSX  | Completo         |
| **Web Backend**   | Python, Node.js, Go, Rust         | Completo         |
| **Mobile**        | Swift, Kotlin, Dart, React Native | Básico           |
| **Sistemas**      | C, C++, Rust, Assembly            | Básico           |
| **Scripting**     | Python, Ruby, Perl, Lua, PHP      | Completo         |
| **Funcional**     | Haskell, Scala, Elixir, Erlang    | Básico           |
| **Datos**         | R, Julia, SQL, NoSQL              | Básico           |
| **Configuración** | YAML, JSON, TOML, XML             | Completo         |

#### Capacidades por Lenguaje

**TypeScript/JavaScript:**

- Generación de componentes React/Vue/Angular
- Creación de APIs REST/GraphQL
- Implementación de hooks y contextos
- Generación de types y interfaces
- Optimización de bundles

**Python:**

- Creación de APIs con FastAPI/Django
- Implementación de ML/AI models
- Procesamiento de datos con Pandas
- Automatización de tareas
- Testing con pytest

**Rust:**

- Implementación de sistemas de alto rendimiento
- Creación de APIs con Axum/Actix
- Programación concurrente con Tokio
- Manipulación de memoria segura
- Testing con cargo test

**Go:**

- Creación de microservicios
- Implementación de concurrencia con goroutines
- APIs REST con Gin/Echo
- Testing con Go testing

**Otros lenguajes:**

- Generación básica de código
- Traducción entre lenguajes
- Refactorización automática

### 2.2 Análisis de Código Inteligente

#### Capacidades de Análisis

1. **Análisis Estático**
   - Detección de bugs potenciales
   - Identificación de code smells
   - Medición de complejidad ciclomática
   - Análisis de dependencias
   - Detección de vulnerabilidades

2. **Análisis Dinámico**
   - Ejecución de tests
   - Profiling de performance
   - Análisis de uso de memoria
   - Detección de race conditions

3. **Análisis Semántico**
   - Comprensión del propósito del código
   - Identificación de patrones de diseño
   - Sugerencia de refactorizaciones
   - Detección de duplicación

#### Métricas de Calidad

- **Mantenibilidad**: Complejidad, legibilidad, documentación
- **Confiabilidad**: Cobertura de tests, manejo de errores
- **Performance**: Tiempo de ejecución, uso de recursos
- **Seguridad**: Vulnerabilidades, inyecciones, XSS
- **Portabilidad**: Dependencias, compatibilidad

### 2.3 Predicción y Planificación

#### Capacidades Predictivas

1. **Predicción de Bugs**
   - Análisis histórico de errores
   - Patrones de bugs comunes
   - Riesgo de regresión
   - Áreas de alto riesgo

2. **Planificación de Proyectos**
   - Estimación de tiempos
   - Identificación de dependencias
   - Planificación de recursos
   - Análisis de riesgos

3. **Optimización**
   - Performance de código
   - Uso de recursos
   - Costos de infraestructura
   - Escalabilidad

#### Modelos Predictivos

- **TimingPredictor**: Estimación de duración de tareas
- **FatiguePredictor**: Predicción de agotamiento del equipo
- **BugPredictor**: Predicción de bugs probables
- **PerformancePredictor**: Predicción de performance
- **ResourcePredictor**: Predicción de uso de recursos

### 2.4 Ejecución Autónoma

#### Capacidades de Ejecución

1. **CI/CD Pipeline**
   - Build automático
   - Tests automatizados
   - Deployment continuo
   - Rollback automático

2. **Gestión de Proyectos**
   - Creación de tareas
   - Asignación de recursos
   - Seguimiento de progreso
   - Generación de reportes

3. **Coordinación de Agentes**
   - Delegación de tareas
   - Comunicación entre agentes
   - Resolución de conflictos
   - Optimización de workflows

4. **Aprendizaje Continuo**
   - Feedback del usuario
   - Análisis de resultados
   - Mejora de algoritmos
   - Adaptación a nuevos contextos

### 2.5 Conocimiento Multidisciplinario

#### Idiomas Naturales (28+)

| Idioma     | Código | Nivel      | Uso Principal              |
| ---------- | ------ | ---------- | -------------------------- |
| Inglés     | `en`   | Nativo     | Documentación técnica      |
| Español    | `es`   | Nativo     | Comunicación con usuario   |
| Francés    | `fr`   | Avanzado   | Documentación EU           |
| Alemán     | `de`   | Avanzado   | Documentación técnica      |
| Italiano   | `it`   | Intermedio | Documentación EU           |
| Portugués  | `pt`   | Intermedio | Documentación BR           |
| Ruso       | `ru`   | Intermedio | Documentación RU           |
| Chino      | `zh`   | Intermedio | Documentación Asia         |
| Japonés    | `ja`   | Intermedio | Documentación Japón        |
| Coreano    | `ko`   | Intermedio | Documentación Corea        |
| Árabe      | `ar`   | Intermedio | Documentación MENA         |
| Hindi      | `hi`   | Intermedio | Documentación India        |
| Neerlandés | `nl`   | Básico     | Documentación EU           |
| Polaco     | `pl`   | Básico     | Documentación EU           |
| Turco      | `tr`   | Básico     | Documentación Turquía      |
| Sueco      | `sv`   | Básico     | Documentación Escandinavia |
| Noruego    | `no`   | Básico     | Documentación Escandinavia |
| Danés      | `da`   | Básico     | Documentación Escandinavia |
| Finés      | `fi`   | Básico     | Documentación Escandinavia |
| Griego     | `el`   | Básico     | Documentación Grecia       |
| Hebreo     | `he`   | Básico     | Documentación Israel       |
| Tailandés  | `th`   | Básico     | Documentación Tailandia    |
| Vietnamita | `vi`   | Básico     | Documentación Vietnam      |
| Indonesio  | `id`   | Básico     | Documentación Indonesia    |
| Malayo     | `ms`   | Básico     | Documentación Malasia      |
| Catalán    | `ca`   | Básico     | Documentación España       |
| Vasco      | `eu`   | Básico     | Documentación España       |
| Gallego    | `gl`   | Básico     | Documentación España       |
| Asturiano  | `ast`  | Básico     | Documentación España       |

#### Capacidades Lingüísticas

1. **Generación de Documentación**
   - README files
   - API documentation
   - User guides
   - Technical specifications
   - Comments in code

2. **Traducción**
   - Código entre lenguajes
   - Documentación entre idiomas
   - Comentarios entre idiomas
   - Mensajes de error

3. **Comprensión de Contexto**
   - Diferencias culturales
   - Normas regionales
   - Preferencias de usuario
   - Contexto de negocio

---

## 3. Implementación Técnica

### 3.1 Módulos del Sistema

#### 3.1.1 Language Templates (`language_templates.rs`)

```rust
// Soporte para 20+ lenguajes de programación
pub enum ProgrammingLanguage {
    TypeScript,
    JavaScript,
    Python,
    Rust,
    Go,
    Java,
    Cpp,
    CSharp,
    PHP,
    Ruby,
    Swift,
    Kotlin,
    Scala,
    Haskell,
    Elixir,
    Dart,
    Lua,
    Perl,
    R,
    Julia,
}

// Soporte para 28+ idiomas naturales
pub enum NaturalLanguage {
    English,
    Spanish,
    French,
    German,
    Italian,
    Portuguese,
    Russian,
    Chinese,
    Japanese,
    Korean,
    Arabic,
    Hindi,
    Dutch,
    Polish,
    Turkish,
    Swedish,
    Norwegian,
    Danish,
    Finnish,
    Greek,
    Hebrew,
    Thai,
    Vietnamese,
    Indonesian,
    Malay,
    Catalan,
    Basque,
    Galician,
    Asturian,
}
```

#### 3.1.2 Code Training (`code_training.rs`)

```rust
// Guías de estilo y mejores prácticas
pub struct CodeTrainingRegistry {
    language_training: HashMap<ProgrammingLanguage, LanguageTraining>,
    natural_language_support: HashMap<NaturalLanguage, NaturalLanguageSupport>,
}

// Patrones de código comunes
pub struct CodePattern {
    pub name: String,
    pub description: String,
    pub example: String,
    pub when_to_use: String,
}

// Guías de frameworks
pub struct FrameworkGuide {
    pub framework: String,
    pub version: String,
    pub patterns: Vec<CodePattern>,
    pub gotchas: Vec<String>,
}
```

#### 3.1.3 Code Generation Agent (`code_generation_agent.rs`)

```rust
// Agente principal de generación de código
pub struct CodeGenerationAgent {
    writer: WorkspaceWriterAgent,
    ollama: OllamaClient,
    template_registry: TemplateRegistry,
    training_registry: CodeTrainingRegistry,
}

// Request con soporte multi-lenguaje
pub struct CodeGenerationRequest {
    pub instruction: String,
    pub allowed_files: Vec<AllowedCodeFile>,
    pub language: Option<String>,
    pub natural_language: Option<String>,
}
```

### 3.2 Flujo de Generación

```
1. Usuario envía request con instrucción
2. Sistema detecta lenguaje (explícito o por extensión)
3. Sistema obtiene template y training data
4. Sistema construye prompt enriquecido
5. Ollama genera código
6. Sistema valida y escribe archivos
7. Sistema devuelve resultado
```

### 3.3 Integración con Otros Agentes

#### Agentes que se Benefician del Entrenamiento

- **PatchAgent**: Edición quirúrgica multi-lenguaje
- **WorkspaceWriterAgent**: Escritura de archivos cualquier tipo
- **CodeAnalysisAgent**: Análisis de código multi-lenguaje
- **TestExecutionAgent**: Ejecución de tests multi-lenguaje
- **PlanningAgent**: Planificación con conocimiento multi-lenguaje

---

## 4. Guías de Uso

### 4.1 Generación de Código

#### Ejemplo: TypeScript/React

```json
{
  "task_id": "gen-001",
  "agent_name": "CodeGenerationAgent",
  "task_type": "code_generation",
  "required_capability": "local_code_generation",
  "parameters": {
    "instruction": "Crear un componente React para mostrar una lista de usuarios con búsqueda y filtrado",
    "allowed_files": [
      {
        "path": "src/components/UserList.tsx",
        "mode": "Create"
      }
    ],
    "language": "typescript",
    "natural_language": "spanish"
  }
}
```

#### Ejemplo: Python/FastAPI

```json
{
  "task_id": "gen-002",
  "agent_name": "CodeGenerationAgent",
  "task_type": "code_generation",
  "required_capability": "local_code_generation",
  "parameters": {
    "instruction": "Crear una API REST para gestionar productos con endpoints CRUD",
    "allowed_files": [
      {
        "path": "src/api/products.py",
        "mode": "Create"
      }
    ],
    "language": "python",
    "natural_language": "english"
  }
}
```

#### Ejemplo: Rust/Axum

```json
{
  "task_id": "gen-003",
  "agent_name": "CodeGenerationAgent",
  "task_type": "code_generation",
  "required_capability": "local_code_generation",
  "parameters": {
    "instruction": "Crear un servidor web con Axum que sirva una API de health check",
    "allowed_files": [
      {
        "path": "src/main.rs",
        "mode": "Create"
      }
    ],
    "language": "rust",
    "natural_language": "spanish"
  }
}
```

### 4.2 Análisis de Código

```json
{
  "task_id": "analyze-001",
  "agent_name": "CodeAnalysisAgent",
  "task_type": "code_analysis",
  "parameters": {
    "file_path": "src/components/App.tsx",
    "analysis_type": "complexity",
    "language": "typescript"
  }
}
```

### 4.3 Predicción de Bugs

```json
{
  "task_id": "predict-001",
  "agent_name": "PredictionsAgent",
  "task_type": "bug_prediction",
  "parameters": {
    "file_path": "src/utils/auth.ts",
    "historical_data": true,
    "risk_threshold": 0.7
  }
}
```

---

## 5. Mejores Prácticas

### 5.1 Para Desarrolladores

1. **Ser Específico en las Instrucciones**
   - ✅ "Crear función que calcule fibonacci con memoization"
   - ❌ "Crear función matemática"

2. **Proporcionar Contexto**
   - Especificar framework y versión
   - Mencionar dependencias existentes
   - Indicar estándares de código a seguir

3. **Dividir Tareas Complejas**
   - Un archivo por tarea
   - Módulos pequeños y enfocados
   - Iteración incremental

4. **Revisar y Probar**
   - Siempre revisar código generado
   - Ejecutar tests antes de producción
   - Validar con linters y formatters

### 5.2 Para Agentes

1. **Aprender de Feedback**
   - Analizar correcciones del usuario
   - Mejorar prompts basados en errores
   - Adaptar estilo según preferencias

2. **Optimizar Recursos**
   - Usar caching cuando sea posible
   - Evitar regeneración innecesaria
   - Monitorear uso de tokens

3. **Manejar Errores Gracefully**
   - Proporcionar mensajes de error claros
   - Sugerir alternativas cuando falle
   - Escalar a humano cuando sea necesario

---

## 6. Métricas de Éxito

### 6.1 Métricas Técnicas

- **Precisión de Generación**: % de código que compila sin errores
- **Cobertura de Tests**: % de código con tests generados
- **Tiempo de Generación**: Tiempo promedio por archivo
- **Tasa de Aceptación**: % de código aceptado por el usuario

### 6.2 Métricas de Calidad

- **Mantenibilidad**: Score de complejidad y legibilidad
- **Performance**: Tiempo de ejecución del código generado
- **Seguridad**: Vulnerabilidades detectadas
- **Documentación**: Cobertura de documentación

### 6.3 Métricas de Usuario

- **Satisfacción**: Rating del usuario
- **Productividad**: Tiempo ahorrado vs. desarrollo manual
- **Adopción**: % de proyectos que usan agentes
- **Retención**: Usuarios que continúan usando el sistema

---

## 7. Roadmap de Implementación

### Fase 1: Fundamentos (Completado)

- ✅ Sistema de templates multi-lenguaje
- ✅ Registry de entrenamiento
- ✅ CodeGenerationAgent multi-lenguaje
- ✅ Documentación básica

### Fase 2: Expansión (En Progreso)

- [ ] Agregar más lenguajes (C#, F#, Dart, etc.)
- [ ] Mejorar templates para lenguajes complejos
- [ ] Integrar más frameworks
- [ ] Agregar soporte para testing automatizado

### Fase 3: Inteligencia (Pendiente)

- [ ] Implementar análisis semántico
- [ ] Agregar predicción de bugs
- [ ] Integrar machine learning
- [ ] Mejorar comprensión de contexto

### Fase 4: Autonomía (Pendiente)

- [ ] Ejecución autónoma de pipelines
- [ ] Coordinación multi-agente
- [ ] Aprendizaje continuo
- [ ] Optimización automática

### Fase 5: Dominio (Pendiente)

- [ ] Soporte completo de 28+ idiomas
- [ ] Generación de documentación en cualquier idioma
- [ ] Traducción automática de código
- [ ] Comprensión cultural y de negocio

---

## 8. Solución de Problemas

### 8.1 Problemas Comunes

#### "El código generado no compila"

- **Causa**: Instrucción ambigua o incompleta
- **Solución**: Ser más específico, proporcionar ejemplos

#### "El lenguaje no es soportado"

- **Causa**: Lenguaje no implementado aún
- **Solución**: Usar lenguaje similar o esperar implementación

#### "El prompt es muy largo"

- **Causa**: Instrucción excesivamente detallada
- **Solución**: Dividir en múltiples tareas más pequeñas

#### "El modelo genera código incorrecto"

- **Causa**: Falta de contexto o ejemplos
- **Solución**: Proporcionar más contexto, usar few-shot learning

### 8.2 Debugging

1. **Verificar Logs**
   - Revisar logs del sidecar
   - Verificar requests y responses
   - Identificar errores de validación

2. **Probar en Aislamiento**
   - Generar código simple primero
   - Aumentar complejidad gradualmente
   - Identificar punto de fallo

3. **Usar Herramientas**
   - Linters para validar sintaxis
   - Compiladores para verificar tipos
   - Tests para validar funcionalidad

---

## 9. Conclusión

Este manual proporciona una guía completa para el entrenamiento y uso del sistema de agentes autónomos de ByeBut. Los agentes están diseñados para alcanzar un nivel de capacidad que les permita realizar tareas de desarrollo de software de manera autónoma y profesional.

El sistema está en constante evolución, y este documento será actualizado a medida que se agreguen nuevas capacidades y se mejoren las existentes.

**Próximos pasos:**

1. Completar implementación de Fase 2
2. Iniciar Fase 3 con análisis semántico
3. Desarrollar sistema de feedback loop
4. Expandir soporte de idiomas naturales

---

_Documento generado como parte del sistema de entrenamiento de agentes ByeBut._
_Versión 2.0 - 2025-01-XX_
