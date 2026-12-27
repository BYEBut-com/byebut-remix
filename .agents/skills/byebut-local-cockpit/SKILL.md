---
name: byebut-local-cockpit
description: Comprueba cómo iniciar y abrir ByeBut Remix en una máquina local, incluido el panel del enjambre, sus puertos y su autenticación. Úsala para localhost, scripts de arranque, favoritos o preguntas sobre un ejecutable; no para desplegar el producto.
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# Panel Local ByeBut

Ayuda a usar ByeBut localmente sin confundir una página web local con un producto publicado o una app de escritorio. Inspecciona el launcher y responde en español.

## Comprobar el arranque

1. Lee `package.json`, los scripts bajo `scripts/setup/`, el asignador de puertos y la configuración de cada servicio. No supongas que `dev`, `dev:all` o un supervisor levanta todos los sidecars.
2. Para la página solicitada, enumera sus dependencias reales: frontend, API, sidecar, predictor, DB/cache y autenticación. Contrasta cada una con salud local y puerto efectivo; si el puerto es dinámico, toma el valor del launcher en ejecución.
3. Revisa qué datos locales exige el launcher y si evita servicios remotos. Comprueba si la página carga sin sesión, si sus endpoints requieren usuario/admin y si existe un proveedor local de autenticación. Un HTTP 200 de la página no demuestra que funcionen sus datos protegidos.
4. Antes de arrancar servicios, detecta los que ya existen y reutiliza solo si están sanos y ejecutan el binario esperado. Antes de detener/reiniciar un sidecar, averigua si perderás tareas, métricas en memoria, locks o eventos pendientes; preserva o recupera esos datos primero.
5. Informa el comando concreto, la terminal que debe permanecer abierta, la URL/puerto, login requerido, servicios faltantes y cómo detenerlos según el script. No expongas claves, JWT ni valores del entorno.

## Navegador o ejecutable

- Para el dashboard local, normalmente alcanza con abrir su URL en el navegador y guardarla en Favoritos; no se necesita un `.exe` solo para evitar escribir `localhost`.
- Si piden un acceso directo de un clic, verifica que el arranque también levante las dependencias, espere health checks, use la autenticación correcta y abra el puerto actual. Un enlace guardado no inicia el backend.
- Si piden una app de escritorio, explica los servicios que igualmente necesita. No empaquetes Electron/Tauri ni cambies el modelo de autenticación salvo que lo pidan expresamente y exista un plan concreto de distribución local.

Para un diagnóstico completo de las capas usa `byebut-stack-observer`. Para seguir una llamada entre capas usa `byebut-service-wiring`.
