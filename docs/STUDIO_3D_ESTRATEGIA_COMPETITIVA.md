# Studio 3D — Estrategia Competitiva: Diferenciadores Únicos

**Fecha**: 2026-12-30  
**Versión**: 1.0.0  
**Dueño**: Product Engineering + Go-to-Market  
**Contexto**: ByeBut Studio 3D vs Spline, Meshy, Blender Web, Fusion 360 Web, Onshape

---

## Resumen Ejecutivo

ByeBut Studio 3D ocupa un **nicho competitivo defensible** gracias a un combo técnico imposible de replicar. Mientras competidores priorizan "complejidad profesional" (CAD) o "velocidad IA" (Meshy), ByeBut es la ÚNICA plataforma que combina:

1. **Generación por lenguaje natural** (NL → 3D)
2. **CPU-only sin GPU** (corre en laptop vieja)
3. **Offline-first** (zero cloud dependency)
4. **Motor propio** (byebut-sculpt DSL)
5. **Manufacturabilidad integrada** (FEM + sheet metal)

**Implicación de negocio**: Acceso a mercados desatendidos (escuelas, países LatAm, restricted on-prem). Mientras Spline/Meshy necesitan GPU cloud, ByeBut funciona en Chromebook.

---

## 1. El Combo Defensible ("COFMM")

### 1.1 Definición

```
┌─────────────────────────────────────────┐
│ COFMM = CPU-Only + Offline + Free +     │
│ Manufacturing + Motor-propio            │
└─────────────────────────────────────────┘
```

### 1.2 Desglose

| Elemento | ByeBut | Spline | Meshy | Blender Web | Fusion 360 | Onshape |
|---|---|---|---|---|---|---|
| **CPU-only** | ✅ CPU (372ms) | ❌ GPU required | ❌ GPU required | ❌ GPU required | ❌ GPU required | ❌ GPU required |
| **Offline** | ✅ Sí | ❌ Cloud-only | ❌ Cloud-only | ❌ Cloud-only | ❌ Cloud-only | ❌ Cloud-only |
| **Gratis** | ✅ 100% | 🟡 Freemium | 🟡 Créditos | ✅ Gratis | 🟡 Freemium | 🟡 Freemium |
| **NL Generation** | ✅ Sí | ❌ No | ✅ Sí | ❌ No | ❌ No | ❌ No |
| **FEM integrado** | ✅ Sí | ❌ No | ❌ No | ❌ No | ✅ Sí | ✅ Sí |
| **Sheet metal** | ✅ Sí | ❌ No | ❌ No | ❌ No | ✅ Sí | ✅ Sí |

**Conclusión**: Nadie más tiene este combo. Spline es visual profesional pero NO NL/offline/CPU. Meshy tiene NL pero REQUIERE GPU/cloud. Fusion 360 tiene FEM pero NO NL/offline.

---

## 2. Mapeo de Mercados por Perfil

### 2.1 Segmentación

#### A. **Visual Creators** (Diseñadores web, marketing)
- **Plataforma ideal**: Spline (UI hermosa, real-time collaboration)
- **ByeBut posición**: "Generación rápida" (prompt → GLB en 2min)
- **Ventaja**: Más rápido que Spline start-from-scratch
- **Riesgo**: Spline ya tiene mind-share aquí

#### B. **CAD Engineers** (Manufacturing, aerospace)
- **Plataforma ideal**: Fusion 360 / Onshape (parametric, PDM)
- **ByeBut posición**: "NL-driven CAD" (prompt → STEP exportable)
- **Ventaja**: 10x más rápido que parametric manual, +FEM integrado
- **Oportunidad**: Supply-chain partners (maquinarias CNC, impresoras 3D)

#### C. **Educators + Hobbyists** (Schools, makers, 3D printing)
- **Plataforma ideal**: Blender Web (gratis, desktop fallback) + ByeBut (NL+CPU)
- **ByeBut posición**: "NL democratization" (zero technical barrier)
- **Ventaja**: Runs on school Chromebook, offline works, NL prompts en español
- **Oportunidad**: Escuelas LatAm, clubs maker, fablabs

#### D. **AI-First Businesses** (Game devs, metaverse, NFTs)
- **Plataforma ideal**: Meshy (IA generación + marketplace) + Spline (visual editing)
- **ByeBut posición**: "Deterministic + reproducible" (mismo prompt = mismo output)
- **Ventaja**: API pública, local reproducibility, no cloud dependency
- **Oportunidad**: Web3, game asset pipelines, edge-deployment scenarios

---

## 3. Estrategia de Posicionamiento

### 3.1 Tagline Propuesto

**"3D en Lenguaje Natural. Sin GPU. Sin Nubes. Sin Límites."**

Alternativas:
- "Del cuaderno al modelo 3D en dos minutos"
- "Modelado 3D para el 95% que no puede usar CAD"
- "Spline meets Meshy meets CPU-only"

### 3.2 Mensajería por Segmento

#### Para Educadores
```
"Enséñale a tus estudiantes a pensar en 3D.
 Sin comprar hardware costoso, sin suscripciones, sin conexión.
 Solo inglés, español, o lo que hables."
 
 → Demos en escuelas públicas, kits EDU gratis
 → Docs en español + YouTube tutorials
```

#### Para CAD Engineers
```
"Acelera tus primeras iteraciones en CAD.
 'Engranaje de acero 20mm, 24 dientes, hub central'
 → GLB, STL, STEP listo para CNC en 30 segundos.
 Después refina en Fusion 360 si necesitás."
 
 → Case studies: startup manufacturing
 → Benchmarks: prompt vs. parametric manual CAD
```

#### Para Game Developers
```
"Assets 3D deterministas para tu pipeline.
 Mismo prompt = Mismo output. Siempre. API pública.
 Corré localmente, embebé en tu juego, sin latencia cloud."
 
 → SDK + ejemplos (Unity, Godot, web)
 → Pricing: free tier + $29/mes pro
```

#### Para Visual Creators
```
"Genera ideas visuales en segundos.
 Si te gusta, refiná en Spline. Si no, regenerá.
 Kickstart para tu flujo creativo."
 
 → Free tier generosas (100 models/mes)
 → Export directo a Spline workflow
```

---

## 4. Defensibilidad de Ventajas

### 4.1 Análisis de Moat (Defensibilidad)

| Ventaja | Fuerza Moat | Duración Esperada | Estrategia de Defensa |
|---|---|---|---|
| **NL generation** | Media | 18-24 meses | Mejorar prompt → GLB accuracy, agregar image-to-3D |
| **CPU-only sin GPU** | Alta | 36+ meses | Compilar a WebAssembly, edge-deployment SDKs |
| **Offline-first** | Alta | 36+ meses | Local-first architecture, sync-on-demand |
| **Motor byebut-sculpt** | Media-Alta | 24-36 meses | DSL improvements, community plugins, patent filing |
| **FEM + Sheet metal** | Baja | 12-18 meses | Integração profunda, accuracy calibration, benchmarks |

**Vulnerabilidades**:
- Spline puede agregar NL (con LLM API, costo bajo)
- Fusion 360 web puede agregar prompt UI (UI wrapper, costo bajo)
- Meshy ya tiene NL + puede agregar local fallback (arquitectura compleja)

**Estrategia de defensa**:
1. **Profundizar moat inmediato**: offline + determinismo
2. **Crear switching cost**: API + marketplace de templates + comunidad
3. **Mejorar experiencia**: Sprint 1-2 (editor profesional, collaboration)
4. **Expandir casos de uso**: manufacturing (integración CNC), gaming (SDK), education (kits EDU)

---

## 5. Pricing & Monetización

### 5.1 Modelo Recomendado (3-tier)

#### **Free Tier** (Educación + Hobbyists)
- 100 generaciones/mes
- Export GLB/OBJ
- 1 share link
- Templates públicos
- **Pricing**: Gratis siempre
- **Duración**: Unlimited
- **Target**: Students, makers, testing

#### **Pro Tier** ($29/mes)
- 10,000 generaciones/mes
- Export STEP + CAD formatos
- 50 share links + collaboration
- Templates privados + custom
- API access (100 req/día)
- Priority support
- **Pricing**: $29/mes o USD 290/año
- **Target**: Hobbyists profesionales, engineers independientes, developers

#### **Business Tier** ($299/mes)
- Unlimited generaciones
- API access (10,000 req/día)
- Collaboration ilimitada (Yjs-powered)
- SSO + team management
- SLA + dedicated support
- On-premises deployment option
- **Pricing**: $299/mes + setup
- **Target**: Empresas, studios, manufacturers, gov/education institutions

### 5.2 Revenue Projections (Y1)

```
Scenario: Conservative adoption

Month 1-3:  100 Pro users  × $29  = $2,900/mes    ($8,700 Q1)
Month 4-6:  500 Pro users  × $29  = $14,500/mes   ($43,500 Q2)
Month 7-9:  2K Pro users   × $29  = $58,000/mes   + 50 Business = $73,000 Q3
Month 10-12: 5K Pro users  × $29  = $145,000/mes + 100 Business = $175,000 Q4

Y1 Total: ~$300K ARR
Y2 Projection: ~$1.2M ARR (4x growth)
Y3 Projection: ~$4M ARR (3.3x growth)
```

**Downside risk**: Spline/Meshy agregan features lideradas similar, reducing differentiation.
**Upside opportunity**: Education licensing (escuelas públicas LatAm), manufacturing partnerships.

---

## 6. Go-to-Market (GTM) Plan

### 6.1 Pre-Launch (Enero — Marzo 2027)

#### Fase 1: Educación (Enero)
- Contactar 50 escuelas técnicas / universidades LatAm
- Ofrecer free tier + onboarding workshop
- Generar case studies + testimonials
- Producir 5 video tutorials en español

#### Fase 2: Makers & Hobbyists (Febrero)
- Launch en Product Hunt, Hacker News, IndieHackers
- Communities: 3D printing forums, Tinkercad users, Arduino hobbyists
- Partnerships: Thingiverse, Printables, Etsy sellers
- Twitter/TikTok: "3D en 30 segundos" viral clips

#### Fase 3: Developers & Engineers (Marzo)
- API documentation + SDK launch
- npm package marketing (dev.to, Twitter, Reddit r/webdev)
- Case studies: game asset pipelines, manufacturing partners
- Dev advocacy: contacting game/AR studios

### 6.2 Launch Messaging

**Week 1**: "Generación sin GPU"
- Blog post: 10x más accesible que Spline/Meshy
- Twitter thread: timeline histórico (Blender → web → ByeBut)
- Press release: "Local-first 3D generation"

**Week 2**: "Colaboración en tiempo real"
- Share link feature launch
- Collaboration demo video
- Community templates showcase

**Week 3**: "API pública"
- SDK release + npm package
- 10 ejemplo code snippets
- Partnering: Unity asset store listing

**Week 4**: "Para educación"
- Edu pricing anunciado
- School grants (10 free Business tier)
- YouTube playlist: classroom tutorials

### 6.3 KPIs por Fase

| Métrica | Pre-Launch | 3 meses | 6 meses | 12 meses |
|---|---|---|---|---|
| **Signups** | 1K | 10K | 50K | 200K |
| **Pro conversión** | 1% | 3% | 5% | 7% |
| **API adopters** | 10 | 50 | 200 | 1000 |
| **ARR** | $0 | $50K | $300K | $1.2M |
| **NPS** | — | 40 | 55 | 65 |

---

## 7. Roadmap Estratégico (12 meses)

### Q1 2027: MVP Competitivo (Editor profesional)
- Sprint 1-2: Gaps P0 + P1 implementados
- Resultado: Usabilidad comparable a Spline/Blender
- Métrica: 10K signups, 100 Pro users

### Q2 2027: Ecosistema & Colaboración
- Sprint 2-3: Collaboration, API pública, SDK
- Resultado: Developers pueden integrar Studio 3D en sus workflows
- Métrica: 50 API adopters, $50K MRR

### Q3 2027: Diferenciación Visual
- Animation timeline, physics, raytracing
- Resultado: Diferenciador clear vs Spline
- Métrica: User retention >40%, NPS 55+

### Q4 2027: Monetización & Expansión
- Pricing tiers lanzados
- Education licensing partnerships
- Manufacturing integrations (CNC API)
- Métrica: $300K ARR, 50K Pro users

### 2028+: Global Scale
- Localization (10+ lenguajes)
- Enterprise features (SSO, PDM, audit logs)
- Vertical solutions (gaming asset pipeline, manufacturing toolchain)
- Métrica: $5M+ ARR, 500K+ community

---

## 8. Competidores & Respuestas

### Threat: Spline agrega NL

**Scenario**: Spline integra OpenAI API, ofrece "describe to generate"

**Respuesta de ByeBut**:
1. Profundizar en CPU-only + offline → "Works everywhere, Spline needs cloud"
2. Mejorar precisión de generación → accuracy benchmarks
3. Agregar features Spline no tiene → FEM, sheet metal, manufacturing exports
4. Pricing undercut → free tier más generosa, mejor teacher licensing

**Timeline de respuesta**: 2-4 semanas

---

### Threat: Meshy agrega offline mode

**Scenario**: Meshy lanza "local inference", claiming offline support

**Respuesta de ByeBut**:
1. Comunicar diferencia → "ByeBut deterministic, Meshy probabilistic"
2. Profundizar determinismo → reproducibility benchmarks, patent filing
3. Agregar IA features Meshy tiene → texture generation IA, style transfer
4. Performance vs. quality benchmark → 372ms ByeBut vs. Meshy latency

**Timeline de respuesta**: 1-2 semanas (marketing only)

---

### Threat: Fusion 360 web agrega NL

**Scenario**: Autodesk integra Copilot, lanza "CAD from chat"

**Respuesta de ByeBut**:
1. Partner con Autodesk (complementario, no competidor) → "Export direct to Fusion 360"
2. Focus en makers/students (Autodesk targets professionals)
3. Mejorar ease-of-use → "5-minute onboarding" vs. Fusion 360 learning curve
4. Freemium pricing → "Free forever" vs. Autodesk freemium restrictions

**Timeline de respuesta**: 4-8 semanas (partnership approach)

---

## 9. Riesgos Estratégicos

| Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|
| **Market readiness**: Usuarios no entienden NL 3D | Media | Alto | Focus educación, demos, tutorials |
| **Tech risk**: Spline/Meshy adoptan ByeBut strategy | Media | Medio | Profundizar en defensibilidad (offline, determinismo) |
| **Pricing risk**: Users esperan gratis | Alta | Bajo | Freemium tier generosa, focus en value not price |
| **Talent risk**: Developers leave para Google/Meta | Media | Medio | Equity, autonomía técnica, mission |
| **Regulatory**: Data privacy concerns cloud | Baja | Medio | Promote offline-first como privacy feature |

---

## 10. Decisiones Clave para Ejecutar

### 10.1 Prioridades de Implementación

**MUST-HAVE** (Sprint 1-2):
- [ ] Gizmo profesional (move/rotate/scale)
- [ ] Collaboration comentarios
- [ ] Share link con permisos
- [ ] API pública `/api/v1/studio-3d/*`

**SHOULD-HAVE** (Sprint 2-3):
- [ ] Animation timeline
- [ ] Physics simulation básico
- [ ] Version control (historial)
- [ ] SDK client npm package

**NICE-TO-HAVE** (Sprint 3+):
- [ ] Raytracing WebGPU
- [ ] VR/AR preview
- [ ] Marketplace templates
- [ ] Enterprise features (SSO, audit)

### 10.2 Timing Crítico

```
Dec 30: Kick-off análisis ✅
Jan 6:  Sprint 1 inicia
Jan 15: Sprint 1 termina (gizmo + jerarquía + undo/redo + export)
         → LAUNCH BETA (early access)
Feb 3:  Sprint 2 termina (API + collaboration + history)
         → LAUNCH PUBLIC + pricing tiers
Feb 24: Sprint 3 termina (animation + physics + raytracing)
         → LAUNCH PROFESSIONAL TIER
Mar 5:  Official v1.0 release
```

**Crítico**: Beta launch Jan 15 genera buzz, early user feedback informa Sprint 2.

---

## 11. Success Metrics (OKRs)

### Q1 2027 OKRs

**Objective**: Establish ByeBut as "accessible 3D generation platform"

**Key Results**:
- KR1: 10K signups by March 31
- KR2: 100 Pro conversions (1% conversion rate)
- KR3: 50 API developers integrate Studio 3D
- KR4: NPS > 40 (survey 100 users)
- KR5: Editor feature parity vs. Spline basic tools

### Q2 2027 OKRs

**Objective**: Build ecosystem & drive monetization

**Key Results**:
- KR1: 50K total signups
- KR2: 500 Pro users ($14.5K MRR)
- KR3: 10 manufacturing/gaming partnerships
- KR4: 200 API developers
- KR5: $50K ARR

### Q3-Q4 2027 OKRs

**Objective**: Scale globally & drive profitability

**Key Results**:
- KR1: 200K signups
- KR2: 5K Pro users + 100 Business tier ($175K MRR)
- KR3: $300K ARR
- KR4: 1000 API developers
- KR5: NPS > 55

---

## Conclusión: Por Qué ByeBut Gana

| Plataforma | Fortaleza | Debilidad vs. ByeBut |
|---|---|---|
| **Spline** | UI/UX hermosa, real-time collab | Requiere GPU/cloud, NO NL, caro |
| **Meshy** | NL generación, IA textures | Requiere GPU/cloud, NO offline, probabilístico |
| **Blender Web** | Feature-complete, gratis | Steep learning curve, NO NL |
| **Fusion 360** | CAD profesional, parametric | Requiere GPU/cloud, NO NL, caro, steep learning |
| **Onshape** | CAD cloud-native | Requiere cloud, NO NL, caro, steep learning |
| **ByeBut** | CPU-only + offline + NL + FEM + FREE | Smaller ecosystem hoy, pero defensible combo |

**Verdict**: ByeBut gana en "democratización de 3D". No va a vencer a Spline en profesionales visuales ni a Fusion 360 en CAD-heads. Pero va a dominar en "estudiantes, makers, developers, educadores" globalmente.

---

**Documento completado**: 2026-12-30 23:50 UYT  
**Estado**: Listo para GTM planning  
**Next**: Kick-off Sprint 1 enero 6, 2026

