---
name: byebut-service-wiring
description: Sigue una funcionalidad de ByeBut Remix entre interfaz, autenticación, API, sidecars, datos y salidas. Úsala para descubrir llamadas faltantes, contratos rotos, persistencia o resultados que nadie consume; no para una auditoría completa del producto.
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# Trazador de Conexiones ByeBut

Traza una función concreta de punta a punta y determina dónde se corta, qué evidencia vuelve y quién la consume. Trabaja desde el código y los servicios activos; responde en español.

## Recorrido

1. Define la entrada y el resultado esperado con los archivos/rutas que menciona el usuario. Encuentra el componente que inicia el flujo y sigue sus llamadas a través de imports, hooks, rewrites, proxies, routers, sidecars y persistencia.
2. En cada salto anota caller, path/método, payload, autenticación/autorización, timeout/reintentos, respuesta/error y consumidor posterior. Distingue rutas ejecutadas, rutas de proxy, URL rewrite, jobs y mensajes del event bus.
3. Comprueba si el dato se guarda o solo vive en memoria; sigue su `task_id`, usuario, repo o correlation ID cuando exista. Busca handlers que reciben pero descartan la salida, tareas async que no se consultan y feedback que corre en segundo plano.
4. Verifica hallazgos concretos en el runtime adecuado. Usa scanners como generadores de candidatos: antes de marcar una ruta “sin caller”, revisa alias, rewrite de Next, llamada indirecta, webhook y eventos. Antes de marcar un módulo muerto, comprueba entrypoint, declaración de módulo y wiring de runtime.
5. Comprueba auth y contrato en ambos lados: quién puede invocar la ruta, dónde se valida la sesión y dónde se agrega una credencial interna. Nunca filtres secretos de `.env` ni traslades claves al navegador.
6. Propón el cambio mínimo que complete el flujo y deja un criterio verificable por salto, por ejemplo: respuesta visible en UI, estado persistido después de reinicio o una llamada protegida con el usuario correcto.

## Presentación

Devuelve una tabla con columnas: capa, implementación, caller, endpoint/contrato, persistencia, consumidor y evidencia/estado. Marca cada vínculo como verificado, incompleto, no disponible o inferido. Acompaña con un esquema breve si la cadena tiene varios servicios.

No concluyas que una conexión funciona solo porque ambas piezas existen. No reportes falsos positivos de búsquedas textuales como rutas o imports ausentes hasta validar el grafo real. Si el alcance deriva a una auditoría general, usa `byebut-stack-observer`; si necesita una medición de agentes, usa `byebut-swarm-evaluator`.
