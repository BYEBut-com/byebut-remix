# Auto Organization Scripts

Scripts para mantener el proyecto organizado automáticamente.

## Scripts Disponibles

### 1. index.ts

Script principal que detecta archivos y genera índices automáticamente.

```bash
npx tsx scripts/auto-organization/index.ts
```

Funcionalidades:

- Detecta nuevos componentes, servicios, rutas, tests
- Genera índices de exports automáticamente
- Valida imports para usar alias @/

### 2. generate-index.ts

Genera archivos index.ts para carpetas específicas.

```bash
npx tsx scripts/auto-organization/generate-index.ts <directory>
```

Ejemplo:

```bash
npx tsx scripts/auto-organization/generate-index.ts server/services
npx tsx scripts/auto-organization/generate-index.ts landing-next/src/components/ui
```

### 3. update-imports.ts

Actualiza imports relativos a absolutos usando alias @/.

```bash
npx tsx scripts/auto-organization/update-imports.ts <file>
```

Ejemplo:

```bash
npx tsx scripts/auto-organization/update-imports.ts server/services/mercadoPago.ts
```

## Configuration

Agrega estos scripts a `package.json`:

```json
{
  "scripts": {
    "auto:organize": "tsx scripts/auto-organization/index.ts",
    "auto:generate-index": "tsx scripts/auto-organization/generate-index.ts",
    "auto:update-imports": "tsx scripts/auto-organization/update-imports.ts"
  }
}
```

## Integration

### Pre-commit Hook

Agrega a `.husky/pre-commit`:

```bash
#!/bin/bash
npm run auto:organize
npm run lint
npm run type-check
```

### Post-file-save Hook

Crea un hook en `.kiro/hooks/post-file-save.json`:

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "Auto Organize on Save",
      "trigger": "PostFileSave",
      "matcher": "\\.tsx?$",
      "action": { "type": "command", "command": "npm run auto:organize" }
    }
  ]
}
```

## Best Practices

1. **Ejecutar después de crear nuevos archivos**
2. **Incluir en workflow de CI/CD**
3. **Usar hooks para automatización**
4. **Revisar cambios antes de commit**
