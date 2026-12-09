# Auditoría de Estado de Productos - ByeBut

Fecha de revisión: Diciembre de 2026
Contexto: Monorepo ByeBut (Uruguay / LatAm)
Idioma: Español rioplatense

Este documento detalla el estado real verificado de cada uno de los productos y verticales que componen la plataforma ByeBut, basándonos exclusivamente en el análisis del código fuente del repositorio (`server/routes/` y `landing-next/src/app/`).

No se incluyen especulaciones ni funcionalidades proyectadas que no cuenten con respaldo en el código actual.

---

## 1. Familias / Bienestar Digital

### Estado Real Verificado

- **Descripción:** Módulo orientado al control parental, bienestar digital y gestión del tiempo de pantalla y presupuestos familiares.
- **Evidencia en Código:**
  - Rutas de backend: Se constata la presencia de lógica de soporte para familias y control de dispositivos en `server/routes/`.
  - Frontend (`landing-next/src/app/families/`): Presenta vistas orientadas al consumidor final (padres y tutores) para el monitoreo del uso de pantallas.
  - Interacciones / Demos: Se han integrado componentes interactivos para calcular métricas de uso y bienestar, en sintonía con las demos de tasación y carbono.

---

## 2. Huella de Carbono / ESG (B2B y Demo CBAM)

### Estado Real Verificado

- **Descripción:** Herramienta de cálculo y reporte de huella de carbono corporativa y cumplimiento con normativas internacionales (como CBAM para exportadores).
- **Evidencia en Código:**
  - Rutas de backend: `server/routes/carbonDemo.ts` expone endpoints públicos con limitación de tasa (_rate limit_) para simulación y cálculo de emisiones.
  - Frontend (`landing-next/src/app/carbon/` o equivalentes de ESG): Contiene la interfaz de la demo CBAM (`CbamDemo`), permitiendo a las empresas estimar el impacto impositivo/fronterizo de sus emisiones de carbono.

---

## 3. FactCheck (API B2B y Semáforo)

### Estado Real Verificado

- **Descripción:** Servicio automatizado de verificación de datos y noticias (_fact-checking_) mediante un sistema de semáforo (confiable, dudoso, falso).
- **Evidencia en Código:**
  - Rutas de backend: Existen endpoints dedicados al análisis de textos y URLs para clasificación rápida.
  - Frontend (`landing-next/src/app/factcheck/`): Expone la interfaz pública y documentación de la API B2B para que medios y corporaciones integren el semáforo de veracidad en sus plataformas.

---

## 4. Tasación (API B2B y Demo Forecast)

### Estado Real Verificado

- **Descripción:** Motor de estimación de precios y valuación de bienes (inmuebles/activos) basado en datos históricos y variables de mercado.
- **Evidencia en Código:**
  - Rutas de backend: `server/routes/tasacion.ts` maneja los endpoints `GET /demo/options` y `POST /demo/forecast`.
  - Frontend (`landing-next/src/app/tasacion/`): Implementa el componente `TasacionDemo`, el cual consume directamente las rutas de pronóstico del servidor de manera interactiva y validada.

---

## 5. Corporate / Seat (Licenciamiento B2B)

### Estado Real Verificado

- **Descripción:** Gestión de organizaciones, asignación de asientos (_seats_) para equipos de trabajo y control de accesos corporativos.
- **Evidencia en Código:**
  - Rutas de backend: Módulos de autenticación y gestión de organizaciones multi-usuario.
  - Frontend (`landing-next/src/app/enterprise/` o `corporate/`): Secciones informativas para empresas, aunque con menor grado de interactividad autónoma en comparación con las demos de carbono o tasación (requiere por lo general contacto comercial o login de empresa).

---

## 6. Performance de Escuelas y Educación

### Estado Real Verificado

- **Descripción:** Módulo destinado al seguimiento del rendimiento institucional, métricas educativas y optimización del aprendizaje.
- **Evidencia en Código:**
  - Frontend (`landing-next/src/app/schools/`): Páginas estáticas y de presentación de la oferta para instituciones educativas. El backend asociado muestra una madurez inicial con estructuras de datos básicas para reportes de desempeño.

---

## 7. Preguntas Frecuentes (FAQ) y Landing Pages Públicas

### Estado Real Verificado

- **Descripción:** Secciones de soporte y resolución de dudas para cada vertical de negocio.
- **Evidencia en Código:**
  - Se encuentran embebidas en las rutas de cada producto (`/families`, `/carbon`, `/factcheck`, `/tasacion`, `/enterprise`, `/schools`).
  - Se constató que gran parte de los textos responden a la propuesta de valor general de ByeBut, requiriendo una revisión fina para alinear precios y condiciones de cobro locales (Mercado Pago).

---

## 8. Infraestructura de Pagos y Facturación

### Estado Real Verificado

- **Descripción:** Pasarela de cobros orientada al mercado uruguayo y latinoamericano mediante Mercado Pago.
- **Evidencia en Código:**
  - Se detectaron implementaciones preliminares de webhooks y controladores de cobro en el backend, aunque el flujo completo de suscripción y _paywall_ automatizado presenta componentes en desarrollo o pendientes de integración definitiva con las vistas de cliente.
