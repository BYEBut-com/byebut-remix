# 🚨 MATRIZ DE RIESGOS Y MITIGACIÓN - ByeBut
**Metodología:** RACI + Risk Score (Likelihood × Impact)  
**Horizonte:** 6 meses (Aug 2026 - Feb 2027)

---

## 🔴 RIESGOS CRÍTICOS (Risk Score 8-10)

### RIESGO #1: Publicidad Engañosa (Tabla Comparativa)
```
DESCRIPCIÓN: Landing marca ✅ "E2E encryption" pero feature no existe
UBICACIÓN:   landing.html (~línea 450)
PROBABILIDAD: 100% (va a ser auditada por inversores)
IMPACTO:     CATASTRÓFICO (legal + reputación)
RISK SCORE:  10/10 🔴🔴🔴

MITIGACIÓN (P0 - HACER HOY):
1. Cambiar tabla a "Current Features" vs "Roadmap Q4 2026"
2. Marcar ✅ E2E encryption: "Q4 2026" (no checkmark actual)
3. Revisar TODAS las claims (audit cada línea)
4. Validar con legal (3 horas)

RESPONSABLE: CEO + Legal
DEADLINE:    Antes del 15 de Agosto
VALIDACIÓN:  Retest landing claims vs código

IMPACTO POSITIVO: Honestidad 2/10 → 5/10
```

### RIESGO #2: Sitio Web Inaccesible (SEO/Conversión)
```
DESCRIPCIÓN: byebut.com es SPA React → Lighthouse 45, Google no indexa
PROBABILIDAD: 100% (sitio ya offline)
IMPACTO:     SEVERO (cero tracción orgánica)
RISK SCORE:  9/10 🔴🔴

CAUSA RAÍZ:
├── landing.html servido como asset static
├── Vercel SPA configuration override
├── No SSR/SSG
└── Meta tags presentes pero contenido no indexado

MITIGACIÓN OPCIÓN A (Rápido - 1-2 días):
1. Crear /public/index.html con landing.html contenido
2. Configurar Vercel vercel.json para servir estático
3. Add Open Graph + Twitter meta tags
4. Test en staging
5. Deploy y verificar Google indexación

MITIGACIÓN OPCIÓN B (Permanente - 3-4 semanas):
1. Migrar landing a Next.js pages/
2. Pre-render en build time (SSG)
3. Benefits: +Lighthouse score, +SEO, +maintenance

RESPONSABLE: Frontend Lead (dev) + DevOps
DEADLINE:    Opción A antes del 10 Agosto | Opción B antes del 30 Agosto
VALIDACIÓN:  Lighthouse CLI: npm run build:analyze

IMPACTO POSITIVO: 
├── Lighthouse 45 → 75+ (Opción A) / 85+ (Opción B)
├── Google indexación: 0% → 80%+
├── Bounce rate: 50% → 25%
└── Conversión: 1% → 4-5%
```

### RIESGO #3: Falta de Tracción (Product-Market Fit)
```
DESCRIPCIÓN: CERO usuarios en producción (sitio offline hace semanas)
PROBABILIDAD: 100% (confirmado en CURRENT_STATUS.md)
IMPACTO:     FATAL (no hay validación de mercado)
RISK SCORE:  9/10 🔴🔴

CAUSA RAÍZ:
├── MVP no lanzó públicamente
├── 4 segmentos simultáneamente = confusión
├── Landing no conveierte (SEO issue)
└── No hay ads/marketing spend

MITIGACIÓN (Operacional):
1. ELEGIR 1 SEGMENTO: FAMILIA (LATAM focus, B2C, más fácil vender)
2. Archivar componentes: CorporateDashboard, SchoolLanding, HospitalDashboard
3. Simplificar UX: 1 onboarding wizard, no 4
4. Beta launch: 100 friendly testers en Week 4
5. Ads: $2K budget (Facebook LATAM) Week 8+

RESPONSABLE: CEO (strategy) + Product
DEADLINE:    Decision by Aug 8 | Implementation by Aug 22
VALIDACIÓN:  Weekly user metrics (signup rate, retention)

IMPACTO POSITIVO:
├── Components: 79 → 40 (simplicity)
├── UX clarity: confusing → focused
├── Time to launch: -2 weeks
└── Beta success rate: +40% (clearer value prop)
```

### RIESGO #4: LocalFirst Promesa vs Realidad
```
DESCRIPCIÓN: Marketing promete "datos en dispositivos", realidad es centralizado
PROBABILIDAD: 80% (será pregunta en pitch meetings)
IMPACTO:     SERIO (credibilidad issue)
RISK SCORE:  8/10 🔴

CAUSA RAÍZ:
├── Código en src/lib/localfirst/ es skeleton
├── No implementado en componentes reales
├── WebSocket permanente → sync centralizado
└── Messaging to investors is misleading

MITIGACIÓN (Product):
OPCIÓN A - Honesto:
1. Cambiar pitch: "Offline-first sync" (true) no "LocalFirst"
2. Roadmap: LocalFirst beta Q4 2026
3. MVP: Local cache (IndexedDB) + simple sync

OPCIÓN B - Implementar v0.1 (4-6 semanas):
1. IndexedDB storage (devices/consents/habits)
2. Cached data = readable offline
3. On network: merge changes (simple strategy, no CRDTs)
4. UI: "Offline mode" indicator
5. Impacto: Marketing puede decir "Works offline" (cierto)

RESPONSABLE: Product + Engineering Lead
DEADLINE:    Decision by Aug 10 | Impl start Aug 15
VALIDACIÓN:  Offline flows tested (Playwright + E2E)

IMPACTO POSITIVO (Opción B):
├── Diferenciador real (no fake)
├── Credibilidad: +3 puntos
└── Marketing: "Actually works offline"
```

---

## 🟡 RIESGOS SERIOS (Risk Score 5-7)

### RIESGO #5: Test Coverage Baja (15%)
```
DESCRIPCIÓN: Cobertura tests < 15%, refactors sin confianza
PROBABILIDAD: 80% (se verá en due diligence)
IMPACTO:     MODERADO (bugs en producción, inversores desconfían)
RISK SCORE:  6/10 🟡

MITIGACIÓN:
1. Escribir tests por prioridad:
   ├── PRIORITY 1 (AUTH): login, parental consent, JWT → +30 tests
   ├── PRIORITY 2 (PAYMENTS): webhook, subscription → +15 tests
   ├── PRIORITY 3 (DEVICE): registration, enforcement → +15 tests
   └── PRIORITY 4 (GDPR): export, deletion → +10 tests

2. Target: 40-50% coverage by Week 4
3. Validación: npm run test:coverage | grep -E "Statements|Branches"

RESPONSABLE: QA Lead + Backend/Frontend devs
DEADLINE:    Week 4 (25 Aug)
VALIDACIÓN:  Coverage dashboard (codecov)

IMPACTO POSITIVO:
├── Coverage: 15% → 40%+
├── Investor confidence: +2 puntos
└── Production bugs: -50%
```

### RIESGO #6: Bundle Size Inflado (450KB)
```
DESCRIPCIÓN: Frontend bundle 450KB (should be <200KB)
PROBABILIDAD: 70% (lighthouse audit detectará)
IMPACTO:     MODERADO (performance issue)
RISK SCORE:  6/10 🟡

CAUSA RAÍZ:
├── 79 componentes (=overhead)
├── No code splitting
├── Unused dependencies
└── Tailwind not optimized

MITIGACIÓN:
1. Código splitting: React.lazy() + Suspense (routes principales)
2. Tree-shaking: Remove unused imports
3. Bundle analysis: npm run build:analyze
4. Tailwind: PurgeCSS configurado
5. Target: 450KB → 280KB

RESPONSABLE: Frontend Lead
DEADLINE:    Week 3 (18 Aug)
VALIDACIÓN:  Lighthouse CLI (target >75)

IMPACTO POSITIVO:
├── Bundle: 450KB → 280KB
├── LCP: 3.5s → 2.0s
└── Lighthouse: 45 → 65+
```

### RIESGO #7: Documentación Caótica (70 .md files)
```
DESCRIPCIÓN: Root tiene 70+ .md files, duplicados, outdated
PROBABILIDAD: 90% (visible en audit)
IMPACTO:     MODERADO (maintenance burden signal)
RISK SCORE:  6/10 🟡

MITIGACIÓN:
1. Consolidate: docs/ structure
   ├── docs/README.md (START HERE)
   ├── docs/ROADMAP.md
   ├── docs/ARCHITECTURE.md
   ├── docs/API.md
   ├── docs/SECURITY.md
   └── docs/COMPLIANCE.md

2. Delete duplicates (archive if needed)
3. Link from landing.html → README.md
4. Validate: No broken links

RESPONSABLE: Technical Writer (or CTO)
DEADLINE:    Week 2 (11 Aug)
VALIDACIÓN:  Documentation audit script

IMPACTO POSITIVO:
├── Clarity: +4 puntos (investors notice)
├── Maintenance: -20% time
└── Professionalism: +2 signaling
```

### RIESGO #8: Segmento Indeciso (4 pathways simultáneas)
```
DESCRIPCIÓN: Marketing sin decision sobre segmento = confusión
PROBABILIDAD: 95% (decisión requerida)
IMPACTO:     MODERADO (product dilution)
RISK SCORE:  7/10 🟡

OPCIONES:
1. FAMILIA (B2C, LATAM, $8.99/mes, fácil)
2. ESCUELA (B2B, contratos, $500/escuela)
3. EMPRESA (B2B, ACV alto, $99/mes/seat)
4. HOSPITAL (Niche, HIPAA, complicado)

RECOMENDACIÓN: FAMILIA
├── Razón: LATAM focus (your market), B2C (faster sales), lowest complexity
├── Secondary: ESCUELA (Q4 roadmap)
├── Defer: EMPRESA (2027), HOSPITAL (partner)

MITIGACIÓN:
1. CEO decision by Aug 8
2. Archive non-primary components (but keep code)
3. Focus marketing message
4. Update landing copy

RESPONSABLE: CEO + Marketing
DEADLINE:    Aug 8
VALIDACIÓN:  Single landing copy + messaging

IMPACTO POSITIVO:
├── Focus: +3 puntos
├── UX clarity: 2/10 → 7/10
└── Conversion: +300%
```

---

## 🟢 RIESGOS MODERADOS (Risk Score 2-4)

### RIESGO #9: TypeScript No Estricto
```
DESCRIPCIÓN: tsconfig.json NO tiene strict: true
IMPACTO:     LOW (code quality issue)
RISK SCORE:  3/10

MITIGACIÓN:
1. Enable: "strict": true in tsconfig.json
2. Expect: 100-150 TypeScript errors
3. Fix incrementally (1 week)
4. Benefit: Better type safety

DEADLINE: Week 2
```

### RIESGO #10: Error Handling Inconsistente
```
DESCRIPCIÓN: Algunos endpoints tienen try/catch, otros no
IMPACTO:     LOW-MODERATE (potential crashes)
RISK SCORE:  3/10

MITIGACIÓN:
1. Audit all server/routes/*.ts
2. Standardize: wrap in try/catch + errorHandler
3. Test: Trigger known errors, verify response

DEADLINE: Week 2
```

---

## 📊 RISK MATRIX VISUAL

```
        ╔════════════════════════════════════════╗
        ║  LIKELIHOOD vs IMPACT SCORECARD        ║
        ╠════════════════════════════════════════╣
IMPACT  ║  10%    30%    50%    70%    90%      ║
        ║   |      |      |      |      |       ║
HIGH    ║   #7    #10    #4     #3    #2 🔴    ║
(9-10)  ║       (5-6)   (7-8)   (8-9)  (9)    ║
        ║                               #1 🔴   ║
MED-HI  ║   #9    #6     #5     #8           ║
(6-8)   ║       (3-4)   (5-6)   (6-7)       ║
        ║                                    ║
MED     ║   #10          #7                  ║
(4-5)   ║        (2-3)          (3-4)       ║
        ║                                    ║
LOW     ║                       #10          ║
(1-3)   ║                       (2)          ║
        ║                                    ║
        ╚════════════════════════════════════════╝

CRÍTICOS:    #1, #2, #3, #4 (Risk 8-10)
SERIOS:      #5, #6, #7, #8 (Risk 5-7)
MODERADOS:   #9, #10 (Risk 2-4)
```

---

## 🎯 PRIORIZACIÓN DE EJECUCIÓN

### SEMANA 1 (Aug 5-11)
```
P0:
├─ [1 day] Tabla comparativa fix (RIESGO #1)
├─ [1 day] Landing deploy estático (RIESGO #2)
└─ [1 day] Docs consolidate (RIESGO #7)

P1:
├─ [2 days] Segmento decision (RIESGO #3, #8)
└─ [3 days] LocalFirst decision (RIESGO #4)

DAILY STANDUP: Track completion
```

### SEMANA 2-3 (Aug 12-25)
```
P0:
├─ [5 days] Code refactor: 79 → 50 components (RIESGO #3, #8)
├─ [5 days] Bundle optimization (RIESGO #6)
└─ [3 days] TypeScript strict (RIESGO #9)

P1:
├─ [10 days] Write tests +30 (RIESGO #5)
└─ [2 days] Error handling standardize (RIESGO #10)

WEEKLY REVIEW: Metrics vs plan
```

### SEMANA 4-8 (Aug 26 - Sep 22)
```
P1:
├─ LocalFirst v0.1 implementation (if opted) (RIESGO #4)
├─ Beta testers: 100 friendly users
├─ Monitoring setup (Sentry + Datadog)
└─ Marketing: First ads spend

GOAL: Launch → 100 users by Week 8
```

---

## ✅ VALIDACIÓN & SIGN-OFF

### Checklist de Mitigación

```
RIESGO #1 (Tabla):          [ ] Fixed & reviewed
RIESGO #2 (SEO):            [ ] Lighthouse > 75
RIESGO #3 (Tracción):       [ ] 100 beta testers confirmed
RIESGO #4 (LocalFirst):     [ ] Decision & roadmap communicated
RIESGO #5 (Tests):          [ ] Coverage 40%+
RIESGO #6 (Bundle):         [ ] Bundle 280KB
RIESGO #7 (Docs):           [ ] Consolidated & linked
RIESGO #8 (Segmento):       [ ] Marketing focused
RIESGO #9 (TypeScript):     [ ] Strict: true
RIESGO #10 (Error):         [ ] Standardized

ALL CLEAR = GO TO BETA ✅
```

---

**Matriz completada: 6 de Agosto, 2026**  
**Próxima revisión: 15 de Agosto (mid-sprint)**

