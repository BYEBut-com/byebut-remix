# Sistema de adquisición y contenido editorial

## Objetivo

Construir una máquina de adquisición que priorice mensajes claros, contenido útil y lead capture real, sin depender de copy inflado ni anuncios que prometen más de lo que entregar.

## 1) Mapa de canales

| Canal                      | Audiencia                    | Mensaje principal                                             | CTA                           | Responsable           |
| -------------------------- | ---------------------------- | ------------------------------------------------------------- | ----------------------------- | --------------------- |
| SEO + contenido editorial  | Padres con ansiedad digital  | Reducir la batalla por la pantalla sin violencia ni conflicto | Leer guía / suscribirse       | Marketing + editorial |
| Redes sociales y comunidad | Familias con dudas prácticas | No hace falta vigilar todo; hace falta estructura             | Ver caso / CTA a prueba       | Community + growth    |
| Partners y escuelas        | Comunidades especialistas    | La salud digital se aprende con estructura                    | Solicitar demo / piloto       | Sales + institutional |
| Referidos                  | Personas ya resueltas        | La clave es reglas claras y apoyo persistente                 | Compartir + activar descuento | Lifecycle + community |

## 2) Regla de mensaje

Cada canal debe comunicar una promesa concreta:

- reducir el conflicto familiar
- sostener hábitos sin vigilancia invasiva
- mejorar la estructura del uso digital
- convertir el problema en una rutinas priorizadas

No se venden “controles totales” ni promesas de vigilancia sin contexto.

## 3) Editorial del blog

El blog debe sostener la adquisición con contenido útil, relevante y verificable:

- guías prácticas para padres
- análisis de bienestar digital
- estudios de uso y hábitos saludables
- casos reales de familias y escuelas
- piezas de newsletter con CTA clara

La estructura recomendada por artículo:

1. Hook real con problema cotidiano
2. Causa y contexto
3. Recomendación accionable
4. CTA a lead capture o recurso relacionado
5. CTA final a prueba/demo si corresponde

## 4) Funnel de lead

1. Top: contenido útil, agregación de valor
2. Middle: capturar email con recurso superior
3. Bottom: prueba, demo o plan guiado
4. Retention: seguimiento y comunidad

## 5) CRM y lead capture

La regla operativa es hybride:

- persistencia local en caso de que no haya CRM activo
- envío a CRM solo si está habilitado por configuración
- segmentación por fuente y intención
- no romper la UX ni la conversión por depender de una integración external

## 6) KPI clave

- CTR orgánico por contenido
- leads calificados por fuente
- tasa de alta intención desde newsletter
- trial conversion
- retención del primer mes

## 7) Ejecución comercial operativa

La capa comercial debe dejar de ser narrativa y pasar a ser ejecutable. El flujo recomendado es:

1. CTA por segmento: familias, escuelas y enterprise con mensaje y oferta adaptados
2. Lead capture con fallback local si el CRM está caído
3. Nurture por intención y activación, no por volumen
4. Métricas de CAC, activación y retención como source of truth del crecimiento

La estructura activa debe estar en:

- landing-next/src/data/commercialExecution.ts
- landing-next/src/components/sections/CommercialExecution.tsx
- landing-next/src/components/sections/AcquisitionSystem.tsx
- landing-next/src/lib/lib/crmIntegration.ts

## 8) Estado recomendado

Este sistema debe ser la fuente de verdad del crecimiento, y no una “idea” de marketing. La infraestructura mínima para operar está en:

- landing-next/src/data/acquisitionSystem.ts
- landing-next/src/data/commercialExecution.ts
- landing-next/src/components/sections/AcquisitionSystem.tsx
- landing-next/src/components/sections/CommercialExecution.tsx
- landing-next/src/lib/lib/crmIntegration.ts
