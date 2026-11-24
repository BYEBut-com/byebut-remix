# STUBS Phase-1 — rust-dev-core-gateway

Los siguientes módulos son stubs Phase-1: compilan y están declarados en `lib.rs`, pero **no están listos para producción** (devuelven 501, `Vec::new()` o no-ops). Marcados con `// STUB Phase-1: ... — no listo para producción` en cada archivo.

| Stub              | Archivo                            | Qué falta para implementarlo                                                                                                                                                                                                                                   |
| ----------------- | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WebSocket Hub     | `src/api/websocket.rs`             | Upgrade WebSocket real (actix-web-actors / `ws` crate) en `/gateway/ws`: canal de telemetría en vivo del gateway (health de upstreams, cache hits, índice de deuda, eventos NEXUS/CHRONOS). Hoy `ws_handler` devuelve `501 Not Implemented`.                   |
| Backend Parser    | `src/inspector/backend_parser.rs`  | Parser real de rutas backend → `DiscoveredBackendRoute`: recorrer `server/routes/*.ts` (Express), handlers Actix de los sidecars Rust y routers FastAPI. `BackendParser::scan_directory()` devuelve siempre `Vec::new()`.                                      |
| Frontend Parser   | `src/inspector/frontend_parser.rs` | Scanner AST/regex de rutas frontend (p.ej. `landing-next/src`, app router de Next) → `DiscoveredFrontendRoute`. `FrontendParser::scan_directory()` devuelve siempre `Vec::new()`.                                                                              |

**Notas**

- Los parsers (backend/frontend) alimentan `RouteInspector::inspect_coverage()` y `RouteCoverageGraph` — hoy reporta 0 rutas por ambos lados, así que la cobertura FE↔BE siempre es vacía.
- Ningún stub tiene wiring en `main.rs` salvo `ws_handler` (ruta `/gateway/ws` → 501). Los structs `BackendParser`, `FrontendParser` están declarados en sus `mod.rs` pero nadie los instancia — al implementarlos hay que conectarlos al arranque del gateway.
- `BuildWatcher`, `CachePrefetcher` y `DebtFileWatcher` fueron eliminados (archivos stub nunca declarados en `mod.rs`, sin consumidores). Si se retoman, hay que re-crearlos y declararlos.
