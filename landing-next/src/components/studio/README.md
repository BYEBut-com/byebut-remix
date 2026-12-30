# Studio 3D Generator

Componente mejorado y completo para generación de modelos 3D con experiencia transparente, controlable y educativa.

## 📦 Contenidos

- **Studio3DGenerator.tsx** — Componente principal (UI + lógica)
- **Studio3DGenerator.example.tsx** — 8 ejemplos de uso
- **README.md** — Este archivo

## 🚀 Uso rápido

```tsx
import { Studio3DGenerator } from '@/components/studio/Studio3DGenerator';

export default function GeneratorPage() {
  return <Studio3DGenerator />;
}
```

## 🎯 Características

### Input Panel (Lateral izquierdo)

✅ **Textarea de prompt**
- Autocompletado con keywords
- Botones rápidos: Voz, Imagen

✅ **Selector de categorías**
- Muebles, Primitivas, Arquitectura, Mecánica, Joyería
- 5 templates por categoría

✅ **Formato de output**
- GLB (Web)
- OBJ (Universal)
- STL (Impresión 3D)
- STEP (CAD)

✅ **Opciones avanzadas**
- 6 texturas (matte, metal, wood, plastic, glass, gold)
- Instancing toggle
- Resolución (low, medium, high)
- Suavidad (0-4)
- Nivel de detalle

### Preview Panel

✅ **"¿Qué vamos a crear?"**
- Vértices estimados
- Caras estimadas
- Tiempo estimado
- Formato output

✅ **Editor de spec**
- Vista del JSON byebut-sculpt
- Syntax highlighting
- Copiar / Editar manualmente

✅ **Pipeline visible**
- Progress bar con gradiente
- Timeline de 7 etapas
- Event log en tiempo real
- Timing (transcurrido/restante)

### Result Card

✅ **Success state**
- Stats detalladas (vértices, caras, tamaño, tiempo)
- Warnings e info adicional

✅ **Quick actions**
- Regenerar con mayor resolución
- Cambiar textura
- Descargar
- Crear otro modelo

✅ **Refinement panel**
- Sliders de ajuste (escala, suavidad, detalle)
- Comparación side-by-side
- Regenerar con ajustes

## 🏗️ Arquitectura

```
Studio3DGenerator (componente principal)
├── Input Panel (izquierda)
│   ├── Prompt textarea
│   ├── Voice/Image input
│   ├── Category selector
│   ├── Template selector
│   ├── Format selector
│   └── Advanced options
├── Preview Panel (centro/derecha)
│   ├── Spec preview
│   ├── Spec editor
│   ├── Pipeline progress
│   ├── Result card
│   └── Refinement panel
└── Error state (si aplica)
```

## 🔗 Integración con helpers

### Importar validador

```typescript
import {
  validateSpec,
  estimateResources,
  parsePromptToSpec,
  analyzePromptComplexity,
} from '@/lib/studio/spec-validator';
```

### Importar hook

```typescript
import { useStudio3DGeneration } from '@/hooks/useStudio3DGeneration';

const {
  state,              // GenerationState
  setPrompt,          // (prompt: string) => void
  generateSpec,       // (prompt, overrides?) => Promise
  executeGeneration,  // () => Promise
  cancel,             // () => void
  reset,              // () => void
  updateSpec,         // (updates) => void
  addEvent,           // (msg, stage, level) => void
} = useStudio3DGeneration();
```

## 📊 GenerationState

```typescript
{
  sessionId: string;                          // ID único de sesión
  prompt: string;                             // Prompt del usuario
  stage: GenerationStage;                     // Estado actual
  spec: Partial<ByeBut SculptSpec> | null;   // Especificación
  specValidation: ValidationResult | null;    // Validación
  estimation: EstimationResult | null;        // Estimación
  events: GenerationEvent[];                  // Log de eventos
  startTime: number | null;                   // Timestamp inicio
  result: GenerationResult | null;            // Resultado final
  error: string | null;                       // Error (si hay)
}
```

## 🎨 Personalizacion

### Cambiar colores

Busca `bg-gradient-to-r from-indigo-600 to-violet-600` y reemplaza los colores Tailwind.

### Cambiar templates

Modifica `TEMPLATES_BY_CATEGORY` en `Studio3DGenerator.tsx`.

### Cambiar texturas

Modifica `TEXTURE_PRESETS` en `Studio3DGenerator.tsx`.

### Cambiar formatos

Modifica `OUTPUT_FORMATS` en `Studio3DGenerator.tsx`.

## 🧪 Testing

Ver archivo `Studio3DGenerator.example.tsx` para 8 ejemplos completos:

1. **BasicGeneratorPage** — Uso mínimo
2. **CustomGeneratorUI** — Con hook customizado
3. **SpecValidationExample** — Validación de specs
4. **PresetGeneratorExample** — Con presets
5. **FullPipelineExample** — Pipeline completo
6. **GenerateWithRealAPI** — Integración API
7. **ErrorHandlingExample** — Manejo de errores
8. **AdvancedConfigExample** — Configuración avanzada

## 🌐 APIs integradas

### POST /api/v1/studio/parse-prompt
Parsear prompt natural a spec

### POST /api/v1/media/byebut-templates
Obtener specs de templates

### POST /api/v1/media/byebut-textures
Obtener specs de texturas

### POST /api/v1/assets/generate
Generar modelo final

### POST /api/v1/assets/image-to-3d
Generar desde imagen

## 📝 Eventos

El componente emite eventos con 3 niveles:

- **info** (cyan): Eventos normales del flujo
- **warning** (amber): Advertencias no críticas
- **error** (rose): Errores críticos

```typescript
addEvent('Mensaje', 'parsing', 'info');
addEvent('Advertencia', 'geometry', 'warning');
addEvent('Error crítico', 'export', 'error');
```

## ⚡ Performance

- Parsing: < 300ms
- Template resolution: < 300ms
- Full pipeline: < 1500ms (simulación)
- Event processing: O(1)

## 🐛 Debugging

Habilita logs en console:

```typescript
const { state } = useStudio3DGeneration();
console.log('Current state:', state);
```

## 📱 Responsive

- **Mobile** (< 768px): Stack vertical, full-width
- **Tablet** (768px - 1024px): 2 columnas
- **Desktop** (> 1024px): 3 columnas (input, preview, result)

## 🔐 Seguridad

- Validación de specs antes de enviar
- Sanitización de prompts
- Límites de estimación (máx 500K vértices warning)
- No ejecuta código del usuario

## 📚 Documentación completa

Ver `landing-next/docs/STUDIO_3D_GENERATOR_GUIDE.md` para guía arquitectónica detallada.

## 🤝 Contribuir

Al modificar este componente:

1. Mantén la validación byebut-sculpt actualizada
2. Agrega tests en `__tests__/`
3. Documenta cambios en esta sección
4. Verifica responsive en mobile/tablet/desktop

## 📄 Licencia

Mismo que el proyecto ByeBut.
