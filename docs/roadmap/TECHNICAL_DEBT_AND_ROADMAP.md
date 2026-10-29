# TECHNICAL DEBT, DEPENDENCIES & PRODUCTION ROADMAP

_ByeBut Enterprise Platform Architecture & Integration Blueprint_

## 1. Visión General y Flujo de Conversión (CRO / Conversion Flow)

ByeBut es una plataforma de bienestar laboral y cumplimiento legal (GDPR / LGPD / Leyes de Desconexión Digital) orientada a empresas multinacionales, hospitales y corporativos (B2B Enterprise).

Para garantizar máxima conversión de cuentas corporativas:

- **Experiencia Inicial (Low Friction Onboarding)**: El usuario explora el simulador del producto y la arquitectura en vivo sin barreras.
- **Tour Guiado B2B**: Overlay interactivo que lleva al decisor (HR Lead / VP of People) a probar el _Policy Builder_, la _Calculadora Fiscal_ y la _Garantía SLA 99.99%_.
- **Prueba de Valor Inmediata (Proof of Value)**: Generación instantánea de propuestas comerciales en PDF, estimación de deducción fiscal (IVA/ISR) y prueba del motor en tiempo real.

---

## 2. Inventario de Dependencias, Conectores e Integraciones Necesarias

| Categoria                        | Servicio / Herramienta                                        | Rol en Producción                                                                                                            | Estado Actual / Acción Requerida                                                                                                                                  |
| :------------------------------- | :------------------------------------------------------------ | :--------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pasarela de Pagos**            | **Mercado Pago Enterprise** / **Stripe B2B**                  | Procesamiento de suscripciones recurrentes en LATAM (ARS, MXN, BRL) y Global (USD, EUR).                                     | Simulado con UI interactiva. Requiere SDK `@mercadopago/sdk-react` o `stripe-node` en backend productivo con llaves de webhook (`LIVE_MERCADOPAGO_ACCESS_TOKEN`). |
| **Identidad & SSO**              | **Okta / Microsoft Entra ID / Google Workspace**              | Autenticación Zero Trust vía SAML 2.0 y aprovisionamiento automático SCIM v2.0.                                              | Estructura de metadatos XML y asignación RBAC implementada en UI. Requiere passport-saml / `@node-saml/node-saml` en backend.                                     |
| **Motor de Cómputo Pesado**      | **Rust Sidecar Daemon / WebAssembly (Wasm)**                  | Ingesta masiva de telemetría, encriptación AES-256-GCM y cálculo de matrices de riesgo de burnout con latencia < 1ms.        | Simulación en vivo y especificación Wasm/Rust lista (`RustAgentBridge.tsx`). Para producción: Compilar binario Rust `byebut-agent-rs` para Cloud Run Sidecar.     |
| **Notificaciones de Incidentes** | **Slack Webhooks / Microsoft Teams / PagerDuty / Twilio SMS** | Árboles de escalado automático cuando se activa la Alerta Crítica de Burnout.                                                | Simulador de protocolos activo (`IncidentResponseProtocol.tsx`). En producción: Axios/Node fetch hacia `https://hooks.slack.com/services/...` o Twilio API.       |
| **Sostenibilidad ESG / CO₂**     | **Calculadora de Huella de Carbono & Reportes CSRD/GRI**      | Cuantificación de toneladas métricas de CO₂ evitadas por reducción de commuting y ahorro energético digital de data centers. | Módulo interactivo desplegado (`CarbonFootprintImpactModule.tsx`) con emisión de Certificados Verdes ESG descargables.                                            |
| **Base de Datos**                | **PostgreSQL (Cloud SQL / Supabase) + Firestore**             | Almacenamiento relacional de facturación/roles e historial inmutable de telemetría anonimizada.                              | Esquemas DDL SQL y Firestore JSON definidos. Requiere habilitar Cloud SQL PostgreSQL en GCP.                                                                      |
| **Linter & Calidad**             | **ESLint + TypeScript Strict**                                | Prevención de deuda técnica por tipos amorfos (`any`).                                                                       | Configurado y verificado sintácticamente.                                                                                                                         |

---

## 3. Matriz de Deuda Técnica & Plan de Mitigación

1. **Estado en Memoria Client-Side (React State)**:
   - _Riesgo_: Actualmente las selecciones de roles, simulaciones fiscales y logs de actividad se refrescan al reiniciar el navegador.
   - _Solución_: Conectar los componentes a los endpoints `/api/v1/enterprise/*` proxies hacia PostgreSQL / Firestore con persistencia inmutable.

2. **Validación de Webhooks HMAC**:
   - _Riesgo_: Firmas simulación en UI.
   - _Solución_: Enforzar middleware en Express/Rust `crypto.createHmac('sha256', secret)` antes de procesar payloads de Mercado Pago u Okta.

3. **Anonimización Biométrica Rigurosa**:
   - _Riesgo_: Cumplimiento estricto GDPR Art. 32 / LGPD Art. 13.
   - _Solución_: Hashear identificadores de empleados (`SHA-256(user_id + salt_diario)`) antes de guardar métricas de pausas o mensajes nocturnos.

---

## 4. Plan de Acción Paso a Paso para Despliegue a Producción

1. **Paso 1: Configurar Credenciales de Integración (Variables de Entorno)**
   - Declarar variables en `.env.example`:
     - `MERCADOPAGO_ACCESS_TOKEN`
     - `SAML_IDENTITY_PROVIDER_URL`
     - `SLACK_WEBHOOK_EMERGENCY_URL`
     - `RUST_AGENT_SIDECAR_ENDPOINT`
2. **Paso 2: Activar Base de Datos Cloud SQL (PostgreSQL)**
   - Desplegar la instancia PostgreSQL para persistir organizaciones, sub-filiales y árboles de respuesta ante incidentes.
3. **Paso 3: Desplegar el Sidecar Daemon de Rust**
   - Compilar `byebut-agent-rs` usando `cargo build --release` y ejecutar como sidecar container en Cloud Run junto a la app principal Node.js.
4. **Paso 4: Certificación de Cumplimiento GDPR / LGPD**
   - Habilitar el pipeline de atención a Solicitudes de Titulares de Datos (DSR / ARCO) con exportación directa en JSON/PDF.
