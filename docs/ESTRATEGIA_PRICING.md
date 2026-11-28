# Estrategia de Pricing Unificada: ByeBut Familia, Empresas & Escuelas

> ⚠️ **SUPERSEDED (2026-11-29)**: documento histórico/aspiracional. Los precios
> vigentes y cobrables viven en `packages/pricing/src/constants.ts` (SSOT) —
> ej. family premium es **$9.99/mes**, no $4.99 como propone este doc. Para
> decisiones de pricing/veredictos ver `docs/PRICING_TENANCY_STRATEGY.md`.

## Resumen Ejecutivo

**Objetivo**: Pricing transparente, sin fricción, que comunique valor claramente a cada segmento sin confundir comparativas.

**Principios**:

1. ✅ **Transparencia Total**: Sin costos ocultos, sin sorpresas
2. ✅ **Valor Claro**: Cada tier tiene diferenciador obvio
3. ✅ **Accesibilidad**: Planes gratuitos para empezar sin fricción
4. ✅ **Trust**: Garantías y períodos de prueba generosos
5. ✅ **Comparabilidad**: Fácil ver "qué me llevo por mi dinero"

---

## 1. ESTRUCTURA POR SEGMENTO

### FAMILIA (Freemium + Premium)

````┌─────────────────────────────────────────────────────────────┐
│ GRATUITO ($0)           │ PREMIUM ($4.99/mes)             │
├─────────────────────────────────────────────────────────────┤
│ • Hasta 2 dispositivos  │ • Dispositivos ilimitados        │
│ • Tablero básico        │ • Asistente IA de crianza        │
│ • Pacto familiar básico  │ • Desafíos premium ilimitados    │
│ • Reportes semanales    │ • Reportes PDF/Excel            │
│ • Para siempre          │ • Alertas de uso excesivo        │
│                         │ • Talleres mensales con expertos │
│                         │ • 14 días gratis (sin tarjeta)   │
└─────────────────────────────────────────────────────────────┘

```text
**Psicología**:

- Free tier permite **probar sin riesgo** → baja fricción
- Premium **justificado** por IA + features familiares
- Precio bajo ($4.99) = **"café al mes"** framing
- 14 días gratis = **"Sin compromisos"** messaging

**Métricas de Conversión Esperadas**:

- Free → Premium: 5-8% (conversión típica)
- Churn: <5% (familia está comprometida)

---

### EMPRESAS (Escalable + Custom)

```┌────────────────────────────────────────────────────────────────┐
│ PROFESIONAL ($12/emp)  │ CORPORATIVO (custom)                │
├────────────────────────────────────────────────────────────────┤
│ Equipos 10-100         │ Equipos 100+                        │
│ • Panel bienestar      │ • Todo Profesional +                │
│ • Salud digital team   │ • API + integraciones              │
│ • Reportes auto        │ • 99.9% SLA garantizado            │
│ • Atención prioritaria │ • Account manager dedicado         │
│ • Integración SSO      │ • Capacitaciones trimestrales      │
│ • Desde $120/mes       │ • Multi-país + white-label        │
│                        │ • Precio negociable                 │
└────────────────────────────────────────────────────────────────┘

```text
**Psicología**:

- "Por colaborador" metric = **comprable** vs. competidores
- Profesional = **caja de entrada** → low-touch sales
- Corporativo = **contactar ventas** → high-touch, relación
- ROI garantizado = **sin riesgo** para decisor

**Métricas de Conversión Esperadas**:

- Profesional trials: 30-40%
- Trial → paid: 60-70%
- CAC payback: <6 meses (gracias a ARR)

---

### ESCUELAS (Piloto + Institucional + On-Premise)

```┌────────────────────────────────────────────────────────────────┐
│ PILOTO (Gratis)     │ INSTITUCIONAL ($2/año)    │ ON-PREMISE │
├────────────────────────────────────────────────────────────────┤
│ 60 días · 30 alumnos│ 100+ alumnos              │ Custom     │
│ • Panel docente     │ • Dispositivos ilimitados │ • Todo +   │
│ • Reportes PDF      │ • Panel director          │ • Servidores│
│ • Soporte email     │ • Reportes ministerio     │ • API      │
│ • Prueba sin tarjeta│ • Chat familia            │ • 99.9%SLA │
│ • Sin tiempo límite  │ • Bullying alerts         │ • Soporte  │
│                     │ • Soporte 24/7            │ • Brand WL │
│                     │ • ~200-600 USD/año        │ • Negociable│
└────────────────────────────────────────────────────────────────┘

```text
**Psicología**:

- Free pilot = **zero-risk** decision
- "No requiere presupuesto inmediato" = acuerdo con ministerio
- Institucional = **bulk pricing** (100 alumnos = <$2/año = ridículamente barato)
- On-Premise = **for data-sensitive** institutions

**Métricas de Conversión Esperadas**:

- Pilot → Institutional: 40-50% (después de 60 días convincentes)
- Churn: <3% (escuelas mantienen suscripciones)
- Expansion: +15-20% anuales (nuevos colegios en red)

---

## 2. DIFERENCIADORES POR TIER

### Matriz de Características

```CARACTERÍSTICA          FAMILIA-FREE  FAMILIA-PRE  CORP-PRO  CORP-ENT  SCHOOL-P  SCHOOL-I  SCHOOL-OP
─────────────────────────────────────────────────────────────────────────────────────────────────
Dispositivos                2           ilimitados  unlimited ilimitados   30      ilimitados ilimitados
Panel Analítico             ✓             ✓✓        ✓✓✓      ✓✓✓        ✓         ✓✓✓       ✓✓✓
Reportes Personalizados     -             ✓          ✓        ✓✓        -         ✓         ✓
API Access                  -             -          -         ✓         -         -         ✓
Integraciones               -             -          ✓         ✓✓        -         ✓         ✓✓
Soporte Prioritario         -             -          ✓         ✓         -         ✓         ✓
Soporte 24/7                -             -          -         ✓         -         ✓         ✓
Marca Blanca                -             -          -         ✓         -         -         ✓
SLA Garantizado             -             -          -         99.9%     -         -         99.9%
Capacitación Presencial     -             -          -         ✓         -         -         ✓

```text
**Regla**: Si un feature está en Tier N, está también en Tier N+1.

---

## 3. ESTRATEGIA DE CONVERSIÓN

### Familia: Freemium Funnel

```VISITANTE
    ↓
[PROBAR GRATIS] ← Hero CTA (rojo/bold)
    ↓
Crear cuenta (email)
    ↓
[DAY 1-7]
Configurar pacto familiar
Primeros logros
    ↓
[DAY 7-14]
[UPGRADE PROMPT] ← "Desbloquea Desafíos Premium"
14% upgrade rate esperado
    ↓
[DAY 14]
[RETRY CTA] ← "¡Casi se te acaba la prueba!"
2-3% additional conversions
    ↓
✓ Paid Subscriber (5-8% total conversion)

```text
**Key Insight**: No vender premium, sino **mostrar valor que falta en free tier**.

---

### Empresas: Enterprise Sales Funnel

```VISITOR
    ↓
[VER ROI CALCULATOR]
Input: team size, current burnout estimate
Output: "Ahorrarías $X/año"
    ↓
[SOLICITAR DEMO]
Sales team contacta en 24h
    ↓
[DEMO CALL] (30 min)
Mostrar: Analytics, integración, ROI
    ↓
[TRIAL] (30 días)
Full access a Profesional plan
    ↓
[MID-TRIAL CHECK-IN]
"¿Preguntas? Estamos aquí"
    ↓
✓ Conversion to Profesional (60-70% de trials)
    ↓
[3 MONTHS LATER]
Account manager propone upgrade a Corporativo

```text
**Key Insight**: Venta consultiva, no self-serve. ROI es la conversación.

---

### Escuelas: Piloto → Institucional

```DIRECTOR/TIC
    ↓
[SOLICITAR PILOTO]
    ↓
[60 DAYS]
Observar cambios de comportamiento en alumnos
Generar reporte para junta directiva
    ↓
[MID-PILOT]
Enviar: "Aquí ves el impacto. ¿Qué dicen los padres?"
    ↓
[END OF PILOT]
[UPGRADE OFFER]
"Plan Institucional: $2/año. Inversión: $600 (100 alumnos)"
"Ofrece: Dashboard de director + Reportes para ministerio"
    ↓
✓ Conversion to Institutional (40-50% de pilotos)

```text
**Key Insight**: El piloto gratuito **vende el producto**. Solo necesita admin convertir.

---

## 4. PSICOLOGÍA DETRÁS DE CADA PRECIO

### $4.99/mes (Familia Premium)

- **Por qué**: Típico de "apps pequeñas" (Spotify = $12.99)
- **Framing**: "Un café + croissant al mes"
- **Táctica**: Facturación anual ($59.88) pero mostrar mensual
- **Garantía**: 14 días gratis, sin tarjeta

### $12/emp/mes (Corporate Professional)

- **Por qué**: Bajo vs. competencia, accesible para pymes
- **Framing**: "Menos que 1 hora de salario promedio"
- **Táctica**: Mostrar "Mínimo 10 empleados" = ~$120/mes
- **Garantía**: 30 días trial, ROI garantizado

### $2/alumno/año (School Institutional)

- **Por qué**: Ridículamente barato, sin fricción presupuestaria
- **Framing**: "Menos de una fotocopia por alumno al año"
- **Táctica**: Calcular: "100 alumnos = $200/año" (insistir en total, no unitario)
- **Garantía**: Gratis piloto de 60 días

---

## 5. OBJECTIONS & OVERCOMING

### "¿Por qué tan caro?"

**Familia**:

- "No es caro. Es $4.99/mes. Compara: Spotify $13, Netflix $16. ByeBut = tu familia."

**Empresas**:

- "No costo, es inversión. $12/empleado × 50 emplleados × 12 = $7,200/año. Ahorras $X en rotación."

**Escuelas**:

- "$2/año es gratis. Piloto es 60 días sin costar nada."

### "¿Puedo cambiar de plan?"

**Respuesta**: "Sí, en cualquier momento. No hay compromiso."

### "¿Incluye soporte?"

**Familia**: "Email ilimitado, chat en premium."
**Empresas**: "Chat prioritario, account manager en Corporativo."
**Escuelas**: "Email gratis, 24/7 en Institucional+."

---

## 6. MÉTRICAS CLAVE A MONITOREAR

### Familia

- Free sign-ups/día
- Free → Premium conversion rate (meta: 5-8%)
- Churn rate premium (meta: <5%)
- LTV (3+ años = $180+)

### Empresas

- Trial sign-ups/mes
- Trial → Paid conversion (meta: 60-70%)
- Avg. deal size (meta: $5k-20k ARR)
- Expansion rate (meta: 20%+ anuales)

### Escuelas

- Pilot sign-ups/mes
- Pilot → Institutional (meta: 40-50%)
- Churn (meta: <3%)
- Multi-school adoption (meta: +15% anuales)

---

## 7. LANDING PAGE COPY PATTERNS

### Hero CTA Variation

**Familia**: "Probar Gratis Ahora" (green, warm)
**Empresas**: "Ver ROI en 5 min" (blue, analytical)
**Escuelas**: "Solicitar Piloto Gratuito" (emerald, official)

### Guarantee Pattern

**Familia**: "14 días gratis. Sin tarjeta de crédito. Cancela cuando quieras."
**Empresas**: "30 días trial. ROI garantizado o te reembolsamos."
**Escuelas**: "60 días gratis. Sin obligación. Sin presupuesto requerido."

---

## 8. A/B TESTING IDEAS

1. **Familia**: $4.99 vs. $5.99 vs. $7.99 (ver si sube conversion)
2. **Empresas**: "$12/emp" vs. "$144/team" (unit economics psicológica)
3. **Escuelas**: "$2/año" vs. "Gratis para 100+" (free vs. cheap framing)
4. **All**: "Prueba 14 días" vs. "Acceso ilimitado hoy" (commitment vs. urgency)

---

## RESUMEN

La estrategia de pricing unificada balancea:

- ✅ **Transparencia**: Nada oculto
- ✅ **Valor**: Claro diferencial entre tiers
- ✅ **Accesibilidad**: Todos pueden empezar gratis
- ✅ **Conversión**: Diseñada para convertir cada segmento

La clave: **No vender precio. Vender resultado.**
````
