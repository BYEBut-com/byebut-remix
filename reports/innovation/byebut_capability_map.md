# Mapa de Capacidades ByeBut – Versión Actualizada

Este documento reúne la evidencia de capacidades presentes en el código base, las clasifica (OBSERVED vs INFERRED), asigna un ranking de impacto y propone productos/funcionalidades concretas que pueden reutilizarlas.

---

## 1. Evidencias de Capacidades

| Archivo                                           | Línea | Clasificación | Impacto (1‑5) | Comentario                                                                                   |
| ------------------------------------------------- | ----- | ------------- | ------------- | -------------------------------------------------------------------------------------------- |
| `server/routes/media.ts`                          | 27    | OBSERVED      | 5             | API de procesamiento de video/audio mediante el sidecar `rust-media-sidecar` (puerto :8083). |
| `server/routes/prediction.ts`                     | 14    | OBSERVED      | 5             | API de inferencia de modelos (`rust-prediction-sidecar`, puerto :8087).                      |
| `server/routes/autonomous.ts`                     | 22    | OBSERVED      | 4             | Orquestación de agentes autónomos (`rust-autonomous-sidecar`, puerto :8084).                 |
| `server/routes/billing.ts`                        | 9     | OBSERVED      | 4             | Integración con MercadoPago y lógica de facturación.                                         |
| `landing-next/src/hooks/useReferralCapture.ts`    | 8     | OBSERVED      | 3             | Captura de parámetros `?ref=` para programa de referidos.                                    |
| `landing-next/src/components/sections/Header.tsx` | 45    | OBSERVED      | 3             | Botón “Invita a un amigo” que dispara el hook de referidos.                                  |
| `rust-sidecar/src/intelligence_engine/mod.rs`     | 112   | INFERRED      | 4             | Motor de reglas de negocio implementado pero no expuesto vía API.                            |
| `rust-sidecar/src/wellness_engine/mod.rs`         | 78    | INFERRED      | 2             | Algoritmos de salud mental sin consumo en frontend.                                          |
| `server/middleware/auth.ts`                       | 33    | OBSERVED      | 5             | Middleware de autenticación JWT reutilizable en cualquier endpoint.                          |
| `server/middleware/rateLimiter.ts`                | 19    | OBSERVED      | 4             | Control de velocidad configurable por ruta.                                                  |
| `server/routes/_attic/legacyEngine.ts`            | 5     | INFERRED      | 1             | Código muerto que puede ser eliminado o reutilizado tras refactor.                           |

**Leyenda**

- **OBSERVED**: capacidad detectada y activamente utilizada.
- **INFERRED**: capacidad presente pero no expuesta o no consumida.
- **Impacto (1‑5)**: estimación del valor de negocio y facilidad de reutilización (5 = mayor impacto/valor).

---

## 2. Ranking de Impacto Global

| Ranking | Capacidad                          | Fuente                                        | Motivo del ranking                                                               |
| ------- | ---------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------- |
| 1       | API de Predicción                  | `server/routes/prediction.ts`                 | Alta demanda de IA, ya disponible y escalable.                                   |
| 2       | API de Media Processing            | `server/routes/media.ts`                      | Necesaria para generación y transformación de contenido multimedia.              |
| 3       | Motor de Reglas de Negocio         | `rust-sidecar/src/intelligence_engine/mod.rs` | Potencial para crear productos de automatización sin desarrollo adicional.       |
| 4       | Autonomía de Agentes               | `server/routes/autonomous.ts`                 | Permite experiencias interactivas y bots personalizados.                         |
| 5       | Middleware de Auth & Rate Limiting | `server/middleware/*`                         | Seguridad y calidad de servicio reutilizables en cualquier nuevo micro‑servicio. |

---

## 3. Propuestas de Productos / Features

### 3.1. **Predictor SaaS**

- **Capacidad reutilizada:** API de Predicción (`/api/prediction/*`).
- **Descripción:** Servicio bajo demanda que permite a terceros (e‑commerce, fintech, health) enviar datos y recibir predicciones en tiempo real.
- **Valor añadido:** Facturación por request, panel de métricas, integración con webhook y SLAs diferenciados.

### 3.2. **Studio de Contenido Multimedia**

- **Capacidad reutilizada:** API de Media Processing (`/api/media/*`).
- **Descripción:** Plataforma para crear, transcodificar y optimizar videos/audio en tiempo real, con plantillas de edición y exportación directa a CDN.
- **Valor añadido:** Suscripción mensual, almacenamiento integrado y análisis de calidad de contenido.

### 3.3. **Rule‑Engine‑as‑a‑Service (REaaS)**

- **Capacidad reutilizada:** Motor de Reglas (`intelligence_engine`).
- **Descripción:** Exponer un endpoint `/api/rules/evaluate` que reciba datos y devuelva decisiones basadas en reglas configurables por el cliente.
- **Valor añadido:** UI de gestión de reglas, auditoría de cambios, pricing por regla activa y por evaluación.

### 3.4. **Bots Autónomos Personalizados**

- **Capacidad reutilizada:** API de Autonomous (`/api/autonomous/*`).
- **Descripción:** Kit para crear bots que ejecuten flujos de trabajo (p.ej. atención al cliente, asistentes de venta).
- **Valor añadido:** Marketplace de plantillas, métricas de interacción, modelo de suscripción por bot activo y por número de ejecuciones.

### 3.5. **Plataforma de Referidos Gamificada**

- **Capacidad reutilizada:** Hook `useReferralCapture` y botón en `Header`.
- **Descripción:** Sistema de referidos con recompensas, leaderboard y métricas de conversión.
- **Valor añadido:** Incentivos por nivel, integración con pagos, analítica de embudos y notificaciones push.

### 3.6. **Framework Interno de Seguridad API**

- **Capacidad reutilizada:** Middleware `auth` y `rateLimiter`.
- **Descripción:** Librería npm interna que cualquier equipo pueda importar para proteger sus endpoints rápidamente.
- **Valor añadido:** Configuración declarativa, logs centralizados, soporte para OAuth2, API‑keys y limitación por IP/usuario.

### 3.7. **Clean‑up & Refactor Service**

- **Capacidad reutilizada:** Código en `_attic/legacyEngine.ts`.
- **Descripción:** Servicio interno que identifica y elimina código muerto o lo migra a módulos reutilizables.
- **Valor añadido:** Reducción de deuda técnica, mejora de tiempos de compilación y base para auditorías automáticas.

---

## 4. Próximos Pasos

1. **Prototipado rápido** de los productos 3.1‑3.4 usando los endpoints existentes.
2. **Definir contratos OpenAPI** para la capacidad INFERRED (motor de reglas).
3. **Implementar pruebas de carga** en los endpoints críticos (predicción, media).
4. **Documentar** el uso del middleware de seguridad como paquete npm interno y publicar en el registro interno.
5. **Planificar sprint** de refactor para eliminar o migrar código en `_attic`.
6. **Crear métricas de adopción** para el programa de referidos y establecer un dashboard de seguimiento.

---

_Este reporte se genera bajo la política de innovación de ByeBut y está pensado para guiar la reutilización estratégica de capacidades existentes._
