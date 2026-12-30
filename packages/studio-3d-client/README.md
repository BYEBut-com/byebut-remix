# @byebut/studio-3d-client

Cliente TypeScript tipado para la API pública de **ByeBut Studio 3D**
(`/api/v1/studio-3d/*`). Generación programática de modelos 3D con el motor
byebut-sculpt: prompts en lenguaje natural, specs Pipe, templates
paramétricos, presets de material PBR, previews y descarga de modelos.

- Autenticación: JWT Bearer (requerido en todos los endpoints).
- Validación runtime de respuestas con [Zod](https://zod.dev).
- Timeout configurable por request (default 30s, 120s para generación).

## Install

```bash
npm install @byebut/studio-3d-client
# o dentro del monorepo:
# npm --prefix packages/studio-3d-client run build
```

## Setup

```ts
import { Studio3DClient } from '@byebut/studio-3d-client';

const client = new Studio3DClient({
  apiKey: process.env.BYEBUT_JWT!,        // requerido
  baseUrl: 'https://api.byebut.com',       // opcional, default BYEBUT_API_URL o http://localhost:3102
  timeoutMs: 30_000,                       // opcional
  generateTimeoutMs: 120_000,              // opcional, para /generate y /render
});
```

## Endpoints cubiertos

| Método | Path | Descripción |
| ------ | ---- | ----------- |
| `parsePrompt` | `POST /parse-prompt` | NL → spec Pipe (dry-run, sin generar) |
| `listTemplates` / `getTemplate` | `GET /templates` | Catálogo de templates paramétricos |
| `listTextures` / `listTexturePresets` | `GET /textures` | Presets de material PBR |
| `generate` | `POST /generate` | Generar modelo (spec o prompt → GLB/STL/STEP/OBJ) |
| `generateFromTemplate` | `POST /generate` | Template + params → modelo |
| `renderPreview` | `POST /render` | Preview PNG de un spec |
| `imageTo3d` | `POST /image-to-3d` | Imagen base64 → relieve STL/OBJ |
| `getModel` / `modelUrl` | `GET /models/:id` | Descargar modelo generado |
| `getStatus` | `GET /status` | Disponibilidad del motor byebut-sculpt |
| `getSetupGuide` | `GET /setup` | Guía de instalación del engine |

## Examples

### 1. Prompt en lenguaje natural → modelo GLB

```ts
const result = await client.generate({
  prompt: 'una taza de café de 8cm',
  format: 'glb',
  render: true,          // incluye preview PNG
});

console.log(result.modelId);      // 'a1b2c3d4e5f6'
console.log(result.glbUrl);       // '/api/v1/assets/models/a1b2c3d4e5f6.glb'
console.log(result.pngPreviewUrl);
```

### 2. Spec Pipe explícita → STL para impresión 3D

```ts
const result = await client.generate({
  spec: 'units("mm")\ncylinder(20,40) | mat("steel", color=(0.7,0.7,0.75), metallic=0.9, roughness=0.3)',
  format: 'stl',
});
```

### 3. Parsear prompt sin generar (preview del spec)

```ts
const { spec, shape, sizeMm } = await client.parsePrompt('un gato negro de 10cm');
console.log(shape);   // 'gato' (o la forma detectada)
console.log(spec);    // script Pipe listo para editar
```

### 4. Generar desde template paramétrico

```ts
const gear = await client.generateFromTemplate('gear', {
  teeth: 30,
  module: 2,
  height: 15,
}, { format: 'step' });   // CAD
```

### 5. Listar templates disponibles

```ts
const { templates } = await client.listTemplates();
for (const t of templates) {
  console.log(t.id, t.name, t.category);
  // t.spec tiene placeholders {{param}} — ver t.params para los valores
}
```

### 6. Aplicar preset de material

```ts
const { presets } = await client.listTextures();
const oro = presets.find(p => p.id === 'metal-gold');
// oro.material → { color: '#D4AF37', metallic: 0.9, roughness: 0.25 }
// usarlo como MaterialProps del sceneObject en el editor o en tu pipeline
```

### 7. Descargar el modelo generado

```ts
const blob = await client.getModel(result.modelId, { format: 'glb' });
// o directamente la URL para <a download> / <model-viewer>:
const url = client.modelUrl(result.modelId, 'glb');
```

### 8. Renderizar preview PNG de un spec

```ts
const png = await client.renderPreview({
  spec: 'units("mm")\narch(100,200,20,10)',
  view: 'iso',
});
// png es un Blob image/png
```

### 9. Imagen → modelo 3D (relieve STL)

```ts
import { readFileSync } from 'fs';

const b64 = readFileSync('./logo.png').toString('base64');
const relief = await client.imageTo3d({
  imageBase64: b64,
  format: 'stl',
  widthMm: 80,
  maxHeightMm: 8,
});
console.log(relief.downloadUrl);
```

### 10. Verificar que el engine está disponible

```ts
const status = await client.getStatus();
if (!status.available) {
  const guide = await client.getSetupGuide();
  console.log(guide); // opciones de instalación de byebut-sculpt
}
```

### 11. Manejo de errores

```ts
import { Studio3DError } from '@byebut/studio-3d-client';

try {
  await client.generate({ prompt: 'un dstq irreconocible' });
} catch (err) {
  if (err instanceof Studio3DError) {
    console.log(err.status);  // 422
    console.log(err.code);    // 'PROMPT_NOT_UNDERSTOOD'
    console.log(err.message);
  }
}
```

### 12. Sustituir placeholders de template a mano

```ts
import { substituteTemplateParams } from '@byebut/studio-3d-client';

const spec = substituteTemplateParams(
  'units("mm")\ntext3d("{{text}}",height={{height}},depth={{depth}})',
  { text: 'HOLA', height: 40, depth: 8 }
);
// → 'units("mm")\ntext3d("HOLA",height=40,depth=8)'
```

## Notas

- Las respuestas JSON se validan con Zod: si la API cambia un contrato, el
  cliente lanza error de schema explícito en vez de devolver datos rotos.
- `getModel`/`modelUrl` usan el path `/api/v1/assets/models/*` (público,
  sin JWT) porque los archivos generados se sirven desde ahí; el resto de
  endpoints exige `Authorization: Bearer <JWT>`.
- Los modelos generados tienen TTL de 24h en el servidor.
