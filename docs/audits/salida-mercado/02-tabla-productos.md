# Tabla General de Productos y Verticales - ByeBut

Fecha de revisión: Diciembre de 2026
Contexto: Monorepo ByeBut (Uruguay / LatAm)
Idioma: Español rioplatense

Este documento presenta la tabla general de productos y verticales que componen la plataforma ByeBut. La información descrita se encuentra estrictamente respaldada por la auditoría del código fuente (`server/routes/` y `landing-next/src/app/`). No se incluyen precios de lista definitivos ni tarifas comerciales cerradas ya que el sistema de cobros y facturación (integración con Mercado Pago) se encuentra en fase de desarrollo preliminar y validación de webhooks.

---

## Tabla Resumen de Productos

| Producto / Vertical | Qué es (Funcionalidad Real en Código) | Para quién es (Público Objetivo) | Estado de Cobro / Precio (Según Código) | Evidencia en Código (Rutas) |
| :--- | :--- | :--- | :--- | :--- |
| **Familias / Bienestar Digital** | Módulo de control parental, bienestar digital y gestión de tiempo de pantalla / presupuestos familiares con componentes interactivos. | Padres, tutores y familias en el mercado local y regional. | **Sin precio fijo verificado.** Estructura libre o sujeta a suscripción futura por definir. | Frontend: `landing-next/src/app/families/`<br>Backend: Rutas de soporte en `server/routes/` |
| **Huella de Carbono / ESG (Demo CBAM)** | Herramienta de cálculo y reporte de huella de carbono corporativa y simulación de impacto impositivo fronterizo (CBAM). | Empresas exportadoras e industrias con requerimientos de sostenibilidad ESG. | **Gratuito en modo Demo.** Licenciamiento B2B corporativo pendiente de definición comercial. | Frontend: `landing-next/src/app/carbon/`<br>Backend: `server/routes/carbonDemo.ts` |
| **FactCheck (API B2B y Semáforo)** | Servicio automatizado de verificación de datos y textos (*fact-checking*) basado en un sistema de semáforo de veracidad. | Medios de comunicación, portales de noticias y corporaciones. | **Acceso API B2B sin pasarela de pago activa.** Esquema de consumo por volumen por definir. | Frontend: `landing-next/src/app/factcheck/`<br>Backend: Endpoints de análisis en `server/routes/` |
| **Tasación (API B2B y Demo Forecast)** | Motor de estimación de precios y valuación de activos basado en datos históricos (`GET /demo/options` y `POST /demo/forecast`). | Inmobiliarias, tasadores profesionales y sector financiero. | **Uso interactivo libre en demo.** Tarifas B2B corporativas no especificadas en código. | Frontend: `landing-next/src/app/tasacion/`<br>Backend: `server/routes/tasacion.ts` |
| **Corporate / Seat (Licenciamiento B2B)** | Gestión de organizaciones y asignación de asientos (*seats*) para control de accesos corporativos multi-usuario. | Equipos de trabajo, medianas y grandes empresas. | **Requiere contacto comercial / login corporativo.** Sin pasarela automatizada de cobro de asientos en este módulo. | Frontend: `landing-next/src/app/enterprise/` (o corporate)<br>Backend: Módulos de auth y organizaciones |
| **Performance de Escuelas y Educación** | Módulo de seguimiento de rendimiento institucional y métricas educativas básicas. | Instituciones educativas, colegios y directivos escolares. | **Sin monetización activa.** En etapa inicial de diseño y presentación estática. | Frontend: `landing-next/src/app/schools/`<br>Backend: Estructuras de datos iniciales |
| **FAQ y Landing Pages Públicas** | Secciones informativas y de soporte asociadas a cada una de las verticales de la plataforma. | Usuarios finales, clientes corporativos y visitantes públicos. | **Sin costo (Contenido público).** | Rutas públicas embebidas en cada vertical (`/families`, `/carbon`, `/factcheck`, `/tasacion`, `/enterprise`, `/schools`) |
| **Infraestructura de Pagos y Facturación** | Pasarela orientada al mercado uruguayo y latinoamericano mediante Mercado Pago. | Operaciones financieras y cobros recurrentes de la plataforma. | **En desarrollo preliminar.** Se detectaron webhooks y controladores base, pero el flujo completo de *paywall* y suscripción está pendiente. | Backend: Controladores y webhooks preliminares de pago en `server/routes/` |

---

## Notas Aclaratorias sobre Precios y Comercialización

1. **Ausencia de Tarifas Arbitrarias:** Conforme a la política de rigor técnico del repositorio, ningún precio ha sido inventado. Los módulos actuales operan bajo esquemas de demostración pública (*demos*) o requieren contacto comercial directo (`enterprise`).
2. **Pasarela de Pagos:** Si bien existen rastros de la integración con Mercado Pago en el backend, la lógica de cobro por *seat* o por consumo de API aún no se encuentra plenamente integrada con las interfaces de usuario. La salida definitiva a producción requiere completar este eslabón de facturación.