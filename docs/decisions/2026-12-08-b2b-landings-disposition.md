# Decisión propuesta — Disposición de landings B2B

**Fecha**: 2026-12-08 · **Estado**: propuesta — decisión final del humano
**Alcance**: `landing-next/src/app/` landings públicas vs dashboards internos

## Contexto

Hoy **no existen landings públicas B2B** — solo 2 páginas públicas relacionadas:

- `/beds/onepager` — one-pager del estándar BEDS-2026 (energía/fleets) ✅ real
- `/beds/badge` — badge "Powered by BEDS" ✅ real

Las **12+ verticales B2B** (enterprise, government, healthcare, retail, fintech, logistics, manufacturing, legal, hospitality, nonprofit, sports, agro, energy) viven como **dashboards internos** en `/dashboard/*` con auth — un visitante B2B que llega a byebut.com no tiene dónde leer "qué ofrece ByeBut para mi industria".

## Opciones evaluadas

**A) Una landing pública por vertical** (12+ páginas): máximo SEO y targeting, pero 12× el trabajo de contenido/diseño y la mayoría quedarían flacas. Para una startup es sobre-inversión.

**B) Una sola landing B2B genérica** (`/enterprise` o `/for-business`): una página fuerte que presente el modelo (BEDS + verticales + pricing por seat/performance) y linkee al contacto/piloto. Barato, rápido, suficiente para validar demanda.

**C) Híbrido recomendado**: una landing B2B madre + one-pagers por vertical **generadas on-demand** cuando un vertical muestre tracción.

## Propuesta C — concreta

**Fase 1 (ahora, ~1 día)**:

1. Crear `/for-business` (o `/enterprise`) — landing pública única que:
   - Explique el pitch B2B en 1 pantalla: "Plataforma de eficiencia energética + ESG para tu industria".
   - Presente los **3 modelos de pricing reales** que ya existen en `packages/pricing`: seat-based (Corporate $8-10/seat), performance-based ($/kWh, $/tonCO₂), y hybrid (setup + mensual + share).
   - CTA único: "Solicitar piloto 30 días" (el piloto ya existe como concepto en BEDS onepager).
   - Link a `/beds/onepager` para el estándar técnico.
2. Mantener `/beds/*` como está (es el caso de uso más maduro).

**Fase 2 (cuando un vertical tenga señal)**:

- Generar one-pager por vertical **reusando el contenido del dashboard** correspondiente (los dashboards ya tienen los paneles/métricas — el one-pager es una versión pública de eso). No escribir 12 desde cero.

**Qué NO hacer**:

- No construir landings para verticales sin demanda validada (agro, sports, legal probablemente no son prioritarios).
- No exponer los dashboards internos — son producto, no marketing.

## Priorización sugerida de verticales (por madurez del backend)

| Vertical                                   | Madurez                                               | Prioridad landing                          |
| ------------------------------------------ | ----------------------------------------------------- | ------------------------------------------ |
| Energía/BEDS (fleets, DOOH, hotel, casino) | Alta — onepager ya existe, pricing por pantalla listo | ✅ Ya cubierta                             |
| Enterprise (ESG equipos, NFTs empleados)   | Media-alta — dashboards + NFT bulk-mint reales        | Alta — es la puerta de entrada B2B natural |
| Government                                 | Media — metrics endpoints existen                     | Media                                      |
| Healthcare/Retail                          | Media — dashboards comparten routes                   | Baja por ahora                             |
| Resto (fintech, logistics, legal, etc.)    | Dashboards shell                                      | Esperar señal                              |

## Riesgos

- Una landing genérica puede ser vaga → mitigar con pricing concreto (los números ya existen, eso diferencia).
- Empezar con too many verticales diluye el mensaje → por eso fase 1 es UNA página.

## Pasos si se aprueba

1. Brief de `/for-business` (copy en español+inglés, screenshots de dashboards, pricing table de `packages/pricing`).
2. Implementar página (reusar componentes de `/beds/onepager` y `/pricing`).
3. CTA → formulario de piloto o `contact`.
