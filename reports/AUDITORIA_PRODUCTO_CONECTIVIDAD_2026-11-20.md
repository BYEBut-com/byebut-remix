# Auditoría de producto, conectividad y madurez — 2026-11-20

## Resumen ejecutivo

ByeBut ya es un ecosistema de software amplio: landing y app Next.js, backend Express, Supabase/Postgres, Redis, varios sidecars Rust, rutas de dispositivos, pagos, carbono/ESG, generación de apps y orquestación de agentes. La capacidad está en el repo; eso no significa que cada capacidad esté integrada, probada en producción o vendida como producto.

La recomendación de producto que mejor se sostiene con el código actual es validar **ByeBut FactCheck como API B2B vertical**. Tiene un problema comprensible, API, llaves, tiers, persistencia de uso, cobro documentado y una superficie web. Su limitación principal es que el repo no prueba adopción, ingresos, precisión general ni ventaja competitiva. No hay evidencia suficiente para declarar liderazgo.

El **marketplace de carbono no está listo para transaccionar**: su ruta de compra devuelve `501 SETTLEMENT_UNAVAILABLE`; otra superficie está expresamente descrita como demo de listados en memoria. ByeBut Family Safety tiene más señales de producto operativo y una experiencia de usuario más completa, pero hay que medir activación, uso recurrente y retención. Studio, game-dev y el enjambre se deben tratar como MVP interno o infraestructura hasta demostrar una experiencia completa y resultados externos.

Esta auditoría es una síntesis del repo y de las inspecciones locales documentadas el 20 de noviembre. No acredita producción, ingresos, cumplimiento legal ni liderazgo de mercado. Los conteos estáticos sirven para priorizar revisiones, no para borrar o condenar código.

## 1. Alcance y método

- Contraste de rutas Express, API routes de Next.js, llamadas frontend, rewrites, entrypoints, login, sidecars, superficies de producto y documentación.
- Lectura de `reports/WIRING_AUDIT_2026-11-20.md`, `reports/STACK_ARCHITECTURE_AUDIT_2026-11-20.md` y documentación operativa/producto.
- Ejecución del analizador estático de wiring, que reportó 2.255 rutas Express, 81 rutas Next API, 155 llamadas desde frontend, 1 llamada frontend marcada sin backend, 1.966 rutas sin caller frontend, 288 variables de entorno marcadas ausentes y 7.473 símbolos Rust marcados huérfanos.
- Contraste de falsos positivos conocidos: `/api/llm/chat` existe por rewrite de Next hacia `rust-llm-sidecar`; algunas rutas Rust se llaman directo desde Next y otras son APIs internas/B2B. Las cifras de “sin caller” y “huérfano” no son equivalentes a código muerto.
- No se hizo deploy, no se consultaron Railway/GitHub de producción ni se recorrió un login real de navegador. Las pruebas operativas descritas en el informe del stack son un snapshot local. No añadí ni ejecuté pruebas nuevas para esta síntesis.

## 2. Mapa de arquitectura y conexiones

| Capa                   | Papel principal                                                                                                                   | Estado observado y riesgo                                                                                                                                                                                              |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `landing-next`         | Landing y app/dashboards; frontend canónico documentado                                                                           | Convive con builds y frontends heredados del root y otros proyectos. Hay que mantener un solo pipeline de deploy inequívoco.                                                                                           |
| Next API/rewrite       | Proxies same-origin hacia Express y sidecars                                                                                      | Parte de la aplicación llama a rutas `/api/...`; otra parte usa URLs directas y defaults `localhost`. Esto multiplica configuraciones y puede romper despliegues o auth.                                               |
| Express (`server`)     | API gateway, auth, dispositivos, pagos, organizaciones, marketing, proxies                                                        | 206 archivos de rutas; loader monta dominios bajo `/api/v1` y compatibilidad `/api`. Una ruta declarada puede ser interna, duplicada o legacy.                                                                         |
| Supabase Auth/Postgres | Identidad y persistencia de la plataforma                                                                                         | Login y validación JWT existen. La auditoría de hoy no recorrió todo el ciclo login→refresh→logout con sesión real ni auditó todas las políticas RLS.                                                                  |
| Redis                  | Colas, heartbeat y eventos/operación                                                                                              | Se usa en rutas del backend y bus de agentes. El estado de producción no fue verificado aquí.                                                                                                                          |
| Rust sidecars          | Blockchain/L1 :8080, media :8083, swarm :8084, predicción :8087, game-dev :8090, core :8091, LLM :8092; WebSocket adicional :8085 | Hay servicios compilables y superficies API. La topología local documentada mantiene :8080 y :8091 separados. No todo lo expuesto tiene proxy Express; algunas rutas son llamadas directas intencionales.              |
| Telemetría             | métricas Express, bus de eventos, Prometheus/Alertmanager/Grafana                                                                 | El informe local del día no encontró Prometheus, Alertmanager ni Grafana disponibles. La configuración de reglas no demuestra alertas vivas. `/ready` del backend verifica DB, no todas las dependencias obligatorias. |

El recorrido nominal de una operación protegida es: navegador → `authenticatedFetch`/cookie o bearer token → Next rewrite/API proxy → Express middleware JWT/roles → servicio/DB o sidecar. El código también permite trayectos directos browser→sidecar o fetches específicos con `NEXT_PUBLIC_*_URL`; cada uno necesita una política consistente de auth, CORS, timeout y configuración productiva.

### Login y control de acceso

El login principal usa Supabase Auth; Express valida tokens y aplica middleware (`requireAuth`, `extractJWT`/`authenticateUser`, roles y límites por ruta). Existen email/password, signup, OTP, OAuth y WebAuthn. Parte del frontend concentra llamadas en `authenticatedFetch`, pero el árbol contiene también `fetch()` directo y llamadas a URLs de backend/sidecar. Esto es una superficie que hay que auditar por página, no asumir que todos los flows heredan la misma sesión.

El informe local hizo una llamada protegida sin sesión y recibió `401`, que confirma el rechazo de ese endpoint. No confirma que todos los flujos de refresh/logout, cookies entre subdominios, SSO, RLS, OAuth redirects o proxies funcionen de extremo a extremo.

## 3. Producto y madurez

| Línea                               | Qué ya tiene el repo                                                                                                                                                        | Madurez basada en evidencia                                      | Bloqueo para vender/crecer                                                                                                                                                                                                                                                             |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FactCheck API**                   | `/api/v1/factcheck`, fuentes nacionales/web, ClaimReview, keys y límites, SQLite de uso/requests, tiers y flujo de checkout Mercado Pago documentados; landing `/factcheck` | **Candidato comercial más cercano**                              | El benchmark citado es pequeño y autocreado; el propio material advierte posible overfitting. Falta medir precisión por país/claim, disponibilidad, latencia/costo, soporte, uso pagado y consistencia de persistencia en despliegue con varias réplicas. Ver `docs/FACTCHECK_API.md`. |
| **ByeBut Family Safety**            | Auth, perfiles familiares, enrolamiento y heartbeat de dispositivos, horarios/reglas, dashboards, onboarding y app `generated_apps/parental_control_lite`                   | **Producto con flujo más reconocible**                           | Verificar matriz real de OS/agente, instalación y renovación, funcionamiento offline, falsos positivos, retención, soporte y pagos. El informe del stack deja pendiente probar cola offline y reconciliación de dos dispositivos.                                                      |
| **Carbon/ESG**                      | CO₂, ESG, créditos, certificados, tokenización, rutas de dashboard y sidecars                                                                                               | **Varias capacidades; marketplace incompleto**                   | `POST /api/v1/marketplace/buy` devuelve 501 hasta integrar custodia verificada y settlement. `/api/v1/carbon-marketplace` está descrita en el loader como listing demostrativo en memoria. No comercializar “mercado operativo” aún.                                                   |
| **ByeBut Studio**                   | Prompt→blueprint→generador→verificación/reparación, UI en IDE, integración con batería                                                                                      | **MVP interno/admin**                                            | `docs/STUDIO.md` lo etiqueta MVP interno y protegido por admin. Preview depende de fila `generated_apps`, pero Studio persiste en memoria en modo testing; falta cerrar persistencia, descarga/preview fiable y acceso pagado.                                                         |
| **Agentes/orquestación**            | :8084, registro, ejecución, eventos Redis, feedback y dashboards; 42 agentes registrados en snapshot local                                                                  | **Infra interna en operación parcial**                           | 11 tenían ejecuciones registradas y 31 no tenían muestras en el snapshot; las muestras son pequeñas y no miden valor de producto. El predictor es heurístico y no demuestra mejora de calidad.                                                                                         |
| **Game-dev / generación de medios** | Sidecars, endpoints de assets y postprocesamiento, engines de fusión, playbooks                                                                                             | **Prototipo técnico / SDK**                                      | La auditoría estática ve muchas rutas no proxied y símbolos sin referencia; parte puede ser uso directo o exports internos. Falta demostrar onboarding de un estudio, flujo estable de generación→exportación/licencia y soporte.                                                      |
| **Blockchain y token**              | Blockchain L1, wallet, staking, NFT, ESG on-chain y contratos                                                                                                               | **Infra avanzada con componentes de distinto nivel de realidad** | No agrupar “compila” con custodia, liquidez o settlement productivo. Cada función debe mostrar estado real/simulado, garantías, auditoría, dependencias y usuario que paga.                                                                                                            |

### Servicios o loops estancados / sin prueba suficiente

- **Agentes con cero muestras:** 31 de 42 en el snapshot local. No equivale a código roto; indica que no hay evidencia de actividad útil. Desactivar del menú visible o crear una tarea observada con criterio de éxito por agente.
- **Marketplace de carbono:** el camino de compra está deliberadamente cerrado; separar el demo del producto transaccional en UI, docs y marketing.
- **Studio:** MVP reservado a admins, output en memoria y acoplamiento incompleto con preview persistente. No es todavía SaaS autoservicio.
- **Observabilidad:** alertas y dashboards declarados/configurados no estaban disponibles localmente; el rol de ObservabilityAgent depende de Alertmanager. Hasta que el circuito emita y cierre alertas, es diseño/capacidad parcial, no servicio de observabilidad que podamos prometer.
- **Aprendizaje automático/autónomo:** hay feedback y datasets, pero “registro recibido” no significa modelo mejorado. Medir baseline, calidad, costo y regresiones antes de vender automatización.
- **Conectividad de rutas y env:** el reporte encuentra grandes grupos sin caller y variables “ausentes”; parte es ruido de scanner o rutas internas. El costo real es que falta ownership explícito y un contrato de API con destino, auth, caller, persistencia y estado por producto.

## 4. Oportunidad de mercado y posicionamiento

La propuesta no debe ser “tenemos muchos motores”. Un comprador necesita saber: qué riesgo o costo elimina ByeBut, qué resultado entrega, cuánto tarda, cómo mide ese resultado y quién responde cuando falla.

### Apuesta sugerida: FactCheck B2B como wedge de lanzamiento

Posicionar inicialmente una API de verificación de afirmaciones con evidencia trazable para un segmento concreto (por ejemplo, medios, equipos de compliance o plataformas de contenido en español/portugués). El repositorio ya tiene los componentes que permiten probar una venta pequeña: endpoint, documentación, claves/planes, cuota diaria, checkout y página pública. La ventaja a validar puede ser cobertura regional y evidencia oficial/local, con resultado conservador y ClaimReview; esto es una hipótesis de diferenciación, no una ventaja probada.

Antes de escalar inversión, ejecutar pilotos pagados y medir: tasa de claims con evidencia útil, precisión por país y tipo, porcentaje `insufficient_evidence`, latencia/costo por verificación, disponibilidad, conversión de prueba a pago y retención mensual. Publicar metodología y muestras reproducibles. Si no supera una línea base acordada por clientes, corregir o cambiar de segmento.

### Líneas que acompañan o esperan

- Family Safety puede ser la línea B2C/B2B de suscripción más amplia si la prioridad del negocio ya es familias/escuelas; requiere métricas de activación/retención y fiabilidad de agente, no más features sin uso.
- ESG y carbon pueden aportar captura, reporting y verificación a una propuesta de sostenibilidad, pero el intercambio debe esperar hasta tener custodia de créditos, liquidación, disputas y cumplimiento definidos.
- Studio/game-dev puede transformarse en una herramienta para estudios/creadores; primero definir usuario objetivo, artefacto persistente, licencia y ruta de distribución.
- Swarm, predicción, blockchain y batería son habilitadores compartidos. Su valor económico se contabiliza dentro de un producto cuando reducen costo o aumentan resultados medibles; no son por sí mismos evidencia de mercado.

**No hay evidencia en esta auditoría de liderazgo, cuota de mercado, ventas, ARR, usuarios activos ni cohortes de retención.** “Ser líderes” es una meta; demostrarlo requiere clientes y métricas comparables.

## 5. Hallazgos priorizados

### P0 — antes de anunciar liderazgo o abrir transacciones

1. Elegir una oferta y un buyer principal. Mantener el resto de líneas como secundarias hasta que una tenga uso/pago probado.
2. Corregir mensajes que presenten el marketplace de carbono como comprable; la operación de compra devuelve 501 y otro listing es demo in-memory.
3. Asegurar el ciclo factcheck de una sola punta a punta (checkout, webhooks verificados, key, cuota, persistencia y revocación) en el entorno desplegado y con más de una instancia si aplica.
4. Publicar límites de cobertura/precisión/latencia por país; retirar claims de “~110 países” como promesa de exactitud uniforme hasta comprobarlos.

### P1 — conectividad y operación

1. Mantener un registro de rutas con `método`, `path`, dueño, caller, auth, sidecar/DB, idempotencia, SLO y estado (prod/staging/local/demo/legacy). Generarlo desde route mounts y OpenAPI, no con regex solamente.
2. Reconciliar frontend `authenticatedFetch` vs fetch directo y URLs `NEXT_PUBLIC_*`; probar cada flujo con sesión y usuario sin permisos.
3. Alinear `/ready` a dependencias obligatorias y desplegar observabilidad viva; definir alertas accionables y runbooks.
4. Auditar RLS por tenant/familia/organización, refresh/logout y sesiones multi-dispositivo antes de ampliar B2B.
5. Revisar almacenamiento efímero (SQLite local, caches en memoria, listas demo) frente a despliegue horizontal, reinicios y backup.

### P2 — reducir deuda sin destruir capacidad

1. Clasificar las 1.966 rutas marcadas sin caller en API pública, admin, webhooks, cliente móvil/desktop, B2B, internal-only, legacy y dead code con evidencia.
2. Clasificar los 7.473 ítems Rust reportados en bin/API wired, biblioteca consumida por crate, export público sin consumidor, test utility, stub y candidato a archivo. No borrar basándose solo en la cifra.
3. Tratar los 288 env vars reportados como una lista a depurar: validar parseo del scanner, defaults, secretos, docs y valores por ambiente. Corregir primero nombres/truncamientos que sean falsos positivos.
4. Revisar duplicidad de rutas/montajes (`/api` y `/api/v1`), rutas de pago y superficies de marketplace para evitar dos verdades de producto.

## 6. Cuadro de mando que falta para gestionar el mercado

Cada producto necesita un tablero corto que conecte actividad técnica con valor comercial:

| Métrica                                                  | Qué prueba                                   |
| -------------------------------------------------------- | -------------------------------------------- |
| Activación: usuario completa primera tarea de valor      | El onboarding y el producto se entienden     |
| Conversión a primer pago y tiempo hasta pago             | Existe disposición a pagar                   |
| Retención 30/90 días y cancelación                       | El beneficio es recurrente                   |
| Resultado del cliente y tiempo/costo ahorrado            | Resuelve el problema prometido               |
| Éxito, p95, disponibilidad y costo por operación         | Se puede prestar el servicio con margen      |
| Tickets, reembolsos, disputas y fallos de integración    | Soporte y riesgo operativo son manejables    |
| Ingreso bruto/neto por producto y margen de contribución | Se puede decidir qué financiar y qué detener |

El estado actual del reporte de agentes no sustituye esas métricas: muestra ejecuciones y latencia de los agentes, no clientes ni valor comercial.

## 7. Próximo ciclo recomendado

1. **Semana 1 — decisión:** seleccionar segmento/usuario para FactCheck o Family Safety, redactar una promesa medible y preparar pricing/piloto; entrevistar prospectos reales.
2. **Semanas 2–3 — piloto:** integrar 3–5 clientes de diseño, instrumentar el camino completo, registrar errores y evaluar calidad con casos acordados por ellos.
3. **Semana 4 — decisión de inversión:** continuar solo si hay uso repetido o compromiso de pago y el costo/resultado es sostenible; de lo contrario ajustar vertical, precio o producto.
4. **En paralelo — cerrar riesgos:** separar demos de producción, revisar auth/RLS y persistencia, y dejar lista la observabilidad antes de ampliar tráfico.

## Fuentes locales

- [Auditoría de wiring del 20-11](WIRING_AUDIT_2026-11-20.md) — inventario estático de rutas/proxies/entorno, con falsos positivos que requieren revisión.
- [Auditoría de arquitectura del 20-11](STACK_ARCHITECTURE_AUDIT_2026-11-20.md) — observación local de stack, agentes, dashboards y límites de evidencia.
- [ByeBut FactCheck API](../docs/FACTCHECK_API.md) — API, planes, billing y declaración de límites.
- [ByeBut Studio](../docs/STUDIO.md) — estado MVP, pipeline y persistencia.
- `server/routes/loader.ts` — registro de familias y middleware de Express.
- `server/routes/marketplace_carbon.ts` — compra de carbono deshabilitada hasta settlement/custodia.
- [Dominio canónico](../docs/DOMAIN.md) — fuentes de verdad y estado declarado del dominio.
- [Revisión de módulos Rust candidatos](ORPHAN_MODULES_REVIEW_2026-11-13.md) — clasificación previa y criterio para no eliminar solo por heurística.
