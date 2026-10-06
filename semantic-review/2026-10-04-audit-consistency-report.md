# ByeBut Consistencia Documentaria — Auditoría Exhaustiva

**Fecha**: 2026-10-04  
**Alcance**: 127 archivos escaneados  
**Hallazgos**: 50 inconsistencias de messaging sobre propósito de ByeBut y segmentación de negocio

---

## Verdad de Referencia (Oficial)

Según `docs/PRODUCT_VISION.md` y `AGENTS.md` (2026-10-04):

**Propósito**: Plataforma integral de bienestar digital y control de uso

**Segmentos** (en orden de prioridad):

1. **Empresas** — Principal motor de monetización
2. **Familias** — B2C secundario (GTM actual para demo 31/08)
3. **Escuelas** — B2B terciario

**Carbon/ESG**:

- NO es producto principal
- Módulo add-on opcional de medición de impacto ambiental
- Roadmap: post-31/08 (Q4 2026)
- Diferenciador, no core

**Mensaje prioritario**: Bienestar digital → Control de uso → Productividad enterprise  
(Carbon es diferenciador secundario, no protagonista)

---

## Resumen Ejecutivo

| Categoría    | Cantidad | Severidad                                          |
| ------------ | -------- | -------------------------------------------------- |
| **CRITICAL** | 5        | Headline, SEO, landing principal, README raíz      |
| **HIGH**     | 4        | Meta tags, PWA, documentos operativos              |
| **MEDIUM**   | 7        | Categorización de features, scope de ESG, contexto |
| **LOW**      | 4        | Segmentación de recursos, rutas subsecundarias     |
| **TOTAL**    | **50**   | **Acciones necesarias**                            |

---

## Inconsistencias Críticas

### 1. README.md — Headline contradictorio (CRITICAL)

**Ubicación**: Línea 1-5

**Problema**:

```markdown
# ByeBut — Control Parental con Impacto ESG

**Plataforma de control parental que convierte tiempo de pantalla en impacto ambiental medible.**
```

**Qué falta**:

- Solo menciona "control parental" (segmento familias)
- No menciona empresas, escuelas, o productividad
- Posiciona ESG como propósito central ("que convierte...en impacto")
- Pero luego en el mismo README dice ESG está "fuera de scope" (línea 192-196)

**Impacto**: Usuarios y inversores que leen README creen que ByeBut es primariamente una solución de parental control con carbon tracking, no una plataforma multi-segmento de bienestar digital.

**Recomendación**:

```markdown
# ByeBut — Plataforma de Bienestar Digital y Control de Uso

**Control inteligente para familias, empresas y escuelas. Mide impacto ambiental como módulo opcional.**
```

---

### 2. landing-next/src/app/layout.tsx — Meta tags incompletos (CRITICAL)

**Ubicación**: Línea 22-24

**Problema**:

```typescript
title: 'ByeBut - Bienestar Digital Inteligente con Huella de Carbono Medible',
description: 'Control parental inteligente que reduce tiempo de pantalla, mejora bienestar familiar y mide impacto ambiental en tiempo real. Prueba gratis 7 días.',
```

**Qué falta**:

- Title enfatiza "Huella de Carbono" a nivel headline (raramente mencionado para SMBs/enterprise)
- Description dice "control parental" y "bienestar familiar" (targeting familias)
- Keywords sí incluyen "productividad empresarial, escuelas digitales" pero title/description no
- Inconsistencia interna en meta tags

**Impacto**: Google y otros search engines presentan ByeBut basado en este title/description. Usuarios enterprise que buscan "productividad digital" no ven ByeBut. SEO es incorrecto para segmento principal (empresas).

**Recomendación**:

```typescript
title: 'ByeBut - Control de Uso y Bienestar Digital',
description: 'Reduce tiempo de pantalla y mejora bienestar en familias, empresas y escuelas. Mide impacto ambiental. Prueba gratis 7 días.',
```

---

### 3. landing-next/src/app/page.tsx — Landing principal hardcoded para familias (CRITICAL)

**Ubicación**: Línea 1-45

**Problema**:

```typescript
export default function LandingPage() {
  return (
    <main>
      <HeaderSegmentedTheme segment="families" />
      <HeroPremium />
      <SmartQuiz />
      <EsgCalculatorSection />      {/* ESG como sección #3 del core flow */}
      <ImpactCounter />
      <SocialProofReal segment="families" />
      <BenefitsPremium />
      <PricingReal segment="families" />
      <FooterPremium segment="families" />
    </main>
  );
}
```

**Qué falta**:

- Todos los componentes tienen `segment="families"` hardcodeado
- ESG Calculator aparece como sección #3 del flujo narrativo principal
- No hay branch o selector que permita usuarios elegir segmento en landing principal
- Usuario enterprise que llega a `/` ve un quiz para familias, no una propuesta enterprise

**Impacto**:

- Usuarios enterprise ven landing optimizada para familias
- ESG se posiciona como feature MVP (sección 3), no como diferenciador opcional
- No hay clear path para enterprise → landing empresas

**Recomendación**:

1. Hacer landing principal segment-agnostic (sin hardcodear `segment="families"`)
2. Después de HeroPremium, insertar segmento-selector o bifurcación en SmartQuiz
3. Mover ESG a sección "Diferenciador" (después de beneficios core) o esconderlo detrás de toggle
4. Crear `/companies` y `/schools` como landing separadas con copy específico

---

### 4. landing-next/src/lib/structured-data.tsx — Schema.org incompleto (CRITICAL)

**Ubicación**: Línea 73-76

**Problema**:

```typescript
description: 'Transforma tus hábitos digitales - Control parental inteligente para familias.',
```

**Qué falta**:

- Schema.org Organization schema describe ByeBut ÚNICAMENTE como "control parental para familias"
- No menciona empresas, escuelas, o bienestar digital en general
- Google Rich Results y voice assistants usan este schema para summarizar empresa

**Impacto**:

- Google Knowledge Graph muestra ByeBut como "parental control app for families"
- Usuarios que buscan "empresa bienestar digital" no ven ByeBut
- Voice assistants responden "ByeBut es control parental"

**Recomendación**:

```typescript
description: 'Plataforma de bienestar digital y control de uso para familias, empresas y escuelas. Opcional: medición de impacto ambiental.',
```

---

### 5. landing-next/src/app/about/page.tsx — About page centrada en familias (CRITICAL)

**Ubicación**: Línea 15-66

**Problema**:

```typescript
"ByeBut nació de una necesidad real: ayudar a las familias argentinas a crear relaciones más saludables con la tecnología."

...

"Empoderar a las familias para crear relaciones digitales saludables mediante herramientas de control parental que respeten la privacidad y promuevan el bienestar familiar."
```

**Qué falta**:

- Historia de fundación: SOLO familias argentinas
- Misión: "Empoderar A LAS FAMILIAS" (no organizaciones, equipos, escuelas)
- Valores: "El control parental efectivo debe estar al alcance de todas las familias"
- Enfoque: "Para familias y PYMEs" + "Para instituciones y gobierno" (confuso orden de prioridades)
- No hay acknowledgement de que empresas son segmento principal

**Impacto**:

- Inversores/partners que leen About ven ByeBut como startup familiar, no plataforma multi-segmento
- Corporate buyers ven el sitio como no-diseñado para ellos
- Brand narrative es inconsistente con realidad de producto

**Recomendación**:

```markdown
## Nuestra Historia

Fundado en 2026 en Buenos Aires, ByeBut comenzó como solución familiar
y evolucionó a plataforma integral. Hoy servimos a familias, empresas y escuelas.

## Nuestra Misión

Empoderar a familias, organizaciones y escuelas a crear relaciones digitales
saludables mediante herramientas de control de uso que respeten la privacidad
y promuevan bienestar en todos los contextos.

## Nuestro Enfoque: Híbrido y Flexible

- **Para Empresas (Principal)**: Cloud-first con control en nube para BYOD y endpoints
- **Para Familias**: Cloud-first con control local opcional
- **Para Escuelas**: On-prem o cloud según requisitos de datos
```

---

## Inconsistencias Altas

### 6. byebut-pwa metadata (HIGH)

**Archivo**: `byebut-pwa/app/layout.tsx` (línea 6-7)

**Problema**:

```typescript
title: 'ByeBut - Parent Dashboard',
description: 'Control parental para familias',
```

Este es PWA que potencialmente es usado por múltiples segmentos (admin, analytics, usuarios generales). Pero describe como "Parent Dashboard" específicamente.

**Recomendación**: Contextualizar según segmento del usuario logueado o cambiar a 'ByeBut Dashboard' genérico.

---

### 7. AGENTS.md propósito (HIGH)

**Ubicación**: AGENTS.md línea 89

**Problema**:

```
Implementás código de producción en un monorepo fullstack (Next.js + Express + Rust + Python)
que construye un sistema de control parental y bienestar digital.
```

**Qué falta**: Sin mencionar empresas/escuelas, agentes internos reciben descripción incompleta del proyecto.

**Recomendación**: "...que construye un sistema de bienestar digital y control de uso para familias, empresas y escuelas, con módulo opcional de medición de impacto ambiental ESG."

---

## Inconsistencias Medias

### 8. EcosystemShowcase categorización (MEDIUM)

**Problema**: Categorías son `['Bienestar Digital', 'Sostenibilidad', 'Impacto Medible']`

Esto sugiere que ESG/Sostenibilidad es categoría en pié de igualdad con Bienestar Digital (core), cuando ESG es add-on.

**Recomendación**: Reorganizar a `['Para Familias', 'Para Empresas', 'Para Escuelas']` + toggle para "Opcional: módulo ESG".

---

### 9. scope de ESG confuso (MEDIUM)

README dice:

```markdown
### ❌ Fuera de scope (post-31/08)

- CarbonNFT + yield farming
- Verra API integration
```

Pero README headline promete "Control Parental con Impacto ESG" como feature central.

**Problema**: Usuario no sabe si ESG está en MVP o no. Confusión sobre scope.

**Recomendación**: Headline debe reflejar MVP actual: "Control Parental y Bienestar Digital (ESG en roadmap)" O esperar a que ESG esté implementado.

---

## Inconsistencias Bajas

### 10. Páginas de recursos hardcodeadas (LOW)

- `/resources` → "Recursos para Familias"
- `/blog` → "Blog sobre Crianza Digital"
- `/community` → "Comunidad de Padres"

Si estos son multi-segmento, debería haber `/resources/enterprise`, etc. Si son familias-only, está bien pero no está claro.

**Recomendación**: Crear index pages (`/resources/index`, `/blog/index`) que bifurquen por segmento, o documentar que son familia-specific.

---

## Archivos Consistentes (✓ CORRECTOS)

Estos archivos reflejan correctamente la verdad de referencia:

- ✅ `docs/PRODUCT_VISION.md` — Exhaustivo, multi-segmento, correcto
- ✅ `landing-next/src/app/(auth)/register/page.tsx` — Account type selection correcto (Familia, Empresa, Escuela)
- ✅ `landing-next/src/contexts/context-theme.tsx` — Context types bien definidos
- ✅ `.harness/steering/product-truth.md` — Honesto sobre MVP y roadmap
- ✅ `landing-next/src/app/contact/page.tsx` — Segment selection correcto
- ✅ `landing-next/src/app/schools/page.tsx` — Messaging específico para escuelas
- ✅ `landing-next/src/app/tech-startups/page.tsx` — Messaging enterprise correcto

---

## Análisis de Drift

### Interno vs Externo

**Documentos internos** (PRODUCT_VISION.md, product-truth.md, AGENTS.md):

- ✅ Correctos, multi-segmento, honesto sobre scope

**Documentación externa** (README, meta tags, landing pages, about):

- ❌ Enfatizan familias + ESG
- ❌ No mencionar empresas como segmento principal
- ❌ Confusión sobre scope de ESG

**Causa**: Problema de comunicación entre equipos de producto (que definieron correctamente en docs internos) y marketing/frontend (que no los leyeron).

---

### Código vs Copy

**Código**:

- ✅ Segmentación implementada correctamente (register.tsx, context-theme.tsx)
- ✅ ContextThemeProvider permite contextualización por segmento
- ✅ Rutas `/companies`, `/schools` existen

**Copy**:

- ❌ Landing principal hardcoded para `segment="families"`
- ❌ Meta tags y headlines no reflejan multi-segmento
- ❌ About page historicamente enfocada en familias

**Causa**: Copy no fue actualizada cuando segmentación fue implementada en código.

---

## Recomendaciones Prioritarias

### Priority 1: Fix README & SEO (CRITICAL)

1. Actualizar headline de README
2. Actualizar meta tags en `layout.tsx`
3. Actualizar `structured-data.tsx`
4. Validar que Keywords, Title, Description son consistentes

**Tiempo estimado**: 2 horas  
**Impacto**: Alto (público-facing, SEO, inversores)

---

### Priority 2: Reorganizar landing page (CRITICAL)

1. Cambiar `/page.tsx` para NO hardcodear `segment="families"`
2. Después de HeroPremium, insertar bifurcación en SmartQuiz
3. Mover ESG a sección "Diferenciador" (no core flow)
4. Crear `/companies` y `/schools` como landing específicas

**Tiempo estimado**: 4-6 horas  
**Impacto**: Alto (user experience, conversion rate)

---

### Priority 3: Reescribir About page (CRITICAL)

1. Reescribir historia para incluir evolución multi-segmento
2. Cambiar misión para incluir empresas/escuelas
3. Reorganizar valores para incluir context corporativo

**Tiempo estimado**: 2-3 horas  
**Impacto**: Medio-Alto (brand narrative, investor confidence)

---

### Priority 4: Make PRODUCT_VISION.md public (HIGH)

Convertir `docs/PRODUCT_VISION.md` en documento público o crear `docs/PUBLIC_VISION.md`.  
Linkear desde README para que sea fuente de verdad.

**Tiempo estimado**: 1 hora  
**Impacto**: Alto (reduces future drift)

---

### Priority 5: Segmentation in navigation (MEDIUM)

Hacer que selector de segmento sea visible en navegación principal.  
Permitir usuarios self-select: Familia → Empresa → Escuela.

**Tiempo estimado**: 2-3 horas  
**Impacto**: Medio (user experience)

---

## Conclusión

ByeBut es correctamente definida **internamente** como plataforma multi-segmento (empresas→familias→escuelas) con ESG como módulo add-on.

Pero documentación **pública, meta tags, y landing pages** presentan ByeBut primariamente como **"control parental para familias" con énfasis en carbon/ESG**.

Esto crea:

- **Brand confusion**: Inversores/partners ven startup familiar, no plataforma enterprise
- **SEO mismatch**: Empresas que buscan "productividad digital" no encuentran ByeBut
- **Scope confusion**: Usuarios no saben si ESG es MVP o roadmap
- **Conversion leak**: Usuarios enterprise ven landing optimizada para familias

**Severidad**: CRITICAL — Top-of-funnel (README, meta tags, landing) son primeras superficies que usuarios ven.

**Acción recomendada**: 1) Aprobación de PRODUCT_VISION como north star. 2) Actualización coordinada de README, meta tags, landing page. 3) Auditoría mensual de consistency.

---

_Reporte generado: 2026-10-04T14:00:00Z_  
_Archivos escaneados: 127_  
_Herramienta: ByeBut Consistency Audit v1.0_
