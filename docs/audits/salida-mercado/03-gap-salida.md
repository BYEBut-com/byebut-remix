# Análisis de Brechas (Gap Analysis) y Visión de Salida al Mercado - ByeBut

Fecha de revisión: Diciembre de 2026
Contexto: Monorepo ByeBut (Uruguay / LatAm)
Idioma: Español rioplatense

Este documento presenta el análisis de brechas (_gap analysis_) riguroso y ordenado por nivel de impacto crítico para la salida al mercado (_go-to-market_) de la plataforma ByeBut, complementado con la visión estratégica a futuro (incluyendo el desarrollo del motor de traducción universal propio). Todo lo aquí expuesto se fundamenta estrictamente en el estado verificado del código fuente del repositorio (`server/routes/` y `landing-next/src/app/`).

---

## 1. Análisis de Brechas por Orden de Impacto

Para lograr una salida a producción sólida en el mercado uruguayo y latinoamericano, es necesario resolver las siguientes carencias técnicas y comerciales detectadas en el repositorio:

### Impacto Crítico 1: Integración Completa de Pagos y Facturación (Mercado Pago)

- **Estado Actual en Código:** Se detectaron rastros preliminares de webhooks y controladores de cobro en el backend (`server/routes/`), pero la lógica completa de suscripciones recurrentes, control de _seats_ corporativos y pasarela automatizada no está conectada con las vistas de cliente.
- **Qué Falta:**
  - Conectar los flujos de frontend en `landing-next/src/app/enterprise/` y módulos de pago con los endpoints transaccionales de Mercado Pago.
  - Implementar pantallas de confirmación de pago, manejo de tarjetas rechazadas y emisión de facturas electrónicas adaptadas a la normativa fiscal local (ej. Uruguay / DGI).
- **Riesgo:** Lanzar sin esto obliga a la operación manual o a depender de contactos comerciales offline para cada venta, limitando la escalabilidad del SaaS.

### Impacto Crítico 2: Madurez de Funcionalidades en Módulos B2B y Escuelas

- **Estado Actual en Código:**
  - El módulo educativo (`landing-next/src/app/schools/`) y el de gestión corporativa (`landing-next/src/app/enterprise/`) se componen mayoritariamente de páginas de presentación estática e interfaces iniciales.
  - Las demos interactivas avanzadas de cálculo (como `TasacionDemo` en `landing-next/src/app/tasacion/` con `server/routes/tasacion.ts` y el demo de carbono en `server/routes/carbonDemo.ts`) contrastan con la falta de interactividad en otras verticales.
- **Qué Falta:**
  - Desarrollar la lógica de negocio robusta en el backend para escuelas y reportes institucionales.
  - Ampliar los paneles de administración de equipos para que los administradores de empresas puedan gestionar asientos de forma autónoma.

### Impacto Crítico 3: Validación y Consistencia de Textos en Landings y FAQs

- **Estado Actual en Código:** Las secciones de preguntas frecuentes (FAQ) embebidas en las rutas públicas (`/families`, `/carbon`, `/factcheck`, `/tasacion`, `/enterprise`, `/schools`) responden a los lineamientos generales de la plataforma.
- **Qué Falta:**
  - Realizar una auditoría de contenido fina para asegurar que ningún precio o condición comercial ambigua aparezca en las respuestas públicas.
  - Consolidar un centro de ayuda centralizado que unifique la documentación técnica de las APIs (FactCheck y Tasación).

---

## 2. Visión Futura y Roadmap Tecnológico

Con miras a posicionar a ByeBut como un referente tecnológico regional e internacional, la hoja de ruta incorpora desarrollos de alta complejidad técnica ya delineados conceptualmente en el ecosistema:

### El Traductor Universal Propio de ByeBut

- **Concepto:** Desarrollar un motor de traducción neuronal propio y soberano que absorba y procese múltiples idiomas y dialectos del planeta sin depender de infraestructuras o APIs de terceros (como Google Translate o Gemini).
- **Red de Seguridad (LiveTranslator):** Utilizar módulos de traducción en tiempo real ya prototipados como capa de respaldo temporal mientras madura el motor nativo de la plataforma.
- **Propósito:** Proveer soporte multilingüe nativo y ultra-rápido para todos los servicios B2B (incluyendo las respuestas de FactCheck y los reportes ESG corporativos), garantizando privacidad de datos y menor latencia en las consultas internacionales.

---

## 3. Conclusión y Siguiente Hito

La infraestructura base de ByeBut cuenta con demostradores técnicos sólidos y funcionales (Tasación y Carbono) y una estructura clara de verticales. El éxito de la salida al mercado depende estrictamente de cerrar el ciclo de cobros con Mercado Pago y dotar de autonomía transaccional a las páginas corporativas y de escuelas, evitando cualquier promesa comercial que no esté respaldada por el código fuente actual.
