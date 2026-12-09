# Análisis: estrategia de landings por producto — ByeBut

> Fecha: 2026-12-08 · Estado: ✅ análisis entregado, implementación pendiente
> Directiva del usuario: cada producto debe tener su propia landing; aprender de las plataformas que pagaron estudios de conversión; iterar con el oráculo/predictor del repo.

---

## 1. La pregunta

¿Una sola landing que presente todo, o una landing por producto?

## 2. Lo que hacen los que pagaron por saberlo (hallazgos de mercado)

### 2.1 La homepage genérica convierte mal

- **Unbounce/B2B**: una home que intenta hablarle a todas las audiencias convierte típicamente **<1%** en B2B. El tráfico frío que llega a una página que "no es para él" se va.
- Regla de oro del paid traffic: **nunca mandar tráfico frío a la home genérica** — cada campaña/audiencia tiene su página dedicada con una sola promesa y un solo llamado a la acción.

### 2.2 El modelo "portfolio" (Stripe, Twilio, Webflow, Veeva)

Las plataformas multi-producto que funcionan no hacen ni "una página para todo" ni "un sitio por producto" — hacen **un dominio con un portfolio framework**:

1. **Home = router de marca**: presenta la empresa y dirige a cada producto según la necesidad del visitante (no intenta vender todo a la vez).
2. **Una página por producto que prueba su valor por sí solo**: cada producto tiene su página con problema→solución→prueba→precio→CTA propios.
3. **Prueba y testimonios a nivel producto**, no solo a nivel empresa (Twilio tiene testimonios por producto).
4. **Nav persistente por producto**: el producto es un item de primer nivel, no enterrado.

### 2.3 El "Core Four" para B2B (framework de Intent/Insightly)

Para productos B2B complejos, cuatro páginas por producto alineadas al viaje de decisión:

| Página         | Audiencia                    | Objetivo                                       |
| -------------- | ---------------------------- | ---------------------------------------------- |
| Overview       | Tráfico frío de la categoría | Explicar problema + diferenciación + un CTA    |
| Caso de uso    | Visitante con dolor concreto | Mostrar el producto resolviendo SU problema    |
| Persona/equipo | Decisor vs usuario           | Responder "¿esto es para mí o para mi equipo?" |
| Precios        | Intención alta               | Precio claro, qué incluye, CTA de compra       |

No hace falta las 4 siempre — pero la **overview + precios** son el mínimo.

### 2.4 Cuándo separar dominiOS (no solo páginas)

Si dos productos tienen **audiencias no relacionadas y compras independientes**, algunos juegan a un dominio por producto (cómotheyship: "park a single product on its own domain"). Pero cuesta duplicar analytics/mantenimiento — se elige solo cuando la audiencia realmente no se pisa.

### 2.5 La cadencia de experimentos

"Una página nueva por campaña/mes como cadencia de experimentos le gana a editar infinitamente una sola página." → las landings no son artefactos fijos: son el laboratorio.

## 3. Aplicación a ByeBut

### 3.1 Veredicto

**Una landing por producto es lo correcto** — pero bajo un solo dominio con la home como router (modelo portfolio). No hace falta dominio separado por producto: las audiencias se tocan (empresa que reporta carbono también puede querer verificar datos).

### 3.2 Los 4 productos y sus audiencias

| Producto                    | Audiencia                              | Tipo de compra                         | Landing actual                                  |
| --------------------------- | -------------------------------------- | -------------------------------------- | ----------------------------------------------- |
| Familia / bienestar digital | Consumidor/hogar (B2C-ish)             | Suscripción $6,99–$9,99/mes self-serve | `/families` existe — auditar conversión         |
| Huella de carbono / ESG     | Empresa que reporta emisiones (B2B)    | API B2B + suscripción                  | `/carbon` + `/energy` existen                   |
| FactCheck API               | Medios/periodistas/devs (B2B API)      | $49/$299 por mes self-serve            | `/factcheck` + `/developers` existen            |
| Motor de tasación           | Empresas con series de datos (B2B API) | API pay-per-use                        | `/tasacion` existe — faltan casos de uso y demo |

### 3.3 Estado real (verificado en disco)

Ya existen ~30 landings de producto/vertical (`/families`, `/carbon`, `/factcheck`, `/tasacion`, `/enterprise`, `/schools`, `/energy`, `/healthcare`, `/government`, `/retail`, `/tech-startups`, `/video-studio`, `/web3-dev`, `/casino`…). **El problema no es falta de páginas — es heterogeneidad**: cada una fue hecha en distinta época, con distinto nivel de calidad, y nadie audita si convierten.

### 3.4 Estructura recomendada por producto (plantilla)

Toda landing de producto debe tener, en orden:

1. **Promesa en una frase** (qué logra el cliente, no qué es la tecnología).
2. **Problema concreto de SU audiencia** (no genérico).
3. **Cómo funciona en 3 pasos** (sin jerga).
4. **Prueba**: demo, datos de muestra, accuracy publicado, caso de uso con números.
5. **Precio claro** con CTA único dominante.
6. **CTA → `/signup?type=<vertical>&plan=<plan>`** (ya cableado en Fase 1).

Casos pendientes detectados en auditoría previa:

- **Tasación**: faltan casos de uso concretos (distribuidora→stock, flota→consumo, estudio→precios) y demo pública con datos de ejemplo.
- **FactCheck**: falta landing de "piloto" más CTA self-serve fuerte.
- **Carbono**: el texto debe hablar de plata/norma (CSRD), no de tecnología.
- **Familia**: el plan Básico ya es cobrable (fix de hoy) — la landing debe mostrar ambos planes con precio real.

## 4. Cómo iterar con el oráculo y el predictor

Ya existe infraestructura:

- **`useLandingPredictor`** (`landing-next/src/hooks/useLandingPredictor.ts`) → `POST /api/v1/predictions/landing/recommendations` (rust-prediction-sidecar :8087) con fallback local.
- **`useBehaviorTracking` / `useLandingAnalytics`** — tracking de comportamiento en landing.
- **`recordCheckoutIntent`** (`landing-next/src/lib/metrics.ts`) — ya mide conversión a checkout por provider.

### Loop de iteración propuesto (exhaustivo)

1. **Instrumentar por producto**: cada landing reporta `product_id` en analytics + checkout intent (hoy probablemente no está segmentado por producto).
2. **Predictor por vertical**: alimentar `/predictions/landing/recommendations` con el segmento correcto para que recomiende secciones/CTAs por producto.
3. **Cadencia mensual**: una variante nueva por producto por mes (cambio de headline, caso de uso, orden de secciones) — el "experimento" del modelo portfolio.
4. **Métricas de verdad por landing**: visitantes → signup con `?type=` correcto → checkout iniciado → checkout completado. El eslabón que hoy falta es "checkout completado" (webhook MP → conversión).
5. **El oráculo**: usar el motor de predicción para estimar qué variante gana antes de publicar (predicción de conversión por combinación headline/CTA/audiencia) y calibrar con resultados reales.

## 4b. Lo que dijeron el predictor y el oráculo (2026-12-08, consulta real)

### Predictor (:8087, `segment_rules_unvalidated`)

Consultado en vivo por `families`/`enterprise`/`schools`. Respuesta honesta: **reglas genéricas sin validar** (`confidence: null`, "hipótesis cualitativa no validada con datos de conversión"). Solo conoce 3 segmentos — no sabe nada de carbono/factcheck/tasación como productos. **Veredicto: hoy es un esqueleto; su valor aparece cuando se lo alimente con resultados reales de cada landing.**

### Oráculo (:8092, LLM estratégico — output textual)

Consultado con el brief de los 4 productos. Propuso (resumen fiel):

- **Familia**: promesa "dejá de criar nativos digitales desconectados". Secreto: el algoritmo no bloquea, **negocia** (premios de tiempo de juego a cambio de tareas). Estructura: pantalla dividida caos/paz + video 15s. Experimento: **precio dinámico** — si no lo usa una semana baja solo; si el pibe se porta bien, regala meses a los padres.
- **Carbono**: promesa "dejá de inventar números para el reporte anual". Secreto: la API **audita en tiempo real** (anti-greenwashing). Estructura: **simulador "Costo de Mentir"** — ponés el rubro y te tira multa proyectada/pérdida de valor. CTA: "auditá tu reporte en 30 segundos". Experimento: auditoría gratis de un mes → sello **"ByeBut Verified"**.
- **FactCheck**: promesa "tu redacción ya no publica humo". Secreto: detecta **intencionalidad** de la noticia, no solo hechos — vende protección de reputación. Estructura: **semáforo de credibilidad en vivo** — pegás un link → "% probabilidad de fake". Experimento: "Fact-Check Challenge" — si el sistema falla, pagan ellos.
- **Tasación**: promesa "predecí el futuro de tus activos mejor que el mercado". Secreto: el motor **aprende de sus propias fallas** (error-correction loop). Estructura: **demo técnica pura** — gráfico interactivo, movés la línea de tiempo y ves la predicción vs mercado pasado. Experimento: "desafío de los genios" — analistas intentan ganarle a la API; si pierden, pagan triple.
- **Regla de oro del oráculo**: _matar el formulario de contacto_ — todo self-serve o API-first; si no se entiende en 5 segundos, el producto es tibio.

### Síntesis: la disrupción real que nadie más puede copiar

Los gigantes pagan por CRO estático (paginas fijas + tests A/B lentos). Nosotros podemos hacer lo que ellos no:

1. **Landing viva por producto**: cada página genera sus propias variantes de headline/CTA/caso de uso con el LLM y el predictor elige la ganadora con datos reales — un ciclo A/B continuo, no mensual.
2. **El semáforo/demo en vivo ES el pitch**: FactCheck muestra "% fake" en la propia landing; Tasación muestra la predicción vs pasado real; Carbono muestra el simulador de multa. Eso es prueba, no promesa — ningún competidor puede copiarlo sin tener el motor.
3. **El predictor aprende por producto**: hoy `segment_rules_unvalidated` porque no hay datos; cada landing nueva alimenta `sendFeedback` + `recordCheckoutIntent` segmentado por producto → en semanas el predictor propone variantes con confianza medida.
4. **Precio dinámico y gamificación de suscripción** (idea del oráculo para Familia) es factible porque el billing ya es nuestro: el webhook de MP puede disparar extensiones de trial.

## 5. Plan de acción sugerido

| #   | Trabajo                                                                                                                                    | Esfuerzo |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| 1   | Auditoría de calidad de las ~6 landings prioritarias (familia, carbono, factcheck, tasación, enterprise, schools) contra la plantilla §3.4 | Medio    |
| 2   | Completar los gaps detectados (casos de uso tasación, demo pública, accuracy publicado, textos de plata en carbono)                        | Medio    |
| 3   | Segmentar analytics/checkout-intent por producto                                                                                           | Chico    |
| 4   | Alimentar predictor por vertical + primer ciclo de variantes                                                                               | Mediano  |
| 5   | Cadencia mensual de experimentos por producto                                                                                              | Continuo |

## 6. Reglas duras

- **Un solo idioma**: español rioplatense en todas las landings (`.agents/rules/espanol-unico.md`).
- **Un CTA dominante por página** — nada de "mirá todo lo que hacemos".
- **Precio real siempre** — nada de precios que no se puedan cobrar (el bug del plan Básico es el ejemplo de lo que NO hay que repetir).
- **Honestidad de prueba**: si no hay caso de éxito medido, no se inventa — se muestra la demo o el accuracy real.
