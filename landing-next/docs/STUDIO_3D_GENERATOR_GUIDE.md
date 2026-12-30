# Studio 3D Generator — Guía de Experiencia Mejorada

## Visión general

El **Studio 3D Generator** es una interfaz completamente rediseñada para la generación de modelos 3D que prioriza **transparencia**, **control** y **educación**. El flujo es 100% visible, permitiendo que los usuarios entiendan exactamente qué está pasando en cada momento.

## Arquitectura

### Componentes

1. **Studio3DGenerator.tsx** — Componente principal con toda la UI
2. **spec-validator.ts** — Lógica de validación y estimación
3. **useStudio3DGeneration.ts** — Hook para manejo de estado

### Flujo de datos

```
Usuario escribe prompt
    ↓
parsePromptToSpec() → Parsea a especificación
    ↓
validateSpec() → Valida
    ↓
estimateResources() → Estima vértices, caras, tiempo
    ↓
Preview de spec (usuario aprueba o regenera)
    ↓
executeGeneration() → 7 etapas visibles
    ↓
Resultado + warnings + sugerencias
```

## Secciones del interfaz

### 1. Input Panel (Lateral izquierdo)

#### Textarea de prompt
- Descripción natural del modelo 3D
- Autocompletado con 4 keywords iniciales
- Botones rápidos: Voz, Imagen, URL

#### Controles de entrada
- **Voz**: Web Speech API (español) + indicador de grabación
- **Imagen**: Image-to-3D mediante `/api/v1/assets/image-to-3d`
- Convierte automáticamente a prompt

#### Categorías de templates
- **Muebles**: Silla, mesa, sofá, lámpara, estante
- **Primitivas**: Engranaje, caja, anillo, esfera, cilindro
- **Arquitectura**: Habitación, edificio, escaleras, puerta
- **Mecánica**: Engranaje, motor, pistón, rodamiento
- **Joyería**: Anillo, collar, pulsera, dije

#### Formato de output
- **GLB**: Web-optimizado
- **OBJ**: Universal
- **STL**: Impresión 3D
- **STEP**: Software CAD

#### Opciones avanzadas (expandible)
- **Texturas**: 6 presets (matte, metal, wood, plastic, glass, gold)
- **Instancing**: Para escenas multi-objeto
- **Resolución**: Low, medium, high
- **Suavidad**: Slider 0-4
- **Nivel de detalle**: Low, medium, high

### 2. Preview Panel (Panel central/derecho)

#### "¿Qué vamos a crear?"
Muestra estadísticas antes de generar:
- 📐 Vértices (cantidad)
- 🔷 Caras (cantidad)
- ⏱️ Tiempo estimado (ms)
- 📦 Formato output

#### Editor de spec (opcional)
- Muestra el JSON byebut-sculpt generado
- Syntax highlighting
- Botones: Copiar, Editar manualmente

#### Opciones pre-generación
- Regenerar spec (reintentar parsing)
- Generar ahora (ejecutar)

### 3. Pipeline Visible (Durante generación)

#### Progress bar
- Gradiente indigo→violet
- Porcentaje en tiempo real
- Etiqueta de etapa actual

#### Timeline de etapas
Muestra progreso de:
1. ✓ Parsing prompt (10%)
2. ✓ Resolviendo template (30%)
3. ✓ Generando geometría (60%)
4. → Aplicando materiales (80%) [EN PROGRESO]
5. ○ Exportando (95%)
6. ○ Renderizando preview (100%)

Iconos visuales:
- ✓ = Completado (verde)
- → = En progreso (animado)
- ○ = Pendiente (gris)

#### Event log en tiempo real
- Font monospace
- Colores por tipo:
  - **Info**: Cyan (#06b6d4)
  - **Warning**: Amber (#fbbf24)
  - **Error**: Rose (#f43f5e)
- Timestamps
- Scroll automático

#### Timing
- Tiempo transcurrido (actualiza c/segundo)
- Tiempo estimado restante

### 4. Result Card (Post-generación)

#### Success state
- Icono ✓ verde
- Stats en cards:
  - 📐 Vértices
  - 🔷 Caras
  - 💾 Tamaño archivo
  - ⏱️ Tiempo total

#### Warnings & Errors
Si hay problemas, muestra badges:
- **Yellow**: Non-manifold geometry, degenerate faces, missing materials
- **Red**: Errores críticos con sugerencias de fix

#### Quick actions
- "Regenerar con mayor resolución" → Aumenta calidad
- "Aplicar textura diferente" → Cambia material
- "Exportar ahora" → Descarga
- "Crear otro modelo" → Reset

### 5. Refinement Panel (Post-resultado)

Solo visible después de generar exitosamente.

#### Sliders de ajuste
- **Scale** (0.5x - 2.0x)
- **Smoothness** (0 - 4)
- **Detail level** (Low, Medium, High)

#### Comparación side-by-side
- Original (izquierda)
- Refinado (derecha)

#### Regenerar con ajustes
Vuelve a ejecutar con los nuevos parámetros

## Integración con APIs

### POST /api/v1/media/byebut-templates
Obtener specificaciones desde template type

```typescript
{
  templateType: 'gear',
  resolution: 'high',
  size: 'large'
}
```

### POST /api/v1/media/byebut-textures
Obtener spec de textura

```typescript
{
  texturePreset: 'metal',
  metalness: 0.85,
  roughness: 0.3
}
```

### POST /api/v1/assets/generate
Generar modelo final

```typescript
{
  spec: ByeBut SculptSpec,
  format: 'glb' | 'obj' | 'stl' | 'step'
}
```

### POST /api/v1/assets/image-to-3d
Generar desde imagen

```typescript
{
  imageUrl: string,
  style?: 'photorealistic' | 'stylized'
}
```

## Validación y Estimación

### validateSpec()
Valida:
- ✓ Formato válido (glb, obj, stl, step)
- ✓ Parámetros completos
- ✓ Resolución válida
- ✓ Suavidad en rango 0-4
- ✓ Escala entre 0.1-10 (warning si fuera)
- ✓ Texture preset válido

### estimateResources()
Calcula:
- Vértices estimados
- Caras estimadas
- Tiempo estimado (ms)
- Tamaño archivo (MB)
- Complejidad (simple/medium/complex)

### parsePromptToSpec()
Detecta automáticamente:
- **Formato**: palabras clave (stl, cad, glb, obj)
- **Calidad**: "baja/alta calidad", "detallado", "low/high poly"
- **Material**: metal, madera, vidrio, plástico, oro
- **Suavidad**: facetado, suave, redondeado
- **Instancing**: múltiple, repetido, array

## Manejo de errores

### Estados de error
- Prompt inválido → Sugerencia clara
- Timeout → Opción de reintentar
- Servidor caído → Fallback local
- Geometría no manifold → Sugerencia de reducir resolución
- Faces degeneradas → Sugerencia de aumentar suavidad

### Recovery
Cada error permite:
1. Ajustar parámetros
2. Usar template diferente
3. Reintentar con prompt modificado

## Hooks customizados

### useStudio3DGeneration()

```typescript
const {
  state,           // GenerationState
  setPrompt,       // (prompt: string) => void
  generateSpec,    // (prompt, overrides?) => Promise<Result>
  executeGeneration, // () => Promise<Result>
  cancel,          // () => void
  reset,           // () => void
  updateSpec,      // (updates) => void
  addEvent         // (msg, stage, level) => void
} = useStudio3DGeneration();
```

**GenerationState**:
```typescript
{
  sessionId: string;
  prompt: string;
  stage: GenerationStage;
  spec: Partial<ByeButSculptSpec> | null;
  specValidation: ValidationResult | null;
  estimation: EstimationResult | null;
  events: GenerationEvent[];
  startTime: number | null;
  result: GenerationResult | null;
  error: string | null;
}
```

## Estilo visual

### Paleta de colores
- **Fondo**: #0B0F19 (slate-900)
- **Tarjetas**: rgba(15, 23, 42, 0.6) (slate-800/60)
- **Accent primario**: #6366f1 (indigo-600)
- **Accent secundario**: #8b5cf6 (violet-600)
- **Success**: #10b981 (emerald-500)
- **Warning**: #f59e0b (amber-500)
- **Error**: #ef4444 (rose-500)

### Tipografía
- **Headings**: Font display (Geist sans)
- **Body**: Sistema sans-serif
- **Mono**: Código (JetBrains Mono / SF Mono)

### Animaciones
- **Progress bar**: Transición suave 300ms
- **Timeline icons**: Pulse en etapa activa
- **Entrada de tarjetas**: Fade-in + slide-up
- **Log**: Auto-scroll suave

## Testing

### Cases a verificar
1. **Prompt simple**: "engranaje"
2. **Prompt complejo**: "engranaje de acero de 24 dientes, 50mm de diámetro, hub central de 10mm, alta resolución"
3. **Presets**: Cada template de cada categoría
4. **Formatos**: Todos los 4 (GLB, OBJ, STL, STEP)
5. **Voz**: Grabación en español
6. **Imagen**: Upload de imagen, conversión a prompt
7. **Errores**: Prompt inválido, timeout, servidor caído
8. **Performance**: Tiempo <500ms para parsing

## Roadmap futuro

1. **WebSocket progress**: Actualización real-time del servidor
2. **Preview 3D**: Three.js viewer dentro del componente
3. **Historial**: Galería de modelos generados
4. **Favoritos**: Guardar presets favoritos
5. **Exportar workflow**: Guardar spec para reutilizar
6. **Social**: Compartir modelos en comunidad
7. **Análisis**: Dashboard de uso (vértices totales, formatos populares, etc.)
8. **API pública**: Permitir generación programática
