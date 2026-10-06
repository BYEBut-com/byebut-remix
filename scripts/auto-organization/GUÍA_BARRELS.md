# 📦 Guía de Barrels Tipados

## ¿Qué son los Barrels?

Un **barrel** es un archivo `index.ts` que exporta tipos y componentes de una carpeta, permitiendo imports limpios:

```typescript
// ❌ Antes (imports largos):
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog } from '@/components/ui/dialog';

// ✅ Después (imports cortos):
import { Button, Input, Dialog } from '@/components/ui';
```

## Características

✅ **Tipos exportados**: `export { ButtonProps } from './button'`  
✅ **Valores exportados**: `export { Button } from './button'`  
✅ **Auto-generado**: Script detecta exports automáticamente  
✅ **Tipado seguro**: TypeScript valida en build time  
✅ **Versionable**: Cambios en git = cambios controlados

## Uso

### Generar un barrel en una carpeta:

```bash
npm run auto:generate-barrels landing-next/src/components/ui
```

Resultado:

```typescript
// landing-next/src/components/ui/index.ts
export { Button, type ButtonProps } from './button';
export { Input, type InputProps } from './input';
export { Dialog, type DialogProps } from './dialog';
```

### Generar recursivamente en todas las subcarpetas:

```bash
npm run auto:generate-barrels server/services --recursive
```

Genera:

- `server/services/index.ts`
- `server/services/auth/index.ts`
- `server/services/payments/index.ts`
- etc.

## Best Practices

### 1. **Exporta siempre los tipos**

```typescript
// ✅ Correcto
export { Button, type ButtonProps } from './button';

// ❌ Incorrecto (tipos no accesibles)
export { Button } from './button';
```

### 2. **Mantén barrels sincronizados**

Después de agregar un nuevo archivo:

```bash
npm run auto:generate-barrels landing-next/src/components/ui
```

### 3. **Evita re-exportaciones circulares**

```typescript
// ❌ MAL: index.ts re-exporta lo que ya está en el barrel
// ui/index.ts
export * from './button';
export * from './input';

// ui/button.ts
import { Input } from '.'; // ❌ Circular!

// ✅ BIEN: imports directos
import { Input } from './input';
```

### 4. **Barrel = Carpeta pública**

Si una carpeta tiene `index.ts`:

- Es pública ✅
- Otros pueden importar desde ella ✅
- Cambios de nombres = cambios en la interfaz pública ⚠️

Si una carpeta no tiene `index.ts`:

- Es privada/interna
- Solo importa desde dentro
- Eres libre de reorganizar

## Integración con ESLint

ESLint valida automáticamente:

```bash
npm run lint
```

Detecta:

- ❌ `import { Button } from '@/components/ui/button'` (usa barrel)
- ❌ `import { NonExistentComponent } from '@/components/ui'` (no existe)
- ❌ `import { Button } from 'server/services'` (en landing-next)

## Workflow Recomendado

### Crear nuevo componente:

```bash
# 1. Crear archivo
touch landing-next/src/components/ui/NewButton.tsx

# 2. Exportar tipo y componente
# En NewButton.tsx:
export type NewButtonProps = { ... };
export const NewButton = () => { ... };

# 3. Regenerar barrel
npm run auto:generate-barrels landing-next/src/components/ui

# 4. Verificar lint
npm run lint

# 5. Usar en otros archivos
import { NewButton, type NewButtonProps } from '@/components/ui';
```

### Agregar múltiples componentes:

```bash
# Agregar varios archivos
touch landing-next/src/components/ui/{Alert,Tooltip,Popover}.tsx

# Regenerar barrel de una vez
npm run auto:generate-barrels landing-next/src/components/ui

# Todos disponibles inmediatamente
import { Button, Alert, Tooltip, Popover } from '@/components/ui';
```

## Estructura Recomendada

```
landing-next/src/
├── components/
│   ├── ui/                    # Componentes base
│   │   ├── button.tsx
│   │   ├── input.tsx
│   │   ├── dialog.tsx
│   │   └── index.ts          # ← Barrel automático
│   ├── features/              # Componentes por feature
│   │   ├── auth/
│   │   │   ├── LoginForm.tsx
│   │   │   ├── SignupForm.tsx
│   │   │   └── index.ts      # ← Barrel automático
│   │   └── dashboard/
│   └── layouts/
│       └── index.ts          # ← Barrel automático
└── index.ts                  # ← Barrel raíz (opcional)
```

## Troubleshooting

### Problema: Archivo no aparece en barrel

```bash
# Solución: El archivo debe exportar algo
// my-component.tsx
export const MyComponent = () => { ... };  // ✅
// o
export type MyProps = { ... };             // ✅

// No exporta nada → no aparece en barrel
const MyComponent = () => { ... };         // ❌
```

### Problema: Tipos no disponibles en barrel

```typescript
// ❌ Componente no exporta tipos
export const Button = (props) => { ... };

// ✅ Exportar tipos explícitamente
export type ButtonProps = { ... };
export const Button = (props: ButtonProps) => { ... };
```

### Problema: Cambios no se reflejan

```bash
# Regenerar barrel explícitamente
npm run auto:generate-barrels landing-next/src/components/ui

# O regenerar todo recursivamente
npm run auto:generate-barrels landing-next/src/components --recursive
```

## CI/CD Integration

Agregar a `.husky/pre-commit`:

```bash
#!/bin/bash

# Regenerar barrels antes de commit
npm run auto:generate-barrels landing-next/src/components --recursive
npm run auto:generate-barrels server/services --recursive

# Validar con lint
npm run lint

# Validar tipos
npm run type-check
```

## Ejemplo Real

### Antes:

```typescript
// landing-next/src/components/ui/button.tsx
export type ButtonProps = { variant?: 'primary' | 'secondary' };
export const Button = (props: ButtonProps) => { ... };

// Otro archivo:
import { Button } from '@/components/ui/button';  // Largo
import type { ButtonProps } from '@/components/ui/button'; // Duplicado
```

### Después:

```bash
# Una vez:
npm run auto:generate-barrels landing-next/src/components/ui
```

```typescript
// landing-next/src/components/ui/index.ts (auto-generado)
export { Button, type ButtonProps } from './button';

// Otro archivo:
import { Button, type ButtonProps } from '@/components/ui'; // ✅ Limpio
```

---

**Resultado**: imports más limpios, tipos seguros, mantenimiento automático.
