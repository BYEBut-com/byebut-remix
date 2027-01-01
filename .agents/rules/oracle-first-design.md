# Regla: Oracle-First Design (consultar al oráculo antes de decidir)

> Doctrina de FLUJO DE TRABAJO. Antes de implementar, construir o tomar una
> decisión de diseño, la consulta pasa primero por la capa de predicción /
> oráculo (:8087). El oráculo devuelve la respuesta de diseño más específica,
> mejorada y reordenada por datos — no por intuición.
>
> Pedido del usuario (2026-12-13): "cada vez que se necesite implementar algo,
> la consulta tiene que realizarse pasando por esas tres fases: consumidor
> primario, segunda superficie, fases reordenadas — el oráculo y el predictor
> nos dan la respuesta de diseño más específica, mejorada, reordenada".

## La pregunta única

> **¿Antes de escribir código o decidir arquitectura, consulté qué dicen los
> datos vivos del dominio?**

## Qué es "el oráculo" en este repo

`rust-prediction-sidecar` (:8087) — la capa predictiva transversal que todos
los verticales ya consumen:

| Superficie                          | Qué aporta                                             |
| ----------------------------------- | ------------------------------------------------------ |
| `/api/v1/business/oracle/status`    | Estado del business oracle                             |
| `/api/v1/business/predictions`      | Predicciones de negocio registradas                    |
| `/api/v1/business/outcomes`         | Outcomes reportados (POST/GET) — el loop de feedback   |
| `/api/v1/predictions/*`             | Domain predictors + ensemble forecaster                |
| `/api/v1/predictions/ml/*`          | Estado/retrain del backend ML                          |
| `api/oracles/*`                     | Conectores de datos vivos (clima, finanzas, energía, geo) |
| `api/market_data`                   | Datos de mercado                                      |

## Reglas duras

1. **Consultar antes de decidir diseño**: si la tarea toca un dominio con
   predictor (pricing, energía, finanzas, predicción de bugs, mercado),
   pegarle al endpoint relevante de :8087 ANTES de proponer arquitectura.
   El resultado del oráculo puede reordenar la solución — obedecerlo cuando
   los datos lo justifiquen, no ignorarlo por inercia del plan.
2. **El oráculo informa, no veta**: su output es una fuente con freshness
   (lente 2 de KeepHonest). Si está caído, stale o sin datos del dominio,
   declararlo (`oracle_unavailable` / `sin_datos`) y seguir con la verdad de
   disco — no bloquear la tarea ni inventar la consulta.
3. **Outcome loop**: si la decisión tomada después se puede medir, reportar
   el outcome a `/api/v1/business/outcomes` (o el endpoint de feedback del
   dominio) para que el predictor aprenda. Diseño → predicción → medición.
4. **No oráculo para lo trivial**: cambios mecánicos (rename, typo, wiring
   ya especificado) no necesitan consulta. La regla aplica a **decisiones**:
   qué construir, cómo estructurarlo, qué priorizar.
5. **El oráculo no reemplaza al humano**: decisiones de producto, pricing,
   scope y trade-offs de negocio siguen siendo del usuario (§7 AGENTS.md).
   El oráculo reduce la incertidumbre técnica, no la autonomía.

## Cuándo aplica (checklist mental)

- Nueva feature en un vertical con datos → consultar predictor del dominio.
- Decisión entre dos arquitecturas → ver si el oráculo tiene outcomes que
  favorezcan una.
- Priorización de pendientes → cruzar con predicciones de impacto/riesgo.
- El math engine (`docs/MATH_PRIMITIVES_ENGINE_SPEC.md`) es la evolución
  natural: primitivas cuantitativas que el oráculo consume directo.

## Relación con otras reglas

- `three-lenses-verification.md`: el output del oráculo es un claim con
  fuente y freshness — se cita, no se cree ciegamente.
- `session-direction.md`: el humano puede exigir la consulta explícitamente;
  el agente la ejecuta por defecto en decisiones de diseño.
- AGENTS.md §2 (fuentes de verdad): el oráculo es fuente VIVA pero time-varying
  — gana sobre docs viejas, pierde contra código LIVE cuando contradicen.

## CLI canónico (2026-12-31)

`npm run oracle:ask -- <cmd>` (`scripts/oracle/ask.mjs`) — wrapper sobre :8087
con auth SIDECAR_API_KEY leída de .env (sin exponerla). Comandos:
`status`, `predict`, `outcomes`, `report`. HMAC no requerido en dev
(`SIDECAR_REQUIRE_HMAC` off por defecto). Si el oráculo está caído:
declarar `oracle_unavailable` y seguir con disco (regla §2).
