# Embudo de Ventas Enterprise & Captura de Leads

Este documento detalla la arquitectura, contratos, flujo de conversión y observabilidad del embudo de ventas Enterprise y Colegios de ByeBut.

---

## 1. Visión General & Flujo de Conversión

El embudo Enterprise permite capturar prospectos corporativos y redes educativas de forma confiable, con reintentos automáticos, fallback local de cero pérdida de leads y activación autoservicio inmediata mediante pasarela de pago.

````mermaid
flowchart TD
    A["Landing /enterprise"] --> | Selección de Plan | B["Formulario /contact?type=enterprise&plan=..."]
    B --> | Query Param Validado | C["Autocompletado Automático"]
    B --> | Query Param Inválido | D["Aviso Amigable + Fallback a enterprise-custom"]

    B --> | Envío de Lead | E["POST /api/leads"]
    E --> | Reintentos con Backoff | F{"¿CRM Disponible?"}
    F --> | Sí | G["Sync a HubSpot / Salesforce / Custom"]
    F --> | No / Timeout | H["Almacenamiento Local Seguro (0% Lead Loss)"]

    E --> I["Métricas Prometheus (/api/metrics)"]

    B --> | Banner Autoservicio | J["Botón: Pagar Licencia Online"]
    J --> K["GlobalUniversalCheckoutModal"]
    K --> | Plan Enterprise | L["POST /api/checkout (Mercado Pago, Stripe, Pix, Cripto)"]
    L --> I

```text
---

## 2. Contrato de URLs y Parámetros

### 2.1 `/contact` Query Parameters

| Parámetro | Valores permitidos                                                                     | Comportamiento                                                                          |
| --------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `type`    | `enterprise` \ | `schools`                                                              | Establece el segmento en el formulario y personaliza los textos (Colegios vs Empresas). |
| `plan`    | `enterprise-startup` \ | `enterprise-scaleup` \ | `enterprise-custom` \ | `schools-pilot` | Autocompleta el menú desplegable del plan de interés.                                   |

**Validación y Fallback:**

- Si `plan` coincide con uno de los valores permitidos, se selecciona inmediatamente.
- Si `plan` no coincide o está mal formado, el formulario selecciona `enterprise-custom` por defecto y muestra un aviso amigable no intrusivo al usuario.
- Si `plan` está ausente, selecciona `enterprise-custom` (o `schools-pilot` si `type=schools`).

### 2.2 Enlaces desde `/enterprise`

- **Plan Startup (50-200 empleados)**: `/contact?type=enterprise&plan=enterprise-startup`
- **Plan Scale-Up (201-500 empleados)**: `/contact?type=enterprise&plan=enterprise-scaleup`
- **Plan Enterprise (> 500 empleados)**: `/contact?type=enterprise&plan=enterprise-custom`
- **CTAs de Demo**: `/contact?type=enterprise&plan=enterprise-custom`

---

## 3. Resiliencia y Política de Reintentos CRM

La integración con CRM se encuentra centralizada en [`src/lib/lib/crmIntegration.ts`](file:///c:/Users/byebu/Desktop/ByeBut%20Remix/landing-next/src/lib/lib/crmIntegration.ts).

### 3.1 Función `retrySubmitLead`

```typescript
export async function retrySubmitLead(
  leadData: LeadData,
  maxRetries: number = 3,
  initialDelayMs: number = 300
): Promise<{ success: boolean; attempts: number; error?: string; storedLocally: boolean }>;

```text
- **Algoritmo de back-off exponencial**: `delay = initialDelayMs * 2^(attempt - 1)` (ej. 300ms, 600ms, 1200ms).
- **Persistencia local preventiva**: Antes de iniciar la petición de red, los leads se guardan en el almacenamiento local para garantizar **0% de pérdida de prospectos** ante caídas totales del backend.
- **Logging estructurado**: Advertencias detalladas en cada reintento con número de intento y tiempo de espera antes del reintento.

---

## 4. Observabilidad y Métricas Prometheus

El sistema exporta métricas en formato estándar de texto Prometheus (v0.0.4) a través de `GET /api/metrics`.

### 4.1 Métricas Clave

| Métrica                                            | Tipo    | Descripción                                                    |
| -------------------------------------------------- | ------- | -------------------------------------------------------------- |
| `lead_submission_success`                          | Counter | Total de envíos de leads procesados con éxito.                 |
| `lead_submission_failure`                          | Counter | Total de envíos de leads fallidos (validación o red).          |
| `checkout_intent_success`                          | Counter | Total de intenciones de checkout generadas satisfactoriamente. |
| `checkout_failure`                                 | Counter | Total de intentos de checkout fallidos.                        |
| `byebut_enterprise_inquiries_total{segment, plan}` | Counter | Segmentación por plan y tipo de organización.                  |

### 4.2 Endpoint `/api/metrics`

- **Ruta**: [`landing-next/src/app/api/metrics/route.ts`](file:///c:/Users/byebu/Desktop/ByeBut%20Remix/landing-next/src/app/api/metrics/route.ts)
- **Autenticación**: Abierto por defecto para scraping interno. Opcionalmente configurable mediante la variable de entorno `METRICS_BEARER_TOKEN`.

---

## 5. Pruebas y Verificación

### Tests Unitarios (Vitest)

```bash
cd landing-next
npx vitest run tests/unit/crmIntegration.test.ts

```text
### Tests E2E (Playwright)

```bash
cd landing-next
npx playwright test e2e/enterprise-funnel.spec.ts

```text
### Type-Check

```bash
cd landing-next
npm run type-check

```text
---

## 6. Plan de Rollback

En caso de cualquier inconveniente:

1. Las rutas nuevas (`/api/checkout/intents`, `/api/metrics`) no modifican contratos previos de datos.
2. Si se requiere desactivar el banner autoservicio de compra, se puede ocultar con un feature flag o comentando el bloque en `src/app/contact/page.tsx`.
3. Para revertir cambios en Git: `git revert <commit-hash>`.
````
