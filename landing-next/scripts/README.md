# Scripts de Automatización - Landing Next.js

Scripts de PowerShell y Node.js para automatizar tareas comunes de desarrollo y evitar errores recurrentes.

## 📋 Scripts Disponibles

### Scripts PowerShell

#### clean-cache.ps1

Limpia el cache de Turbopack/Next.js para resolver errores de cache corrupto.

**Uso:**

```powershell
.\scripts\clean-cache.ps1
```

**Cuándo usar:**

- Después de cambios grandes en componentes
- Si el servidor no se inicia correctamente
- Cuando hay errores de archivos faltantes en cache
- Antes de rebuilds importantes

#### check-port.ps1

Verifica si un puerto está en uso y ofrece terminarlo automáticamente.

**Uso:**

```powershell
.\scripts\check-port.ps1 [puerto]
# Ejemplo:
.\scripts\check-port.ps1 3000
```

**Cuándo usar:**

- Antes de iniciar el servidor de desarrollo
- Cuando aparece error `EADDRINUSE`
- Para identificar procesos zombie

### Scripts Node.js

#### check-colors.js

Detecta colores fuera de la paleta oficial en archivos TSX/TS.

**Paleta oficial:** Blue (#3B82F6, #2563EB, #60A5FA), Violet (#8B5CF6, #7C3AED, #A78BFA), Emerald (#10B981, #059669), Slate (escala completa)

**Colores prohibidos:** amber, rose, teal, orange, pink, cyan, lime, yellow, red

**Uso:**

```bash
npm run check:colors
# O directamente:
node scripts/check-colors.js
```

**Cuándo usar:**

- Antes de commitear cambios visuales
- Después de modificar componentes de la landing
- Para asegurar consistencia con la paleta de marca

#### check-english.js

Detecta contenido en inglés en archivos de la landing (debe estar en español).

**Uso:**

```bash
npm run check:english
# O directamente:
node scripts/check-english.js
```

**Cuándo usar:**

- Antes de commitear cambios de contenido
- Después de modificar textos de la landing
- Para asegurar que la landing esté completamente en español

#### check:all

Ejecuta ambos scripts de verificación (colores e inglés).

**Uso:**

```bash
npm run check:all
```

## 🚀 Workflow Recomendado

### Antes de Commitear Cambios

```bash
# 1. Verificar consistencia de colores
npm run check:colors

# 2. Verificar que no haya contenido en inglés
npm run check:english

# 3. O ejecutar ambos a la vez
npm run check:all
```

### Antes de Iniciar Desarrollo

```powershell
# 1. Verificar puerto
.\scripts\check-port.ps1 3000

# 2. Limpiar cache si es necesario
.\scripts\clean-cache.ps1

# 3. Iniciar servidor
npm run dev
```

### Después de Cambios Grandes

```powershell
# 1. Detener servidor (Ctrl+C)

# 2. Limpiar cache
.\scripts\clean-cache.ps1

# 3. Reiniciar servidor
npm run dev
```

## 🔧 Solución de Problemas

### Error: "El sistema no puede encontrar el archivo especificado"

**Solución:** Ejecutar `.\scripts\clean-cache.ps1`

### Error: "listen EADDRINUSE: address already in use :::3100"

**Solución:** Ejecutar `.\scripts\check-port.ps1 3000`

### Error: "Failed to restore data for task" (Turbopack panic)

**Solución:** Ejecutar `.\scripts\clean-cache.ps1`

## 📝 Notas

- Estos scripts están diseñados para Windows PowerShell
- Requieren permisos de ejecución de scripts (ExecutionPolicy)
- Para habilitar ejecución: `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`

## 📚 Documentación Relacionada

- `../../docs/LANDING_WORKFLOW_ANALYSIS.md` - Análisis completo de workflow y errores recurrentes
- `../../docs/ARQUITECTURA_LOCALFIRST_TECNICA.md` - Arquitectura técnica del proyecto
