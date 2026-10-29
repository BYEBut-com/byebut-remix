# Paleta de Colores de Marca ByeBut - Sophisticated Wellness

## Principios de Diseño

- **Simplicidad**: Máximo 3 colores principales + neutros
- **Consistencia**: Mismos colores en toda la landing
- **Jerarquía**: Colores con propósito claro (primario, secundario, acento)
- **Accesibilidad**: Contraste WCAG AA mínimo
- **Premium**: Sofisticado, elegante, no genérico

## Paleta Oficial

### Color Primario - Verde Bosque Profundo

Propósito: CTAs principales, enlaces, elementos interactivos

- `--color-primary`: #1A5F1A (Forest Green)
- `--color-primary-dark`: #238636 (Jade Green)
- `--color-primary-light`: #10B981 (Mint Green)

### Color Secundario - Dorado Sublime

Propósito: Gradientes, acentos premium, elementos destacados

- `--color-gold`: #C9A227 (Sublime Gold)
- `--color-gold-dark`: #A78B55 (Soft Bronze)
- `--color-gold-light`: #D4A84A (Light Gold)

### Color de Éxito - Verde Menta Suave

Propósito: Estados positivos, confirmaciones, badges de éxito

- `--color-emerald`: #10B981 (Mint Green)
- `--color-emerald-dark`: #059669 (Dark Mint)

### Fondos Premium - Negro Profundo

Propósito: Fondos hero, secciones oscuras, elegancia

- `--color-dark-deep`: #0D1117 (Deep Black)
- `--color-dark-slate`: #161B22 (Slate Black)
- `--color-dark-gray`: #1A5F1A (Forest tint)

### Escala Neutral - Gris Azulado

Propósito: Texto, fondos, bordes, elementos no interactivos

- `--color-neutral-50`: #F3F4F6 (Pearl Gray)
- `--color-neutral-100`: #E5E7EB (Light Gray)
- `--color-neutral-200`: #D1D5DB (Medium Gray)
- `--color-neutral-300`: #9CA3AF (Cool Gray)
- `--color-neutral-400`: #6B7280 (Blueish Gray)
- `--color-neutral-500`: #4B5563 (Warm Gray)
- `--color-neutral-600`: #374151 (Dark Gray)
- `--color-neutral-700`: #1F2937 (Very Dark Gray)
- `--color-neutral-800`: #111827 (Almost Black)
- `--color-neutral-900`: #0D1117 (Deep Black)

## Reglas de Uso

### Gradientes Permitidos

Solo usar estas combinaciones:

1. `linear-gradient(135deg, #0D1117, #1A5F1A)` - Negro Profundo a Verde Bosque (hero principal)
2. `linear-gradient(135deg, #1A5F1A, #C9A227)` - Verde Bosque a Dorado Sublime (acentos)
3. `linear-gradient(135deg, #161B22, #238636)` - Gris Pizarra a Verde Jade (variante)

### Colores Eliminados (No usar)

- ❌ Blue/Violet - Reemplazar con Verde Bosque/Dorado
- ❌ Amber/Rose - Reemplazar con Dorado Sublime
- ❌ Cyan - Reemplazar con Verde Jade

### Asignación Semántica

- **CTAs Principales**: Verde Bosque (#1A5F1A)
- **CTAs Secundarios**: Dorado Sublime (#C9A227) o Gris Azulado
- **Estados de Éxito**: Verde Menta (#10B981)
- **Estados de Alerta**: Dorado Sublime (#C9A227)
- **Texto Principal**: Negro Profundo (#0D1117)
- **Texto Secundario**: Gris Azulado (#6B7280)
- **Bordes**: Gris Perla (#F3F4F6)
- **Fondos**: Gris Perla (#F3F4F6) o White
- **Fondos Hero**: Negro Profundo (#0D1117)

## Implementación en CSS Variables

```css
:root {
  /* Primary - Forest Green */
  --color-primary: #1a5f1a;
  --color-primary-dark: #238636;
  --color-primary-light: #10b981;

  /* Secondary - Sublime Gold */
  --color-gold: #c9a227;
  --color-gold-dark: #a78b55;
  --color-gold-light: #d4a84a;

  /* Success - Mint Green */
  --color-emerald: #10b981;
  --color-emerald-dark: #059669;

  /* Premium Dark Backgrounds */
  --color-dark-deep: #0d1117;
  --color-dark-slate: #161b22;
  --color-dark-gray: #1a5f1a;

  /* Neutral - Blueish Gray */
  --color-neutral-50: #f3f4f6;
  --color-neutral-100: #e5e7eb;
  --color-neutral-200: #d1d5db;
  --color-neutral-300: #9ca3af;
  --color-neutral-400: #6b7280;
  --color-neutral-500: #4b5563;
  --color-neutral-600: #374151;
  --color-neutral-700: #1f2937;
  --color-neutral-800: #111827;
  --color-neutral-900: #0d1117;
}
```

## Ejemplos de Componentes

### Botón Primario

```tsx
className = 'bg-[#1A5F1A] hover:bg-[#238636] text-white';
```

### Botón Secundario

```tsx
className = 'bg-[#C9A227] hover:bg-[#A78B55] text-white';
```

### Badge de Éxito

```tsx
className = 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/20';
```

### Card Neutra

```tsx
className = 'bg-white border-[#F3F4F6] text-[#0D1117]';
```

### Hero Background

```tsx
className = 'bg-gradient-to-br from-[#0D1117] via-[#161B22] to-[#1A5F1A]';
```

## Checklist de Migración

- [ ] Reemplazar Blue/Violet con Verde Bosque/Dorado en todos los componentes
- [ ] Reemplazar Slate con Gris Azulado en todos los componentes
- [ ] Unificar gradientes a solo las 3 combinaciones permitidas
- [ ] Verificar contraste WCAG AA en todos los textos
- [ ] Actualizar globals.css con las nuevas variables
- [ ] Revisar Hero, Features, Pricing, UseCases
- [ ] Revisar Blog y páginas secundarias
- [ ] Actualizar manifest.json con nuevo theme_color
