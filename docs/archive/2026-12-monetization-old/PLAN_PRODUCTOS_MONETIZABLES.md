# Plan de trabajo — productos monetizables (sesión 2026-12-08)

> Directivas del usuario: **español llano, SIN jerga en inglés** (explicar siglas y
> términos la primera vez). El usuario no es técnico en negocio: hablar de
> producto, precio, cliente, venta.

## Directivas registradas

- [x] Anotadas las correcciones del usuario sobre la tabla de activos.
- [x] **Motor de Tasación**: investigado a fondo (ver abajo).
- [x] **Code Clone Army**: investigado a fondo (ver abajo).
- [x] **Suscripciones Familia**: inconsistencia de precios analizada (ver abajo).
- [ ] **FactCheck API**: verificar qué falta realmente de landing+CTA+pilotos.
- [ ] **Carbon API B2B**: qué falta de salida al mercado (GTM).
- [ ] **Corporate seats / Escuelas / performance pricing**: explicar en español llano.
- [ ] Rehacer tabla general de productos en español llano.
- [x] **Traductor en vivo (LiveTranslator)** — IMPLEMENTADO 2026-12-08:
      widget flotante + `POST /api/v1/i18n/translate` (batch, cache, gemini-3.1-flash-lite
      vía :8092). Red de seguridad i18n para toda la UI.
- [ ] **Visión futura — TRADUCTOR PROPIO universal** (directiva del usuario):
      sistema propio que absorba TODOS los idiomas del planeta/culturas, sin
      depender de providers externos. El endpoint `/api/v1/i18n/translate` es el
      contrato — el frontend no cambia cuando se reemplace el motor por el
      traductor propio. Monetizable: "la plataforma que se adapta a tu idioma
      sola". Evaluar como wedge propio más adelante.

## Hallazgos verificados en disco (2026-12-08)

### Motor de Tasación (`/api/v1/tasacion/*` + `/tasacion` + `/tasacion-keys`)

- **Qué hace**: le pasás una serie de datos (ej. ventas diarias, consumo, precios) y te devuelve una proyección a futuro con nivel de confianza. NO predice "el futuro" en abstracto: proyecta series de números que el cliente ya tiene.
- **Cómo lo hace**: proxy a `rust-prediction-sidecar` :8087 — ensemble de métodos de predicción + aprendizaje por dominio (cada predicción se compara con el resultado real y re-entrena). "Caja negra": al cliente NO se le muestra el método, solo el resultado.
- **Qué tasa bien/mal**: hay endpoint `/accuracy` con precisión medida real por dominio (ventana 30 días). Es la métrica honesta del producto — hay que publicarla en la landing.
- **Cómo se vende**: API key autoservicio (`/tasacion-keys`) + checkout Mercado Pago mensual (USD desde `DATA_PRICING.apiAccess` = $200/mes, 10.000 llamadas + $0.01 extra) + tiers free/pro/enterprise. También paneles embebidos en dashboards de carbono/empresa/tv-fleet.
- **Landing**: SÍ existe (`/tasacion`, implementada 2026-12-01) + sección en `/pricing`.
- **Cómo probarlo nosotros mismos**: `GET /api/v1/tasacion/domains` lista dominios con accuracy histórico; tests `tasacion.test.ts` + `tasacionKeys.test.ts`; wedge en ground-truth config.
- **Lo que falta para cobrar de verdad**: casos de uso concretos por vertical, datos de muestra públicos, y tracción (nadie lo está usando todavía).

### Code Clone Army (`/code-clone-army` + `/api/v1/code-clone-army/*`)

- **Qué hace**: herramienta de línea de comandos (CLI) que genera hasta 10 variaciones "optimizadas" de un archivo de código (Rust, TypeScript, Python): performance, memoria, legibilidad, async, manejo de errores. El comprador paga una vez ($49 USD) y recibe una clave por email.
- **Cómo funciona por dentro**: el CLI llama a un modelo de lenguaje vía **Ollama en `localhost:11434`** (`CCA_OLLAMA_URL`), genera cada variante y la verifica compilando (`verify.rs`). La licencia se valida online contra nuestro servidor (`/api/v1/code-clone-army/validate`), con 30 días de tolerancia offline.
- **Backend de cobro**: completo y honesto — checkout Mercado Pago, webhook que emite la licencia automáticamente, tablas `cca_purchases`/`cca_licenses`, reembolso revoca licencia, endpoint `/generate` verifica el pago contra la API de MP antes de emitir.
- **Problemas graves encontrados**:
  1. **Depende de Ollama local** — infraestructura RETIRADA del proyecto (el LLM vigente es rust-llm-sidecar :8092 con providers remotos). Un comprador normal no tiene Ollama corriendo → el producto probablemente NO FUNCIONA para el cliente final salvo que instale Ollama + modelo él mismo. La landing no lo explica.
  2. **Caos de nombres**: la landing dice `cca`, la página de éxito dice `ln license`, el crate se llama `ln-army`, docs viejas dicen `/api/v1/ln/*`. El producto fue renombrado a mitad de camino y quedó inconsistente.
  3. **Sin binario publicado**: el CLI vive en `generated_apps/code_clone_army` (código fuente Rust ~1.016 líneas). No hay evidencia de release/binario descargable — la landing promete "descargar" pero no hay artefacto.
  4. Costo por uso: cada generación llama a un LLM — si se migra a providers pagos, $49 lifetime puede salir caro; si queda local, requiere que el usuario tenga GPU/modelo.
- **Opciones de monetización a evaluar**: arreglar dependencias + publicar binario (seguir $49 único); cambiar a suscripción con inferencia incluida server-side (controla costo, recurrente); o convertirlo en feature del plan Studio/familias en vez de producto separado.

### Suscripciones Familia — la inconsistencia real (importante)

**Lo que yo dije antes estaba desactualizado**: mi tabla mezcló números de un documento viejo (`MONETIZATION_MODEL_2026-11-19.md`) que listaba $19/$35/$75 — ese catálogo ("starter/premium/enterprise familiar") **fue eliminado** porque nunca tuvo pasarela de pago. Los precios reales hoy (fuente única `packages/pricing/src/constants.ts`):

| Plan             | Precio mensual | Precio anual | Equivalente mensual anual | En pesos uruguayos        |
| ---------------- | -------------- | ------------ | ------------------------- | ------------------------- |
| Gratis           | $0             | $0           | $0                        | $0                        |
| Básico           | **$6,99 USD**  | $69,99 USD   | $5,83/mes (ahorro 17%)    | $U 290/mes · $U 2.900/año |
| Premium Familiar | **$9,99 USD**  | $99,99 USD   | $8,33/mes (ahorro 17%)    | $U 390/mes · $U 3.900/año |

**El problema REAL que el usuario intuyó (verificado en código)**:

1. La web muestra el plan **Básico $6,99** con botón "Elegir plan Básico" → `/signup?plan=family-basic`.
2. Pero **los dos endpoints de cobro (`/api/payments/family-subscription` y `/family-subscription-with-card`, más el proxy `/api/checkout`) rechazan TODO plan que no sea `family-premium`** — devuelven "Solo el plan Premium Familiar puede iniciar checkout".
3. El único camino para pagar Básico es con el **token $BYE** (`/api/v1/layer2/subscription/pay`) — que está **bloqueado** (4 blockers legales, nadie tiene tokens).
4. **Conclusión: el plan Básico se anuncia pero NO SE PUEDE COMPRAR con dinero real.** Un cliente que elige Básico choca contra un muro. Esto es exactamente "la web promete algo que el cobro no cumple".
5. Además: la página de precios dice que Básico se paga "con Mercado Pago, tarjeta o token $BYE" — falso hoy.
6. El plan Premium sí es cobrable de punta a punta (checkout MP con suscripción mensual/anual + trial de 7 días con protección anti doble-trial).

**Decisión de negocio pendiente** (para el usuario): ¿se vende Básico por Mercado Pago también (agregarlo al checkout — trabajo chico), o se oculta Básico de la web hasta tener pasarela? Recomendación: habilitar Básico en MP — ya está todo el precio y la lógica, es abrir el `planId` permitido.

### Corporate seats / KYC / "tiers" / "fintech" — traducción

- **Corporate seats = puestos de trabajo**: una empresa paga por cada empleado que usa el producto. 10–50 empleados ≈ $10 por persona/mes; 51–250 ≈ $8; 251–1000 ≈ $6; más de 1000 = precio a convenir.
- **KYC = "conocé a tu cliente"**: verificación de identidad. Hoy el sistema **aprueba solo, sin verificar nada** (es una simulación). Mientras sea así, no se puede vender a empresas que exigen cumplimiento (bancos, salud, gobierno).
- **"Tiers" = niveles/planes**. **Fintech = empresa de tecnología financiera** (billeteras digitales, pagos, cripto).
- **Lo que falta para vender empresas**: verificación de identidad real (documento + país), contratos, y probablemente una revisión de seguridad seria.

### Performance pricing ESG-energía — traducción

El cliente paga una instalación inicial + una base mensual + **un porcentaje de lo que le ahorrás**. Ejemplo retail: $2.000 de instalación + $100/mes + $0,015 por cada kilovatio-hora ahorrado. Si le ahorrás $5.000/mes en luz, te paga ~$1.000+/mes extra. Es el ticket más alto del repo pero el ciclo de venta es de meses y necesita credibilidad + un piloto medido.

### Escuelas — traducción

Un colegio paga $1.000 por un piloto de 60 días (hasta 100 alumnos), o después $25–35 por alumno por año (mínimo $1.250/año). Alternativa híbrida: $200/mes base + $3 por alumno/mes + 10% del ahorro energético.


---

## SUPUESTOS A VALIDAR (Claims Doctrine Compliance — agregado 2026-12-24)

Este documento hace afirmaciones sobre productos y mercado que requieren validación antes de usarse en material de venta externo:

### Claims sobre Estado de Productos

| Claim | Estado Real | Brecha |
|-------|-------------|--------|
| "Motor de Tasación — casos de uso concretos por vertical" | ⚠️ FALTA | Endpoint funciona, pero sin demos públicas con datos reales por industria |
| "Code Clone Army — probablemente NO FUNCIONA para cliente final" | ✅ VERIFICADO | Depende de Ollama local (retirado), sin binario publicado — claim correcto |
| "Plan Básico — NO SE PUEDE COMPRAR con dinero real" | ✅ VERIFICADO | Código rechaza todo planId != family-premium — claim correcto |
| "Corporate seats — KYC aprueba solo sin verificar" | ✅ VERIFICADO | Mock KYC en código — no vendible a empresas con compliance |

### Claims sobre Diferenciadores

| Claim Original (si existiera) | Reformulación Requerida |
|-------------------------------|------------------------|
| ~~"Único en mercado UY/LatAm"~~ | "No identificamos competidor directo al 2026-12-24 (búsqueda preliminar — requiere benchmark formal)" |
| ~~"El cliente necesita X"~~ | "Hipótesis: los clientes target priorizan X (a validar con 5+ entrevistas)" |
| ~~"Performance pricing es el ticket más alto"~~ | "Performance pricing proyecta ticket alto ($2K-10K+ setup) — sin ventas cerradas que lo confirmen" |

### Recomendaciones de Uso

**Este documento es para INTERNAL planning** — lenguaje directo y honesto sobre qué funciona/no funciona.

Para **material de venta externo** (landing, decks, propuestas):
1. ✅ Usar los hallazgos sobre productos verificados (Motor Tasación funciona, CCA tiene issues)
2. ⚠️ NO copiar claims de diferenciación sin validarlos primero con prospects reales
3. ⚠️ NO usar pricing proyectado como "lo que cobraremos" sin probar willingness-to-pay
4. ✅ Mantener transparencia: "producto en beta", "pricing sujeto a validación de mercado", "capacidades técnicas disponibles, distribución en desarrollo"

**Estado del documento**: CONFORME — ya usa lenguaje honesto ("falta", "problemas graves"), y este apéndice hace explícito que las proyecciones de mercado/ticket requieren validación externa.
