# Paleta de Colores de Marca ByeBut

## Principios de Diseño
- **Simplicidad**: Máximo 3 colores principales + neutros
- **Consistencia**: Mismos colores en toda la landing
- **Jerarquía**: Colores con propósito claro (primario, secundario, acento)
- **Accesibilidad**: Contraste WCAG AA mínimo

## Paleta Oficial

### Color Primario - Blue
Propósito: CTAs principales, enlaces, elementos interactivos
- `--color-primary`: #3B82F6 (Blue 500)
- `--color-primary-dark`: #2563EB (Blue 600) 
- `--color-primary-light`: #60A5FA (Blue 400)

### Color Secundario - Violet  
Propósito: Gradientes, acentos premium, elementos destacados
- `--color-violet`: #8B5CF6 (Violet 500)
- `--color-violet-dark`: #7C3AED (Violet 600)
- `--color-violet-light`: #A78BFA (Violet 400)

### Color de Éxito - Emerald
Propósito: Estados positivos, confirmaciones, badges de éxito
- `--color-emerald`: #10B981 (Emerald 500)
- `--color-emerald-dark`: #059669 (Emerald 600)

### Escala Neutral - Slate
Propósito: Texto, fondos, bordes, elementos no interactivos
- `--color-slate-50`: #F8FAFC
- `--color-slate-100`: #F1F5F9
- `--color-slate-200`: #E2E8F0
- `--color-slate-300`: #CBD5E1
- `--color-slate-400`: #94A3B8
- `--color-slate-500`: #64748B
- `--color-slate-600`: #475569
- `--color-slate-700`: #334155
- `--color-slate-800`: #1E293B
- `--color-slate-900`: #0F172A

### Fondos Dark
- `--color-dark-900`: #0F172A (Slate 900)
- `--color-dark-800`: #1E293B (Slate 800)
- `--color-dark-700`: #334155 (Slate 700)

## Reglas de Uso

### Gradientes Permitidos
Solo usar estas combinaciones:
1. `linear-gradient(135deg, #3B82F6, #8B5CF6)` - Blue a Violet (principal)
2. `linear-gradient(135deg, #3B82F6, #10B981)` - Blue a Emerald (éxito)
3. `linear-gradient(135deg, #8B5CF6, #3B82F6)` - Violet a Blue (variante)

### Colores Eliminados (No usar)
- ❌ Amber (#F59E0B) - Reemplazar con Emerald o Slate
- ❌ Rose (#F43F5E) - Reemplazar con Violet o Slate
- ❌ Cyan - Reemplazar con Blue o Violet

### Asignación Semántica
- **CTAs Principales**: Blue (#3B82F6)
- **CTAs Secundarios**: Violet (#8B5CF6) o Slate
- **Estados de Éxito**: Emerald (#10B981)
- **Estados de Alerta**: Violet (#8B5CF6)
- **Texto Principal**: Slate 900 (#0F172A)
- **Texto Secundario**: Slate 600 (#475569)
- **Bordes**: Slate 200 (#E2E8F0)
- **Fondos**: Slate 50 (#F8FAFC) o White

## Implementación en CSS Variables

```css
:root {
  /* Primary - Blue */
  --color-primary: #3B82F6;
  --color-primary-dark: #2563EB;
  --color-primary-light: #60A5FA;
  
  /* Secondary - Violet */
  --color-violet: #8B5CF6;
  --color-violet-dark: #7C3AED;
  --color-violet-light: #A78BFA;
  
  /* Success - Emerald */
  --color-emerald: #10B981;
  --color-emerald-dark: #059669;
  
  /* Neutral - Slate */
  --color-slate-50: #F8FAFC;
  --color-slate-100: #F1F5F9;
  --color-slate-200: #E2E8F0;
  --color-slate-300: #CBD5E1;
  --color-slate-400: #94A3B8;
  --color-slate-500: #64748B;
  --color-slate-600: #475569;
  --color-slate-700: #334155;
  --color-slate-800: #1E293B;
  --color-slate-900: #0F172A;
  
  /* Dark backgrounds */
  --color-dark-900: #0F172A;
  --color-dark-800: #1E293B;
  --color-dark-700: #334155;
}
```

## Ejemplos de Componentes

### Botón Primario
```tsx
className="bg-blue-500 hover:bg-blue-600 text-white"
```

### Botón Secundario
```tsx
className="bg-violet-500 hover:bg-violet-600 text-white"
```

### Badge de Éxito
```tsx
className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
```

### Card Neutra
```tsx
className="bg-white border-slate-200 text-slate-900"
```

## Checklist de Migración
- [ ] Reemplazar Amber con Emerald/Violet en todos los componentes
- [ ] Reemplazar Rose con Violet en todos los componentes
- [ ] Unificar gradientes a solo las 3 combinaciones permitidas
- [ ] Verificar contraste WCAG AA en todos los textos
- [ ] Actualizar globals.css con las nuevas variables
- [ ] Revisar Hero, Features, Pricing, UseCases
- [ ] Revisar Blog y páginas secundarias
