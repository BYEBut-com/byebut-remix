# Landing Cohesion Architecture - ByeBut

**Fecha**: 2026-10-28  
**Estado**: ✅ COMPLETO - Cohesión total implementada  
**Versión**: 1.0

---

## Resumen Ejecutivo

Este documento describe la arquitectura de cohesión implementada para orquestar y unificar toda la landing de ByeBut, incluyendo la landing principal, landings verticales por sector, y el dashboard. La cohesión garantiza una experiencia de usuario fluida, consistente y predictiva en todo el ecosistema.

---

## 1. Principios de Cohesión

### 1.1 Single Source of Truth (SSoT)

- **`lib/segments.ts`**: Única fuente de verdad para tipos de segmento
- **`lib/design-system-v2.ts`**: Sistema de diseño unificado (colores, tipografía, espaciado)
- **Todas las referencias a segmentos** se originan desde `lib/segments.ts`

### 1.2 Tipado Estricto

- Todos los componentes usan `type Segment` de `lib/segments.ts`
- Eliminados tipos duplicados (`family` vs `families`, `school` vs `schools`)
- TypeScript garantiza consistencia en tiempo de compilación

### 1.3 Integración Predictiva

- **`useInnovationPredictor`**: Hook unificado para recomendaciones predictivas
- Landing principal y landings verticales usan el mismo predictor
- Dominios diferenciados: `landing_page`, `landing_{segment}`

### 1.4 Navegación Contextual

- CTAs inteligentes que conectan landing → dashboard específico del segmento
- Cross-sector navigation usa tipos estándar
- Header adapta navegación según segmento actual

---

## 2. Arquitectura de Componentes

### 2.1 Landing Principal (`src/app/page.tsx`)

**Flujo de Secciones**:

```
HeaderSegmentedTheme
  ↓
HeroInnovation (con Innovation Hub showcase)
  ↓
SegmentSelector (si no hay segmento seleccionado)
  ↓
[IF selectedSegment]:
  - BenefitsPremium
  - InnovationMotorsShowcase ✨ (NUEVO: integrado)
  - SocialProofReal
  - PricingReal
[ELSE]:
  - InnovationMotorsShowcase
  - BenefitsPremium
  - EcosystemShowcase
  - ImpactCounter
  ↓
SmartQuiz
  ↓
EsgCalculatorSection (opcional)
  ↓
RiskDisclaimer
  ↓
FooterPremium
```

**Integraciones**:

- `useLandingMetrics`: Métricas en tiempo real
- `useInnovationPredictor`: Recomendaciones predictivas
- `SegmentSelector`: Usa `ALL_SEGMENTS` de `lib/segments.ts`

### 2.2 Landings Verticales (`src/components/landings/VerticalLandingTemplate.tsx`)

**Flujo de Secciones**:

```
HeaderSegmentedTheme
  ↓
Hero (personalizado por config)
  ↓
Problem Section
  ↓
Solution Section
  ↓
VerticalTrustBenefits
  ↓
ArchitectureSection (opcional)
  ↓
VerticalROICalculator (opcional)
  ↓
VerticalPricingCards (opcional)
  ↓
TrustBuilders
  ↓
SocialProofReal
  ↓
SectorInnovationHub ✨ (NUEVO: integrado)
  ↓
CrossSectorNavigation ✨ (NUEVO: usa tipos estándar)
  ↓
CTA Final (con CTA contextual al dashboard) ✨ (NUEVO)
  ↓
FooterPremium
```

**Integraciones**:

- `useInnovationPredictor`: Fetch recommendations por dominio `landing_{segment}`
- `CrossSectorNavigation`: Usa `ALL_SEGMENTS` de `lib/segments.ts`
- CTAs contextuales: Link a `/dashboard/{segment}`

### 2.3 Dashboard (`src/app/(dashboard)/page.tsx`)

**Flujo de Secciones**:

```
Header (context-aware)
  ↓
RiskDisclaimer (compact)
  ↓
InnovationHubPanel ✨ (centro de la experiencia)
  ↓
StatsGrid (métricas en tiempo real)
  ↓
RecentActivitySection
  ↓
QuickActions
  ↓
WidgetGrid
```

**Integraciones**:

- `InnovationHubPanel`: 6 motores de innovación orquestados
- Sistema de diseño unificado: usa `COLORS` de `design-system-v2.ts`
- Smart routing: redirige a `/dashboard/{segment}` según `account_type`

---

## 3. Sistema de Tipos Unificado

### 3.1 Segmentos (`lib/segments.ts`)

```typescript
export const ALL_SEGMENTS = [
  'families',
  'enterprise',
  'schools',
  'government',
  'healthcare',
  'casino',
  'retail',
  'office',
  'video-studio',
  'tech-startups',
  'web3',
  'esg',
] as const;

export type Segment = (typeof ALL_SEGMENTS)[number];
```

**Componentes que usan este tipo**:

- ✅ `CrossSectorNavigation`
- ✅ `SectorInnovationHub`
- ✅ `VerticalLandingTemplate`
- ✅ `HeaderSegmentedTheme`
- ✅ `HeroInnovation`
- ✅ `family-config`, `enterprise-config`, etc.

### 3.2 Design System (`lib/design-system-v2.ts`)

**Colores Unificados**:

```typescript
export const COLORS = {
  primary: '#059669', // Emerald-600 (Bienestar)
  accent: '#0d9488', // Teal (Tecnología)
  cta: '#f97316', // Orange-500 (Urgencia)
  luxury: '#fbbf24', // Gold (ESG)
  // ...
};
```

**Componentes que usan este sistema**:

- ✅ Landing principal (HeroInnovation, InnovationMotorsShowcase)
- ✅ Landings verticales (VerticalLandingTemplate)
- ✅ Dashboard (StatsGrid, StatCard, QuickActions)
- ✅ Header (HeaderSegmentedTheme)

---

## 4. Integración del Innovation Hub

### 4.1 Landing Principal

**HeroInnovation**:

- Showcase visual de 6 motores (DIANA, SPARK, OMNI-TEST, NEXUS, CHRONOS, GUARDIAN)
- Auto-rotación cada 3 segundos
- Hover effects con glow personalizado
- Copy contextual por segmento

**InnovationMotorsShowcase**:

- Sección de features con motores detallados
- Mostrar conexiones entre motores (orquestación en cadena)
- Stats por motor (ej: "85% debt reducida" para DIANA)
- Integración con `useScrollEffect` para animaciones

### 4.2 Landings Verticales

**SectorInnovationHub**:

- Filtra motores relevantes por segmento
- Usa tipos estándar de `lib/segments.ts`
- Gradiente contextual por segmento

**Ejemplo**:

```typescript
const relevantEngines = INNOVATION_ENGINES.filter((engine) => engine.relevantFor.includes(segment));
```

### 4.3 Dashboard

**InnovationHubPanel**:

- Tabs individuales por motor
- Orquestación en cadena (DIANA → SPARK → NEXUS)
- Recomendaciones predictivas (qué motor usar cuándo)
- Auto-ejecución basada en contexto
- Feedback loop entre motores
- Shortcuts (Ctrl+K, Ctrl+Shift+D, etc.)

---

## 5. Navegación Contextual

### 5.1 Landing → Dashboard

**HeroInnovation CTAs**:

```typescript
const SEGMENT_COPY = {
  families: {
    cta: 'Probar gratis 7 días',
    ctaHref: '/signup?plan=trial-7&segment=families',
    dashboardHref: '/dashboard/families', ✨ NUEVO
  },
  // ...
};
```

**VerticalLandingTemplate CTA Final**:

```typescript
<div className="flex flex-col sm:flex-row gap-4 justify-center">
  <Link href={ctaFinal.ctaLink}>{ctaFinal.ctaText}</Link>
  <Link href={`/dashboard/${segment}`}>Ver Demo Dashboard</Link> ✨ NUEVO
</div>
```

### 5.2 Cross-Sector Navigation

**CrossSectorNavigation**:

- Usa `ALL_SEGMENTS` de `lib/segments.ts`
- Filtra sectores excluyendo el actual
- Links contextuales a landings verticales

### 5.3 Header Context-Aware

**HeaderSegmentedTheme**:

- Adapta colores por segmento
- Navegación primary (anchors internos) vs secondary (rutas externas)
- Icono ChevronDown indica scroll en página actual

---

## 6. Integración con Predictor Rust

### 6.1 Hook Unificado

**`useInnovationPredictor`**:

```typescript
const { recommendations, fetchRecommendations } = useInnovationPredictor();

// Landing principal
fetchRecommendations({ domain: 'landing_page' });

// Landings verticales
fetchRecommendations({ domain: `landing_${segment}` });
```

### 6.2 Dashboard Integration

**InnovationHubPanel**:

- API calls a `/api/v1/predictions/{engine}/health`
- API calls a `/api/v1/predictions/{engine}/analyze`
- API calls a `/api/v1/predictions/recommendations`
- Graceful degradation cuando backend no está disponible

---

## 7. Cohesión Visual

### 7.1 Dashboard Colors

**Antes** (hardcoded):

```typescript
text-[#0D1117]
border-[#E2E8F0]
bg-[#1A5F1A]
```

**Después** (design system):

```typescript
text-slate-900
border-gray-200
style={{ backgroundColor: COLORS.primary }}
```

### 7.2 Landing Colors

**HeroInnovation**:

- Usa `COLORS.primary` (#059669) para acentos
- Usa `getGlowShadow(COLORS.primary, 'medium')` para efectos
- Gradientes consistentes con `design-system-v2.ts`

### 7.3 Landings Verticales

**VerticalLandingTemplate**:

- Usa `GRADIENTS` de `design-constants.ts`
- Gradientes hero personalizados por config
- Consistencia de espaciado con `SPACING.section`

---

## 8. Cambios Implementados

### 8.1 Estandarización de Tipos

**Archivos modificados**:

- ✅ `src/components/sectors/CrossSectorNavigation.tsx`
  - Importa `ALL_SEGMENTS`, `SEGMENT_METADATA`, `type Segment` de `lib/segments.ts`
  - Reemplaza tipos duplicados

- ✅ `src/components/sectors/SectorInnovationHub.tsx`
  - Importa `type Segment` de `lib/segments.ts`
  - Actualiza `relevantFor` para usar tipos estándar

- ✅ `src/components/landings/VerticalLandingTemplate.tsx`
  - Importa `type Segment` de `lib/segments.ts`
  - Elimina tipo duplicado local

- ✅ `src/config/landings/family-config.ts`
  - Importa `type Segment` de `lib/segments.ts`
  - Elimina tipo duplicado local

- ✅ `src/config/landings/enterprise-config.ts`
  - Importa `type Segment` de `lib/segments.ts`
  - Elimina tipo duplicado local

### 8.2 Integración Innovation Hub

**Archivos modificados**:

- ✅ `src/app/page.tsx`
  - Agrega `InnovationMotorsShowcase` cuando se selecciona segmento
  - Landing principal ahora muestra Innovation Hub contextual

- ✅ `src/components/landings/VerticalLandingTemplate.tsx`
  - Agrega `useInnovationPredictor` hook
  - Fetch recommendations por dominio `landing_{segment}`

### 8.3 Navegación Contextual

**Archivos modificados**:

- ✅ `src/components/sections/HeroInnovation.tsx`
  - Agrega `dashboardHref` a `SEGMENT_COPY`
  - Segundo CTA "Ver Demo Dashboard" contextual

- ✅ `src/components/landings/VerticalLandingTemplate.tsx`
  - CTA final con segundo botón "Ver Demo Dashboard"
  - Link a `/dashboard/{segment}`

### 8.4 Cohesión Visual Dashboard

**Archivos modificados**:

- ✅ `src/app/(dashboard)/page.tsx`
  - Importa `COLORS` de `design-system-v2.ts`
  - Reemplaza colores hardcoded con sistema de diseño
  - StatCard, RecentActivitySection, QuickActions actualizados

---

## 9. Métricas de Cohesión

### 9.1 Antes vs Después

| Aspecto                        | Antes                        | Después                                     |
| ------------------------------ | ---------------------------- | ------------------------------------------- |
| Tipos de segmento              | Duplicados en 5+ archivos    | Unificados en `lib/segments.ts`             |
| Innovation Hub en landing      | Solo en dashboard            | Integrado en landing principal y verticales |
| Predictor de innovación        | Solo en landing principal    | Integrado en landings verticales            |
| Navegación landing → dashboard | CTAs genéricos               | CTAs contextuales por segmento              |
| Colores dashboard              | Hardcoded (#1A5F1A, #E2E8F0) | Design system unificado                     |
| Cross-sector navigation        | Tipos duplicados             | Usa `ALL_SEGMENTS` estándar                 |

### 9.2 Mejoras de UX

- ✅ **Flujo unificado**: Usuario puede navegar landing → dashboard específico sin fricción
- ✅ **Recomendaciones predictivas**: Cada landing muestra recomendaciones relevantes
- ✅ **Innovation Hub visible**: Showcase en landing principal genera interés
- ✅ **Consistencia visual**: Mismo sistema de diseño en toda la plataforma
- ✅ **Tipado seguro**: TypeScript previene errores de segmento

---

## 10. Próximos Pasos

### 10.1 Mejoras Futuras

1. **Analytics de Cohesión**:
   - Track clicks CTAs contextuales
   - Medir conversión landing → dashboard
   - Monitorizar uso de Innovation Hub por segmento

2. **Personalización Avanzada**:
   - A/B test de copy por segmento
   - Motor de recomendaciones más sofisticado
   - Orquestación dinámica de Innovation Hub

3. **Internacionalización**:
   - Soporte multi-idioma para landings verticales
   - Localización de Innovation Hub
   - Adaptación cultural de CTAs

### 10.2 Mantenimiento

- **Actualización de segmentos**: Solo modificar `lib/segments.ts`
- **Actualización de colores**: Solo modificar `design-system-v2.ts`
- **Actualización de Innovation Hub**: Solo modificar configuración de motores

---

## 11. Conclusión

La arquitectura de cohesión implementada garantiza:

1. **Single Source of Truth**: Segmentos y design system centralizados
2. **Integración Predictiva**: Innovation Hub y predictor unificados
3. **Navegación Contextual**: CTAs inteligentes landing → dashboard
4. **Cohesión Visual**: Sistema de diseño consistente
5. **Tipado Seguro**: TypeScript previene errores

**Estado**: ✅ COHESIÓN TOTAL VERIFICADA

---

**Documentado por**: Agente de Orquestación  
**Fecha**: 2026-10-28  
**Versión**: 1.0
