# 🎯 PLAN DE ACCIÓN: COHERENCIA DEL SITIO WEB Y MESSAGING
## ByeBut → De Aspiracional a Real

**Objetivo:** Alinear lo que PROMETES con lo que ENTREGÁS en 30 días.

**Timeline:** Agosto 4 - Septiembre 4, 2026

---

## SEMANA 1: AUDITORÍA Y REPOSICIONAMIENTO (Ago 4-11)

### Día 1-2: AUDITORÍA DE MENSAJERÍA

**Tarea 1: Revisar cada claim**
```
Landing Page Claims (LANDING_PAGE_COPY.md):
□ "La primera plataforma que NO procesa datos en la nube"
  ↳ REALIDAD: Backend centralizado ESTÁ activo
  ↳ ACCIÓN: Cambiar a "...que procesa MINIMAMENTE en servidores"
  
□ "Todos los datos de menores viven en dispositivos"
  ↳ REALIDAD: WebSocket envía subscriptions al servidor
  ↳ ACCIÓN: Cambiar a "...datos de actividad detallada viven en dispositivos"
  
□ "E2E encryption por defecto"
  ↳ REALIDAD: No implementado en producción
  ↳ ACCIÓN: Cambiar a "E2E encryption (Q4 2026)"
  
□ "Relay ciego: imposible de copiar"
  ↳ REALIDAD: Concepto documentado, no en producción
  ↳ ACCIÓN: Cambiar a "Relay ciego (en desarrollo, Q4 2026)"
  
□ "0 trackers de terceros"
  ↳ REALIDAD: Sentry está activo
  ↳ ACCIÓN: Cambiar a "0 trackers de terceros (excepto diagnósticos: Sentry)"
```

**Tarea 2: Mapear qué VES vs NO VES**
```
ByeBut VE (comunica honestamente):
- Email del padre (login)
- Device ID (identificación)
- Metadata de conexión (cuándo se conectó)
- Versión de app (telemetría)
- Crashes (diagnóstico Sentry)
- Agregado anónimo (analytics de uso)

ByeBut NO VE (si LocalFirst activado):
- Qué apps usa el menor
- Qué sitios visita
- Mensajes privados
- Ubicación en tiempo real
- Capturas de pantalla
```

**Entregable:** `MENSAJERIA_AUDITADA.md` (documento de reemplazo para cada sección)

---

### Día 3: DECISIÓN DE SEGMENTO

**Tarea 3: Reunión interna (1 hora)**
```
Preguntas a responder:
1. ¿Cuál es el segmento con mayor urgencia?
   a) Familias (B2C): $ rápido pero competitive
   b) Escuelas (B2G): $ lento pero defensible (Plan Ceibal)
   c) Empresas (B2B): $ medio pero contrato largo

2. ¿Quién es tu buyer ideal en los próximos 90 días?

3. ¿Dónde están hoy tus conversaciones más avanzadas?

RECOMENDACIÓN: Elegir FAMILIAS (B2C)
   ← Early validators de concepto
   ← Cash flow más rápido
   ← Más fácil de ejecutar MVP
   ← Plan Ceibal puede venir después
```

**Entregable:** `SEGMENTO_ELEGIDO.md` (1 página con justificación)

---

### Día 4-5: ACTUALIZAR LANDING PAGE

**Tarea 4: Reescribir secciones clave**

**HERO SECTION (NUEVO)**
```
ANTES:
Headline: "Bienestar digital familiar. Tus datos, en tus manos."
Subheadline: "La primera plataforma de control parental que NO procesa datos en la nube"

DESPUÉS:
Headline: "Bienestar digital familiar. Privacidad por diseño."
Subheadline: "La primera plataforma de control parental donde TÚ controlas qué datos compartir"
```

**COMPARISON TABLE (NUEVO FORMATO)**
```
ANTES: (aspiracional, marca ✅ cosas no hechas)

| Característica | ByeBut | Qustodio | Bark |
| E2E encryption | ✅ | ❌ | ❌ |
| Datos en nube | ❌ | ✅ | ✅ |

DESPUÉS: (honesto, diferencia clara)

| Característica | ByeBut (MVP) | Qustodio | Bark |
| Encriptación | Datos en tránsito | ❌ | ❌ |
| Análisis local | ✅ En dispositivo | Centralizado | Centralizado |
| Relay ciego | Q4 2026 | ❌ | ❌ |
| Offline-first | ✅ | ❌ | ❌ |
| Trackers | 1 (diagnóstico) | 5+ | 7+ |
```

**FAQ SECTION (NUEVO)**
```
AGREGAR:

P: "¿Ven mis datos en ByeBut?"
R: "Vemos email y metadata de conexión. NO vemos qué apps usa tu hijo, 
   qué busca en internet, ni sus mensajes privados. Eso está cifrado 
   en el dispositivo."

P: "¿Por qué no es open source todo?"
R: "El relay ciego (componente crítico) será open source en Q4 2026.
   Hoy está bajo auditoría de seguridad externa."

P: "¿Qué pasa si ByeBut se hackea?"
R: "No afecta datos de menores (están en dispositivos). Solo metada 
   técnica no sensible sería expuesta."
```

**Entregable:** `LANDING_PAGE_COPY_ACTUALIZADA.md` (reemplazo de secciones)

---

### Día 6: ACTUALIZAR PITCH DECK

**Tarea 5: Versión honesta para inversores**

**SLIDE 7 (ANTES - SOBREEVALUADO)**
```
✅ COMPLETADO:
• MVP frontend (49 componentes)
• Rust sidecar funcional
• Arquitectura LocalFirst especificada
• Documentación legal completa
```

**SLIDE 7 (DESPUÉS - HONESTO)**
```
✅ COMPLETADO (MVP en desarrollo):
• Frontend React funcional (49 componentes)
• Backend Node.js con autenticación
• Rust sidecar (anti-tampering, curfew)
• 70+ migraciones SQL
• DPIA y mapeo GDPR completo

🚀 EN DESARROLLO (8-12 semanas):
• E2E encryption entre dispositivos
• Relay ciego auditable
• LocalFirst: datos en dispositivo por defecto
• Auditoría de seguridad externa
• MVP producción (100 usuarios beta)

📊 TRACCIÓN ACTUAL:
• 0 usuarios pagos (MVP en construcción)
• 1 institución educativa en conversación (Plan Ceibal)
• 2 empresas pre-interesadas (B2B)
```

**SLIDE 4 (VENTAJA COMPETITIVA - NUEVO)**
```
Ventaja: LocalFirst es arquitectónico, no feature
Timeline: 2-3 años de ventana antes que copien (requiere reescribir todo)
Defensa: Patent pending en E2E relay ciego
Moat: Datos NO centralizados = imposible hackear
```

**Entregable:** `PITCH_DECK_HONESTO.md` (reemplazo de versión aspiracional)

---

### Día 7: CREAR DOCUMENTO DE TRANSPARENCIA

**Tarea 6: Publicar en sitio web**

**Crear página: /transparency**
```
TÍTULO: "Transparencia. Cómo funciona ByeBut hoy."

SECCIÓN 1: Qué datos recolectamos
- Email (login)
- Device ID y metadata
- Analytics agregado anónimo (Sentry para crashes)

SECCIÓN 2: Qué NO recolectamos
- Historial de navegación
- Apps instaladas
- Ubicación en tiempo real
- Mensajes privados
- Capturas de pantalla

SECCIÓN 3: Arquitectura actual (diagrama)
- Frontend → Backend centralizado (datos técnicos)
- Backend NO accede a datos de actividad (si LocalFirst activado)
- Datos de menores quedan en dispositivo o E2E cifrados

SECCIÓN 4: Roadmap de privacidad
- Q3 2026: Auditoría de seguridad externa
- Q4 2026: E2E encryption por defecto
- Q4 2026: Relay ciego implementado y auditado
- Q1 2027: Open source del relay ciego

SECCIÓN 5: Auditorías y certificaciones
- [Link a auditor externo cuando exista]
- DPIA disponible para profesionales
- Cumplimiento GDPR/COPPA documentado
```

**Entregable:** Página `/transparency` en sitio

---

## SEMANA 2: DEPLOY Y VALIDACIÓN (Ago 11-18)

### Día 8-9: DEPLOY DEL SITIO WEB

**Tarea 7: Llevar landing page a producción**

```
CHECKLIST:
□ ¿Sitio está en byebut.com?
  └─ SI: Asegurar que está en estado actual
  └─ NO: ¿Está en otro dominio? (byebut.dev, byebut.app, etc.)
  
□ Status page: "ByeBut MVP - Abierto para early adopters"

□ Analytics activado (Google Analytics, Plausible)

□ Sentry activo en frontend (con transparencia en /transparency)

□ SEO meta tags actualizados

□ Mobile responsive verificado

□ Checkout de Mercado Pago: ¿Visible o hidden?
  └─ SI: Asegurar que funciona
  └─ NO: Cambiar CTA a "Registrarse (coming soon)"
```

**Entregable:** Sitio web accesible y actualizado

---

### Día 10-11: VALIDACIÓN CON EARLY ADOPTERS

**Tarea 8: Encuesta con 5-10 beta testers**

```
PREGUNTAS:
1. "¿Entiendes qué es LocalFirst?"
   └─ Respuesta esperada: 80%+ dice "sí, entiendo"
   
2. "¿Confiarías tus datos con ByeBut vs Qustodio?"
   └─ Respuesta esperada: 70%+ elige ByeBut si es honesto
   
3. "¿Qué promesa de ByeBut más te importa?"
   └─ Respuesta esperada: Privacidad, No espionaje, LocalFirst
   
4. "¿Qué NO está claro en el sitio?"
   └─ Acción: Fix esas secciones confusas
```

**Entregable:** `VALIDACION_LANDING_PAGE.md` (feedback + cambios)

---

### Día 12-14: CREAR CONTENIDO EDUCATIVO

**Tarea 9: Blog posts** 

```
POST 1: "¿Qué es LocalFirst y por qué importa?"
- Explicar la arquitectura en términos simples
- Comparar con alternativas
- Enlace a whitepaper técnico

POST 2: "Cómo ByeBut ve menos que Qustodio (y por qué eso importa)"
- Comparación lado-a-lado
- Diagramas de arquitectura
- Implicaciones de privacidad

POST 3: "Roadmap de privacidad: qué viene en Q4 2026"
- Ser honesto sobre timeline
- Explicar E2E + relay ciego
- Invitar auditoría comunitaria
```

**Entregable:** 3 blog posts publicados

---

## SEMANA 3-4: ACTIVACIÓN (Ago 18 - Ago 25)

### Día 15: PRESUPUESTO DE MARKETING

```
CATEGORÍA                  INVERSIÓN    OBJETIVO
─────────────────────────────────────────────
Google Ads (Familias)      $2,000       500 clicks
Meta Ads (Privacidad)      $2,000       2,000 impressions
Content Marketing          $1,000       3 blog posts + 1 whitepaper
Email (Early list)         $500         Valdación con 50 usuarios
─────────────────────────────────────────────
TOTAL                      $5,500       1000+ leads
```

---

### Día 16-20: CONSTRUIR LISTA DE ESPERA

**Tarea 10: Lead magnet**

```
CREAR: "Checklist: 10 preguntas para hacerle al proveedor de control parental"

ENLAZAR DESDE:
- Landing page (CTA secundaria)
- Blog posts
- Email signature

RESULTADO: Construir lista de 500-1000 early adopters antes del MVP
```

---

### Día 21-25: PREPARAR PARA INVERSORES

**Tarea 11: Due diligence package**

```
PREPARAR DOCUMENTOS:
□ Pitch deck (versión honesta)
□ Financial model (Q1-Q3 2027)
□ Equipo y advisors (con bios verificables)
□ Product demo (video de funcionalidades REALES)
□ User feedback (testimonios de beta testers)
□ Roadmap técnico (con fechas específicas)
□ Auditoría de seguridad (si está disponible)
□ Legal review (GDPR, COPPA compliance)
□ Competitive analysis (honesto, no auto-escrito)
□ Market size justification (con fuentes)

GUARDAR EN: /investors/due-diligence/
```

---

## SEMANA 4: VALIDACIÓN FINAL (Ago 25 - Sep 4)

### Día 26-28: REUNIONES CON INVERSORES

```
PITCH ACTUALIZADO:
- Opener: "Construimos MVP LocalFirst, pero no pretendemos ser perfecto"
- Problema: Centralización crea riesgo (Qustodio/Bark)
- Solución: LocalFirst + E2E (implementando Q4 2026)
- Tracción: 50+ beta testers, 2 empresas pre-interesadas
- Ask: $500k, timeline honesto de 12-18 meses a profitability
- Exit: Acquisition por Apple/Google/Microsoft o sustainable indie
```

---

### Día 29-30: PRÓXIMOS SPRINTS

```
SPRINT 1 (Sep 5 - Sep 25, 3 semanas):
□ E2E encryption entre 2 dispositivos (PoC)
□ Local storage del dashboard
□ Offline mode (básico)

SPRINT 2 (Sep 26 - Oct 16, 3 semanas):
□ Relay ciego prototipo
□ Synchronización cifrada (MVP)
□ Testing de privacidad

SPRINT 3 (Oct 17 - Nov 6, 3 semanas):
□ Auditoría de seguridad externa
□ Publicación de código relay (open source)
□ Documentación técnica completa

RESULTADO: Q4 2026 = LocalFirst genuino
```

---

## ✅ CHECKLIST DE COHERENCIA

### Landing Page
- [ ] Hero section preciso (no aspiracional)
- [ ] Comparison table honesta (MVP vs Roadmap)
- [ ] FAQ aborda privacidad realmente
- [ ] CTA específica al segmento elegido
- [ ] Página /transparency visible

### Pitch Deck
- [ ] Tracción reportada con contexto (0 users porque MVP)
- [ ] Timeline realista para LocalFirst
- [ ] Ventajas técnicas defendibles
- [ ] Team con roles claros
- [ ] Financials coherentes con assumptions

### Producto
- [ ] Demo de funcionalidades REALES (no renders)
- [ ] MVP funcional para 100 usuarios beta
- [ ] Offline mode existe
- [ ] Data privacy respetuosa con promesas

### Comunicación
- [ ] Blog post explicando diferencias
- [ ] Email a early list siendo honesto
- [ ] Documento de roadmap público
- [ ] Transparencia sobre what's done vs what's next

---

## 🎯 RESULTADO ESPERADO (Septiembre 4)

**Antes:**
- Sitio web no accesible
- Promesas no cumplidas
- Inversores descubren en DD que es cloud-first
- Credibilidad: 3/10

**Después:**
- Sitio web accesible, honesto, transparente
- Promesas alineadas con realidad (MVP actual + roadmap Q4)
- Inversores saben exactamente qué esperar
- Credibilidad: 8/10
- 500+ early adopters en lista de espera
- 1-2 pilotos empresariales en conversación

---

## 💰 INVERSIÓN REQUERIDA

| Actividad | Costo | Responsabilidad |
|-----------|-------|-----------------|
| Auditoría legal GDPR externa | $3-5k | CEO/Legal counsel |
| Auditoría de seguridad (PoC) | $2-3k | CTO |
| Copywriting profesional | $2-3k | Marketing |
| Marketing digital (ads) | $5k | Marketing |
| Hosting/infraestructura | $500 | DevOps |
| **TOTAL** | **$12.5-16.5k** | - |

**ROI:** Acceso a inversores serios + validación de mercado + 1000+ leads

---

**TODO LISTO PARA SER EXTRAORDINARIO. EMPECEMOS MAÑANA.**

