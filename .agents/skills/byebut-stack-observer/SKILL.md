---
name: byebut-stack-observer
description: Mapea y audita la arquitectura completa de ByeBut Remix para producir un diagnóstico y un plan priorizado con evidencia. Úsala para revisiones integrales de frontend, backend, datos, sidecars y operación; para una sola conexión usa byebut-service-wiring.
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# Observador del Stack ByeBut

Revisa el sistema que existe en el disco y en los servicios disponibles. El resultado debe permitirle al usuario entender qué funciona, cómo se conecta, qué falta y cuál conviene que sea el siguiente paso. Responde en español.

## Flujo de trabajo

1. Lee el `AGENTS.md` vigente, los archivos de fuentes de verdad del repo y las instrucciones del dominio que realmente aplique. Contrasta docs con entrypoints, rutas montadas, scripts y servicios activos; registra contradicciones.
2. Delimita el alcance y levanta un mapa por capa: interfaz, login/autorización, API, base de datos y almacenamiento, sidecars, event bus, predicción y observabilidad. Para cada enlace busca caller, endpoint, autenticación, payload, consumidor, persistencia y manejo de fallos.
3. Verifica salud y datos en vivo solo en servicios locales o conectados y autorizados. Si un servicio no responde, márcalo como no verificado; no deduzcas que está roto por un scanner estático ni que está sano por existir su código.
4. Distingue mediciones reales, configuración, scaffolding, simulación, stubs y componentes huérfanos. No presentes un endpoint declarado o un módulo que compila como capacidad operativa si no está conectado y ejecutado.
5. Si el alcance exige evaluar agentes o predictores, deriva el detalle a `byebut-swarm-evaluator`. Si exige seguir una funcionalidad específica por varias capas, usa `byebut-service-wiring`. Si la pregunta es cómo abrir o iniciar el sistema local, usa `byebut-local-cockpit`.
6. Entrega hallazgos priorizados por impacto y evidencia. Incluye mapa visual si aclara relaciones, tabla de componentes/agentes, riesgos, dependencias, dueño probable y criterio de aceptación verificable. Separa hechos, inferencias y recomendaciones.

## Criterios

- Lee las métricas desde el productor y el consumidor reales. `null` o ausencia de muestras significa “sin datos”, no cero ni éxito perfecto.
- Registra alcance temporal, repo, tamaño de muestra, frescura y persistencia. No llames “impacto” a actividad técnica sin medir un resultado de producto.
- Antes de reiniciar procesos, limpiar estado o ejecutar reparación autónoma, comprueba qué información es volátil y cómo se recupera. Protege el historial que se usa para diagnosticar el sistema.
- No despliegues ni escribas en servicios externos salvo autorización explícita. No expongas secretos ni contenidos de `.env`.
- Para delegación usa `byebut-excellence`; para escrituras concurrentes usa `byebut-nervio`. No delegues cambios amplios si el plan no define rutas, evidencia, dependencias, criterios y forma de verificar.
- Valida los cambios autorizados con la prueba específica disponible y reporta bloqueos ajenos al alcance por separado.
