# 💳 PricingCard - Componente Reutilizable

**Fecha:** Agosto 19, 2026  
**Status:** ✅ IMPLEMENTADO Y REFACTORIZADO

---

## 📋 Resumen

He extraído la lógica de tarjetas de pricing en un componente reutilizable `PricingCard` que puede usarse en cualquier parte del proyecto.

**Antes:** Lógica repetida en `PricingReal.tsx`  
**Después:** Componente limpio + `PricingReal.tsx` simplificado

---

## 🎯 Props Interface

```typescript
export interface PricingCardProps {
  // Contenido
  name: string;              // Nombre del plan (ej: "Premium Familiar")
  price: string;             // Precio (ej: "$9.99", "Gratis", "Personalizado")
  period?: string;           // Periodo (ej: "/mes", "/alumno/mes")
  description: string;       // Descripción corta
  features: string[];        // Array de características
  cta: string;               // Texto del botón (ej: "Empezar trial")
  ctaHref: string;           // URL del botón
  
  // Estilos
  highlighted?: boolean;     // Si es el plan destacado (con ring + scale)
  badge?: string;            // Texto del badge (ej: "Más popular")
  variant?: 'default' | 'highlighted' | 'minimal';
  gradientColor?: 'blue' | 'emerald' | 'purple' | 'slate';
  
  // Opcionales
  showPaymentMethods?: boolean;  // Mostrar métodos de pago (MP, Visa, etc)
}
```

---

## 💻 Ejemplos de Uso

### 1. Uso Básico

```tsx
import { PricingCard } from '@/components/ui/PricingCard';

export function MyPricing() {
  return (
    <PricingCard
      name="Plan Profesional"
      price="$29.99"
      period="/mes"
      description="Para profesionales independientes"
      features={[
        "Hasta 10 dispositivos",
        "Reportes avanzados",
        "Soporte prioritario",
        "Integraciones personalizadas",
      ]}
      cta="Comenzar ahora"
      ctaHref="/signup?plan=pro"
      highlighted={false}
      gradientColor="blue"
    />
  );
}
```

### 2. Plan Destacado (Highlighted)

```tsx
<PricingCard
  name="Premium Familiar"
  price="$9.99"
  period="/mes"
  description="Para familias activas"
  features={[
    "Hasta 4 dispositivos",
    "Programación avanzada",
    "Reportes diarios + alertas",
    "Soporte prioritario",
  ]}
  cta="Empezar trial 30 días"
  ctaHref="/signup?plan=trial-30"
  highlighted={true}
  badge="Más popular"
  gradientColor="emerald"
  showPaymentMethods={true}
/>
```

### 3. En Grid (Como PricingReal)

```tsx
import { PricingCard } from '@/components/ui/PricingCard';

const plans = [
  {
    name: 'Starter',
    price: '$0',
    description: 'Gratis',
    features: ['1 dispositivo', 'Reportes básicos'],
    cta: 'Empezar',
    ctaHref: '/free',
    highlighted: false,
  },
  {
    name: 'Pro',
    price: '$29.99',
    period: '/mes',
    description: 'Lo más popular',
    features: ['10 dispositivos', 'Reportes avanzados', 'Soporte prioritario'],
    cta: 'Empezar trial',
    ctaHref: '/signup?plan=pro',
    highlighted: true,
  },
  {
    name: 'Enterprise',
    price: 'Personalizado',
    description: 'Solución corporativa',
    features: ['Devices ilimitados', 'API personalizada', 'Success manager'],
    cta: 'Contactar ventas',
    ctaHref: '/contact',
    highlighted: false,
  },
];

export function PricingGrid() {
  return (
    <div className="grid md:grid-cols-3 gap-8">
      {plans.map((plan) => (
        <PricingCard
          key={plan.name}
          {...plan}
          gradientColor="blue"
          showPaymentMethods={plan.highlighted}
        />
      ))}
    </div>
  );
}
```

---

## 🎨 Variantes de Color

Elige el color que mejor se adapte a tu segmento:

### Emerald (Familias) ✅
```tsx
<PricingCard
  // ...
  gradientColor="emerald"  // Ring verde, badge verde
/>
```

### Purple (Escuelas) 🏫
```tsx
<PricingCard
  // ...
  gradientColor="purple"   // Ring púrpura, badge púrpura
/>
```

### Blue (Empresas) 💼
```tsx
<PricingCard
  // ...
  gradientColor="blue"     // Ring azul, badge azul
/>
```

### Slate (Neutral)
```tsx
<PricingCard
  // ...
  gradientColor="slate"    // Ring gris, badge gris
/>
```

---

## 🔧 Características del Componente

### ✅ Responsive
- Desktop: Grid 3 columnas con gap-8
- Tablet: Grid 2 columnas
- Mobile: 1 columna, cards apiladas

### ✅ Accessibilidad
- Semántica correcta (headings, buttons)
- Color de contraste (WCAG AA)
- Icon con check mark verde (Check icon de lucide)
- Links con href válido

### ✅ Performance
- Client component (`'use client'` directivo)
- Tipado TypeScript completo
- Props interface exportada
- Sin dependencias innecesarias

### ✅ Flexibilidad
- Props para todo (no hardcodeado)
- Colores dinámicos
- Badge opcional
- Payment methods opcional
- Highlighted state manejable

---

## 📊 Comparación: Antes vs Después

### ANTES (PricingReal.tsx sin refactor)
```
└─ PricingReal.tsx (290 líneas)
   ├─ Lógica de pricing (data)
   ├─ Lógica de grid
   ├─ Lógica de card
   └─ HTML inline
   
❌ Repetición de estilos
❌ Difícil de reutilizar
❌ Difícil de mantener
```

### DESPUÉS (Con PricingCard.tsx)
```
├─ PricingCard.tsx (130 líneas) - Reutilizable
├─ PricingReal.tsx (150 líneas) - Usa PricingCard
└─ Otros componentes pueden usar PricingCard también

✅ Lógica centralizada
✅ Fácil de reutilizar
✅ Fácil de mantener
✅ Props interface clara
```

---

## 🚀 Cómo Usar en Otros Componentes

### Ejemplo: Componente de Comparativa

```tsx
// components/sections/PricingComparison.tsx

import { PricingCard } from '@/components/ui/PricingCard';

export function PricingComparison() {
  const tiers = [
    {
      name: 'Básico',
      price: '$4.99',
      description: 'Perfecto para empezar',
      features: [
        'Hasta 2 dispositivos',
        'Soporte por email',
        'Actualizaciones automáticas',
      ],
    },
    {
      name: 'Profesional',
      price: '$14.99',
      description: 'Para profesionales',
      features: [
        'Hasta 5 dispositivos',
        'Soporte prioritario',
        'Actualizaciones automáticas',
        'API access',
      ],
    },
    {
      name: 'Enterprise',
      price: 'Custom',
      description: 'Solución personalizada',
      features: [
        'Dispositivos ilimitados',
        'Success manager dedicado',
        'API full',
        'Garantía SLA',
      ],
    },
  ];

  return (
    <section className="py-20">
      <div className="max-w-6xl mx-auto px-5">
        <h2 className="text-4xl font-bold text-center mb-16">Elige tu plan</h2>
        
        <div className="grid md:grid-cols-3 gap-8">
          {tiers.map((tier, idx) => (
            <PricingCard
              key={idx}
              name={tier.name}
              price={tier.price}
              description={tier.description}
              features={tier.features}
              cta="Seleccionar plan"
              ctaHref={`/checkout?tier=${tier.name.toLowerCase()}`}
              highlighted={idx === 1}  // Middle plan highlighted
              badge={idx === 1 ? "Recomendado" : undefined}
              gradientColor="blue"
              showPaymentMethods={true}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
```

---

## 🔄 Props Dinámicas

El componente soporta cualquier combinación de props:

```tsx
// Mínimista
<PricingCard
  name="Free"
  price="$0"
  description="Versión gratis"
  features={['Característica 1', 'Característica 2']}
  cta="Empezar"
  ctaHref="/free"
/>

// Completo
<PricingCard
  name="Premium"
  price="$99.99"
  period="/año"
  description="Solución empresarial"
  features={['Todo en Pro', 'Support 24/7', 'Implementación', 'Training']}
  cta="Contactar ventas"
  ctaHref="/contact"
  highlighted={true}
  badge="Mejor valor"
  gradientColor="purple"
  showPaymentMethods={true}
/>
```

---

## 🛠️ Mantenimiento

Si necesitas cambiar estilos de todas las tarjetas, solo edita `PricingCard.tsx`:

**Cambiar color de botón destacado:**
```tsx
// PricingCard.tsx line 50
const ctaColorMap = {
  blue: 'bg-indigo-600 text-white hover:bg-indigo-700',  // ← Aquí
  // ...
};
```

**Cambiar espaciado:**
```tsx
// PricingCard.tsx line 68
<div className={containerClass}>
  {/* Cambiar p-8 a p-6 o p-10 */}
```

**Agregar animación:**
```tsx
// PricingCard.tsx line 68
<div className={`${containerClass} animate-fade-in`}>
```

---

## ✅ Checklist

- [x] Crear `PricingCard.tsx` con props interface
- [x] Refactorizar `PricingReal.tsx` para usar `PricingCard`
- [x] Exportar PricingCardProps interface
- [x] Documentar uso
- [ ] Usar en otros componentes (future tasks)

---

## 🎯 Impacto

```
ANTES:
├─ Código repetido
├─ Difícil de cambiar estilos
└─ No reutilizable

DESPUÉS:
├─ Componente único
├─ Props claras
├─ Fácil de mantener
└─ Reutilizable en todo el proyecto

CONTRIBUCIÓN: Tarea #6 COMPLETADA ✅
Prepara el terreno para escalabilidad
```

---

## 📞 Next Steps

- [x] Task #6: PricingCard component (refactored)
- [ ] Task #7: Testing completo P1 (2h) - FINAL TASK

*PricingCard component ready: Agosto 19, 2026*
