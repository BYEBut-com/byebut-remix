# 🚀 Implementación: Barrels + Cross-Module ESLint

## Estado Actual

✅ **Completado**:

1. Script `generate-barrels.ts` creado
2. ESLint rules configurados (landing-next + server)
3. NPM scripts agregados
4. Documentación completa

## Próximos Pasos

### PASO 1: Generar Barrels para Components (5 min)

```bash
# Generar barrel para componentes UI
npm run auto:generate-barrels landing-next/src/components/ui

# Generar barrel para todas las carpetas de components (recursivo)
npm run auto:generate-barrels landing-next/src/components --recursive

# Generar barrels para server services
npm run auto:generate-barrels server/services --recursive
```

**Verificar**: Ejecutar `npm run lint` - no debe haber errores nuevos.

### PASO 2: Validar ESLint Cross-Module (3 min)

```bash
# Ejecutar linter completo
npm run lint

# Si hay errors de "no-restricted-imports", significa que hay imports prohibidos
# Los cuales ESLint está detectando correctamente ✅
```

**Esperado**: ESLint detectará imports prohibidos (si existen) y los mostrará con el mensaje configurado.

### PASO 3: Test Rápido (2 min)

Crear archivo de test para verificar que todo funciona:

```bash
# Crear archivo test
cat > /tmp/test-eslint.tsx << 'EOF'
// ❌ Esto debería fallar en landing-next:
import { authService } from 'server/services';
EOF

# Copiar a landing-next/src/
cp /tmp/test-eslint.tsx landing-next/src/test-eslint.tsx

# Ejecutar lint - debe fallar con nuestro mensaje
npm run lint

# Limpiar
rm landing-next/src/test-eslint.tsx
```

### PASO 4: Actualizar Documentación (2 min)

```bash
# Leer la guía
cat scripts/auto-organization/GUÍA_BARRELS.md
cat scripts/auto-organization/GUÍA_ESLINT_CROSS_MODULE.md

# Compartir con equipo
```

## Archivos Creados/Modificados

### Creados:

- ✅ `scripts/auto-organization/generate-barrels.ts`
- ✅ `scripts/auto-organization/GUÍA_BARRELS.md`
- ✅ `scripts/auto-organization/GUÍA_ESLINT_CROSS_MODULE.md`

### Modificados:

- ✅ `landing-next/.eslintrc.json` - Added `no-restricted-imports`
- ✅ `.eslintrc.json` - Added `no-restricted-imports`
- ✅ `package.json` - Added `npm run auto:generate-barrels`

## NPM Scripts Disponibles

```bash
npm run auto:organize
npm run auto:generate-index
npm run auto:update-imports
npm run auto:generate-barrels <directory> [--recursive]
npm run lint
npm run format
npm run type-check
```

## Checklist de Implementación

- [ ] Ejecutar `npm run auto:generate-barrels landing-next/src/components --recursive`
- [ ] Ejecutar `npm run auto:generate-barrels server/services --recursive`
- [ ] Ejecutar `npm run lint` (verificar no hay errores nuevos)
- [ ] Ejecutar `npm run format` (formatear con prettier)
- [ ] Ejecutar `npm run type-check` (validar tipos)
- [ ] Actualizar `.husky/pre-commit` con `npm run auto:generate-barrels`
- [ ] Leer guías con el equipo
- [ ] Crear PR con cambios

## Próximas Mejoras

### Fase 2 (Después de estabilizar):

- [ ] Auto-generate tsconfig paths (task #3 recomendaciones)
- [ ] Dependency analyzer (task #4 recomendaciones)
- [ ] Pre-commit hooks automático

### Fase 3 (Futuro):

- [ ] Monorepo con Turborepo
- [ ] Shared packages
- [ ] Cross-module type sharing

## Ejemplo de Workflow

### Crear Nuevo Componente

```bash
# 1. Crear archivo
touch landing-next/src/components/ui/Card.tsx

# 2. Implementar
cat > landing-next/src/components/ui/Card.tsx << 'EOF'
export type CardProps = {
  children: React.ReactNode;
  className?: string;
};

export const Card = ({ children, className }: CardProps) => (
  <div className={`card ${className}`}>{children}</div>
);
EOF

# 3. Regenerar barrels
npm run auto:generate-barrels landing-next/src/components/ui

# 4. Verificar lint
npm run lint

# 5. Usar en otro archivo
# landing-next/src/pages/dashboard.tsx
import { Card, type CardProps } from '@/components/ui';
```

### Crear Nuevo Servicio

```bash
# 1. Crear archivo
touch server/services/analytics.ts

# 2. Implementar
cat > server/services/analytics.ts << 'EOF'
export interface AnalyticsEvent {
  name: string;
  timestamp: Date;
}

export const trackEvent = (event: AnalyticsEvent) => {
  // Implementation
};
EOF

# 3. Regenerar barrels
npm run auto:generate-barrels server/services

# 4. Verificar lint (bloqueará import en landing-next)
npm run lint

# 5. Usar en backend
# server/routes/events.ts
import { trackEvent, type AnalyticsEvent } from '@/services';
```

## Línea de Comando Rápida

```bash
# Setup inicial
npm run auto:generate-barrels landing-next/src/components --recursive
npm run auto:generate-barrels server/services --recursive

# Validar todo
npm run lint
npm run type-check
npm run format

# Desarrollar
npm run dev

# Antes de commit
npm run lint && npm run format
```

## Q&A

**P: ¿Necesito regenerar barrels cada vez que agrego un componente?**  
R: Sí, pero es rápido: `npm run auto:generate-barrels landing-next/src/components/ui`

**P: ¿Qué pasa si me olvido?**  
R: ESLint fallará en lint, el hook pre-commit lo regenerará, o CI/CD lo detectará.

**P: ¿Puedo importar tipos del backend en frontend?**  
R: Sí, solo tipos: `import type { User } from 'landing-next/src/types'` ✅

**P: ¿Qué pasa si necesito compartir una función?**  
R: Crea endpoint API en backend y llama vía HTTP desde frontend.

## Soporte

- 📖 Leer: `scripts/auto-organization/GUÍA_BARRELS.md`
- 📖 Leer: `scripts/auto-organization/GUÍA_ESLINT_CROSS_MODULE.md`
- 🤔 Preguntar: ¿Cuál es el patrón recomendado?

---

**¡Listo para implementar!** 🚀
