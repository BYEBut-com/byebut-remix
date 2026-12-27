# 📦 Sistema de Barrels Tipados - Guía Completa

## 🎯 ¿Qué es un Barrel?

Un barrel es un archivo `index.ts` en una carpeta que re-exporta todos los componentes/funciones de esa carpeta. Permite imports limpios:

```typescript
// ❌ SIN BARREL (imports largos)
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';

// ✅ CON BARREL (imports cortos y tipados)
import { Button, Input, Label } from '@/components/ui';
import type { ButtonProps } from '@/components/ui';
```

## 🛠️ Cómo Usar el Script

### Generar Barrels Recursivos
```bash
# Generar todos los barrels en landing-next/src/components
node --import tsx scripts/auto-organization/generate-barrels.ts landing-next/src/components --recursive

# O en server/services
node --import tsx scripts/auto-organization/generate-barrels.ts server/services --recursive
```

### Salida Esperada
```
🔄 Processing directory recursively: landing-next/src/components
✅ Created/Updated barrel file in .../components/admin
✅ Created/Updated barrel file in .../components/auth
✅ Created/Updated barrel file in .../components/ui
📊 Summary: 10 barrel files created/updated
```

## 📋 Estructura de Barrels Generados

Cada barrel exporta **solo** componentes que realmente existen:

```typescript
// landing-next/src/components/ui/index.ts
/**
 * @fileoverview Auto-generated barrel file
 * NO EDITAR MANUALMENTE - Los cambios serán sobrescritos
 */

export { Button, type ButtonProps } from './Button';
export { Input, type InputProps } from './Input';
export { Label, type LabelProps } from './Label';
```

## 🚫 ESLint Cross-Module Rules

El sistema **bloquea automáticamente** imports entre módulos:

### Frontend (landing-next)
```typescript
// ❌ ERROR: Cannot import from server in frontend
import { mercadoPayoService } from 'server/services';

// ✅ OK: Use API calls instead
fetch('/api/services/mercado-pago');
```

### Backend (server)
```typescript
// ❌ ERROR: Cannot import from landing-next in backend
import { Button } from 'landing-next/src/components';

// ✅ OK: Backend is independent
```

## ✅ Workflow Recomendado

### 1. Agregar Nuevo Componente
```bash
# Crea: landing-next/src/components/ui/Card.tsx
touch landing-next/src/components/ui/Card.tsx
```

### 2. Exportar el Componente
```typescript
// landing-next/src/components/ui/Card.tsx
export interface CardProps {
  title: string;
  children: React.ReactNode;
}

export function Card({ title, children }: CardProps) {
  return <div className="card">{children}</div>;
}
```

### 3. Generar Barrel
```bash
node --import tsx scripts/auto-organization/generate-barrels.ts landing-next/src/components --recursive
```

El script automáticamente exportará:
```typescript
// landing-next/src/components/ui/index.ts (ACTUALIZADO)
export { Card, type CardProps } from './Card';
export { Button, type ButtonProps } from './Button';
// ...
```

### 4. Usar en Otra Parte
```typescript
// landing-next/src/app/dashboard/page.tsx
import { Button, Card, type CardProps } from '@/components/ui';

export default function Dashboard() {
  return (
    <Card title="Dashboard">
      <Button>Click me</Button>
    </Card>
  );
}
```

### 5. Commit
```bash
# ESLint validará barrels y cross-module rules
npm run lint

# TypeScript validará tipos
npm run type-check

# Commit cambios
git add .
git commit -m "feat: Add Card component"
```

## 📊 Beneficios

| Beneficio | Descripción |
|-----------|-------------|
| 🧹 **Imports Limpios** | `from '@/components/ui'` vs `from '@/components/ui/Button'` |
| 📦 **Type-Safe** | Tipos exportados con `type` keyword |
| 🤖 **Automático** | No hay que mantener barrels manualmente |
| 🚫 **Cross-Module Safe** | ESLint bloquea imports ilegales |
| 🎯 **Single Source** | Cada export en un solo lugar |
| 🔍 **Fácil Refactoring** | Cambiar nombre sin actualizar imports en toda la app |

## ⚠️ Notas Importantes

1. **NO EDITAR manualmente barrels** - Se regeneran automáticamente
2. **Solo exporta lo que existe** - El script valida existencia de archivos
3. **Deduplicación automática** - No permite duplicados (evita errores TS)
4. **Recursive por defecto** - `--recursive` procesa todas las subcarpetas
5. **Saltea layout** - Carpetas sin archivos se ignoran con warnings

## 🔗 Archivos Relacionados

- `scripts/auto-organization/generate-barrels.ts` - Script de generación
- `landing-next/eslint.config.js` - ESLint con cross-module rules
- `eslint.config.js` - ESLint backend
- `landing-next/src/components/index.ts` - Barrel raíz
- `landing-next/src/components/*/index.ts` - Sub-barrels (auto-generados)

## 📚 Referencias

- ESLint v9: https://eslint.org/docs/latest/use/configure/
- TypeScript Barrels: https://www.typescriptlang.org/docs/handbook/modules/reference.html
- Next.js Path Aliases: https://nextjs.org/docs/app/building-your-application/configuring-your-project/typescript#path-aliases-and-baseurl
