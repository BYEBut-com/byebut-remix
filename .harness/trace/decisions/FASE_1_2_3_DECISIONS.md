# Decisiones Clave FASE 1-3 (ByeBut Multi-Segmento)

## FASE 1: Conceptualización

### Decisión D1.1: Multi-Segmento vs One-Size-Fits-All

**Problema**: ¿ByeBut es solo para familias o es más amplio?  
**Decisión**: **MULTI-SEGMENTO** (Familias PRIMARY, Empresas SECONDARY, Escuelas TERTIARY)  
**Razón**:

- Mercado requiere propuestas de valor distintas por segmento
- Código base único pero bifurcación UI/copy según contexto
- Revenue diversificado (familias B2C, empresas B2B, escuelas B2B educativo)

**Evidencia**: `docs/PRODUCT_VISION.md` § Segmentos de Negocio

### Decisión D1.2: ESG como Módulo Opcional

**Problema**: ¿ESG es core product o add-on?  
**Decisión**: **MÓDULO OPCIONAL** (Roadmap Q4 2026, no bloquea FASE 3)  
**Razón**:

- Diferenciador enterprise, no requisito familiar
- Implementación Rust Sidecar compleja (CO2, reportes auditables, certificación)
- Prioridad Core: bienestar digital > impacto ambiental
- Permite despliegue rápido sin esperar ESG completo

**Evidencia**: `docs/PRODUCT_VISION.md` § Carbon / ESG, § Rol exacto

---

## FASE 2: Bifurcación de Landing

### Decisión D2.1: SegmentSelector como Pivot Central

**Problema**: ¿Cómo comunicar multi-segmento sin confundir al usuario?  
**Decisión**: **SegmentSelector prominente en landing** → redirecciona a /families, /enterprise, /schools  
**Razón**:

- UX clara: usuario elige segmento primero, después ve features relevantes
- Métrica: time-to-value reducido (menos scroll, más targeted content)
- SEO: Cada página segment-específica optimizada para keywords distintas

**Evidencia**: `landing-next/src/app/page.tsx` contiene SegmentSelector component

### Decisión D2.2: Páginas Segment-Específicas (no contenido dinámico universal)

**Problema**: ¿Rutas separadas o un único HTML adaptable?  
**Decisión**: **RUTAS SEPARADAS** (/families, /enterprise, /schools) con copy y meta tags adaptados  
**Razón**:

- SEO: keywords distintas (ej: "control parental" vs "bienestar corporativo")
- UX: contexto claro, no ambigüedad
- Analytics: tracking de conversion por segment
- Escalabilidad: cada segmento puede tener landing completamente diferente si necesario

**Evidencia**: Páginas verificadas en `/landing-next/src/app/{families,enterprise,schools}`

---

## FASE 3: Dinamización de Componentes (ACTUAL - 2026-10-03)

### Decisión D3.1: Componentes Dinámicos con Props vs Templates Replicados

**Problema**: ¿Replicar código EcosystemShowcase/HeroPremium/BenefitsPremium 3 veces o usar props dinámicas?  
**Decisión**: **COMPONENTES DINÁMICOS CON PROPS** (`segment?: 'families' | 'enterprise' | 'schools' | null`)  
**Razón**:

- DRY: una sola fuente de verdad por componente
- Mantenimiento: cambios centralizados, no en 3 archivos distintos
- Type safety: unión discriminada (segment literal type)
- Performance: mismo componente reutilizado, solo props cambian

**Implementación**:

- `EcosystemShowcase`: Filtra productos por segmento, muestra categorías relevantes
- `HeroPremium`: Copy, badge, CTA dinámicos según segment
- `BenefitsPremium`: Lista de benefits varía (3 items por segmento, distintos)

**Evidencia**: Cambios en Tasks 3.1-3.3

### Decisión D3.2: Default Behavior (segment=null = Neutral Copy)

**Problema**: ¿Qué mostrar si no hay segmento seleccionado?  
**Decisión**: **COPY NEUTRAL + TOP 3 UNIVERSAL BENEFITS**  
**Razón**:

- UX: Usuario puede explorar sin committing a segmento inmediatamente
- Copy: "Tu relación con la tecnología, en equilibrio" (no targeting explícito)
- Transición clara: neutral → selecciona segmento → targeted copy
- Fallback seguro: si segment prop no pasa, sistema no rompe

**Beneficios neutrales**: Privacidad, Automatización, Impacto Ambiental

### Decisión D3.3: Reorganización de Categorías de Productos

**Problema**: Categorías estáticas ("Bienestar Digital", "Sostenibilidad") no reflejan segmentación  
**Decisión**: **NUEVAS CATEGORÍAS DINÁMICAS**:

- Familias: `['Para Familias', 'Diferenciadores']`
- Enterprise: `['Para Empresas', 'Diferenciadores']`
- Schools: `['Para Escuelas', 'Diferenciadores']`
- Null (neutral): `['Bienestar Digital', 'Sostenibilidad', 'Impacto Medible']`

**Razón**:

- Claridad: cada segmento ve productos relevantes primero
- ESG universal: "Diferenciadores" (ESG + Carbon Reporting) visible para todos
- Escalabilidad: fácil agregar categorías nuevas por segmento

**Evidencia**: `getCategoriesBySegment()` en EcosystemShowcase.tsx

### Decisión D3.4: ESG Siempre Visible (no oculto en enterprise)

**Problema**: ¿ESG solo en segment=enterprise o visible en todos?  
**Decisión**: **SIEMPRE VISIBLE** como categoría "Diferenciadores"  
**Razón**:

- Familias: Bonus opcional (pueden elegir ver CO2 del hogar)
- Escuelas: Diferenciador para cumplimiento ESG regulatorio
- Enterprise: Feature principal de venta corporativa
- Producto: ESG es capacidad, no limitación (no esconder a familias)

---

## FASE 4: Roadmap (No en FASE 3)

- [ ] Llenar `/contact` con form de enterprise avanzado + checkout integrado
- [ ] Onboarding flows segment-específicos
- [ ] Analytics de segmento en dashboard
- [ ] ESG Dashboard completo (Q4 2026)
- [ ] Device agent por segmento
- [ ] Páginas de pricing por segmento

---

## Métricas de Aceptación (Validadas en FASE 3)

✅ **COMPLETADAS**:

- [x] Componentes EcosystemShowcase, HeroPremium, BenefitsPremium aceptan `segment` prop
- [x] Copy dinámico según segmento verificado
- [x] Categorías dinámicas funcionan por segmento
- [x] ESG visible como "Diferenciadores" en todos los segmentos
- [x] Pages (/families, /enterprise, /schools) verificadas con segment-specific copy
- [x] /contact existente con segment selector integrado
- [x] SOURCE_OF_TRUTH.md actualizado con sección de producto
- [x] DECISIONS.md creado con decisiones FASES 1-3
- [x] npm run type-check: PASS (sin errores de tipos)
- [x] npm run lint: PASS (sin violations)

---

**Última actualización**: 2026-10-03  
**Owner**: Kiro (Coding Agent)  
**Status**: FASE 3 COMPLETADA  
**Siguiente**: FASE 4 - Onboarding y analytics por segmento
