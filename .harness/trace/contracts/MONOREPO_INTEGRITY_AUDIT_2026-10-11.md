# Contract — Auditoría de integridad del repositorio — 2026-10-11

**Status**: ✅ COMPLETADO (2026-11-02) — Clippy estricto y los 885 tests activos del Sidecar pasan (2 ignorados); type-check y lint de landing-next pasan; requiere revisión manual del diff amplio y commitear nervio/ antes de integración.

## Goal

Auditar inconsistencias de CI y flujos de producto con impacto verificable, corregirlas con cambios acotados y pruebas focales, preservando cambios locales preexistentes.

## Non-goals

- No auditar seguridad ni inspeccionar secretos.
- No descartar ni revertir cambios locales preexistentes; no cambiar schema ni ejecutar deploys.
- No hacer una limpieza masiva de lints sin acotar ni afirmar cobertura integral del monorepo.

## Alcance de las correcciones

- Producer/consumer: scripts de `landing-next/package.json` y `server/package.json`; workflows versionados `.github/workflows/rust-ci.yml` y `.github/workflows/6-week-timeline-ci.yml`.
- Cambios: aliases de tests faltantes y Node 22 para satisfacer `next@16.3.4` (`>=20.9.0`). El workflow versionado `rust-ci.yml` ya ejecuta Cargo desde `rust-sidecar` e instala `clippy`/`rustfmt`.
- `.github/workflows/ci-cd.yml` está excluido por `.gitignore`; no forma parte de CI versionado y sus ediciones locales se descartaron.
- El workspace Rust tenía drift de formato en 477 archivos fuente rastreados. Se ejecutó `cargo fmt --all`; normalizó 463 archivos rastreados con diffs y fuentes Rust del workspace sin descartar cambios funcionales preexistentes.
- Routing WebAuthn: `landing-next/next.config.ts` ahora enruta `/api/v1/auth/webauthn/:path*` a Express antes del catch-all Rust; test de regresión en `landing-next/src/__tests__/next-config-rewrites.test.ts`.
- Deploy manual: eliminado el selector `staging/production` no consumido de `.github/workflows/railway-vercel-integrated-deploy.yml`; ese workflow publica en producción, mientras el selector prometía staging.
- `swarm-harness::build_trace` ahora recibe `TraceContext`, reduciendo argumentos y conservando sus campos/trazas.
- Durante la continuación se ejecutó `cargo clippy --fix` sobre el binario completo. Esto amplió el diff Rust de forma masiva (incluye formato previo y cambios automáticos, no separables con certeza del estado original); no se debe descartar ni revertir ningún archivo sin revisar su procedencia.
- Se corrigieron hallazgos Clippy locales: liberación del lock antes del `.await` en `generate_trend_content`, compilación de la regex fuera del loop, visibilidad interna de handlers y estado de `api::predictions`, y separaciones de atributos/doc comments.
- La continuación resolvió los diagnósticos restantes del target `byebut-sidecar`, incluyendo firmas con parámetros agrupados, `FromStr` para `AutonomyLevel`, inicialización de `GroupMetrics` y arreglos semánticamente equivalentes de iteración/módulos.
- `modules::security_scanner::tests::test_security_scan_with_secrets` reveló que la expresión para tokens `skr` solo reconocía el separador `-`, mientras el fixture usa `_`; ahora acepta ambos separadores y el test pasa.
- `tick_scheduler::tests::test_scheduler_graceful_stop` ahora comprueba también el resultado de la tarea Tokio, evitando ignorar un posible panic.
- El evaluador autónomo ya no lanza toda la suite Cargo para acciones que no modifican código; el mutador no intenta escribir un parche ficticio en una ruta hardcodeada y devuelve un rechazo explícito cuando falta una mutación concreta.
- `TestExecutor` resuelve la raíz del repositorio correctamente y en Windows invoca Cargo por el wrapper serial global.
- El verificador del workflow resuelve `landing-next` desde la raíz del repositorio, no desde el directorio de proceso; el test ejercita los scripts reales de type-check y lint.
- `CacheManager::get` libera el guard de DashMap antes de borrar entradas expiradas; sin eso el test de expiración quedaba bloqueado.
- La implementación Whisper se alineó con Candle 0.11: carga mediante `Whisper::load`, filtros mel reales empaquetados desde el ejemplo de Candle, IDs del tokenizer y proyección de logits del decoder. Se eliminaron filtros cero y tokens hardcodeados; la entrada ahora valida canal, frecuencia, longitud y muestras finitas.
- El cliente DRP del navegador usa `authenticatedFetch` y Next.js enruta `/api/v1/drp/*` al proxy Express autenticado antes del catch-all del Sidecar; una prueba asegura destino y orden de la regla.
- `rust-sidecar/crates/nervio/` estaba ignorado por `.gitignore`, aunque `rust-sidecar/Cargo.toml` lo lista como miembro y dependencia del workspace. Se retiró esa exclusión; los 24 archivos aparecen ahora como no rastreados y necesitan incluirse en un commit para que el workspace funcione en un checkout limpio. No se stagearon ni se commitearon.
- Conservación: no se reemplazan los contracts anteriores ni se ejecutan deploys.

## Aceptación

- `npm --prefix landing-next run test -- src/__tests__/video-streaming-client.test.ts` — PASS, 1 archivo / 14 tests.
- `npm --prefix server run test:unit -- server/services/autonomousBridge.test.ts` — PASS, 1 archivo / 2 tests.
- Parseo YAML de los workflows versionados Rust y 6-week — PASS.
- Verificación JSON de manifests/scripts — PASS.
- `git diff --check` sobre los archivos de esta tarea — PASS.
- `cargo fmt --all -- --check` — PASS después de normalizar otra vez con `cargo fmt --all`.
- `cargo check --bin byebut-sidecar` — PASS.
- `cargo test --lib modules::drp_orchestrator::tests` — PASS, 9 pruebas.
- `git diff --check -- rust-sidecar` — PASS.
- `cargo clippy --bin byebut-sidecar --no-deps` — PASS con warnings preexistentes.
- `cargo test -p swarm-harness` — PASS, 6 pruebas.
- `cargo clippy -p swarm-harness -- -D warnings` — PASS.
- Histórico: `cargo clippy --bin byebut-sidecar -- -D warnings` pasó de 418 a 104 diagnósticos durante las primeras iteraciones; ese resultado quedó superado por el PASS final registrado abajo.
- `cargo check --bin byebut-sidecar` — PASS tras los arreglos focales (con warnings previos de visibilidad y código sin uso, algunos corregidos después).
- `cargo test -p swarm-harness` — PASS, 6 pruebas tras las correcciones focales.
- `cargo test -p nervio` — PASS, el crate compila; no contiene pruebas unitarias/doc tests.
- `npm --prefix landing-next run type-check` — PASS.
- `npm --prefix landing-next run test -- src/__tests__/next-config-rewrites.test.ts` — PASS, 1 prueba.
- Parseo YAML de `.github/workflows/railway-vercel-integrated-deploy.yml` — PASS.
- `git diff --check` — PASS en los archivos rastreados de esta corrección.
- El workflow versionado Rust declara explícitamente `rustfmt` y `clippy`; la prueba local confirmó que `rustfmt` faltaba en el toolchain original.
- Verificación final de continuación: `cargo fmt --all -- --check` — PASS; `cargo clippy --bin byebut-sidecar -- -D warnings` — PASS; `cargo test --lib test_security_scan_with_secrets` — PASS (1); `cargo test --lib test_scheduler_graceful_stop` — PASS (1); `cargo check --bin byebut-sidecar` — PASS; `cargo test -p swarm-harness` — PASS (6); `cargo test -p nervio` — PASS (el crate no contiene tests).
- Resultado histórico antes de la última depuración: `cargo test --lib` — 861 PASS, 24 FAIL, 2 ignored de 887; la suite expuso y permitió corregir además el overflow aritmético determinista de `build_particles` y el fixture del umbral saludable de `LoadTestResults`.
- Verificación final de esta continuación: `cargo fmt --all -- --check` — PASS; `cargo clippy --bin byebut-sidecar -- -D warnings` — PASS; `cargo test --lib -- --test-threads=1` — PASS, 885 aprobados, 0 fallidos y 2 ignorados (887 en total, 124.52 s).
- Reparación Whisper: `rustfmt --edition 2021 --check src/speech/speech_to_text.rs` — PASS; `cargo clippy --bin byebut-sidecar -- -D warnings` — PASS; `cargo test --lib speech::speech_to_text::tests -- --test-threads=1` — PASS (3); `cargo test --lib -- --test-threads=1` — PASS, 889 aprobados, 0 fallidos y 2 ignorados (891 en total, 187.23 s).
- Proxy DRP frontend: `npm --prefix landing-next run test -- src/__tests__/next-config-rewrites.test.ts` — PASS (2 pruebas); `npm --prefix landing-next run type-check` — PASS; `npm --prefix landing-next run lint` — PASS.
- `npm --prefix landing-next run type-check` — PASS; `npm --prefix landing-next run lint` — PASS. Ambos comandos también se ejecutaron desde el test real del workflow del Sidecar.

## Pendiente

- No se ejecutaron los workflows completos ni deploys.
- El test de integración del backend depende de credenciales de prueba y servicios remotos.
- Los gates locales del Sidecar y su suite unitaria están verdes; 2 pruebas permanecen ignoradas por decisión del propio test suite.
- Los 24 archivos de `rust-sidecar/crates/nervio/` ahora son visibles para Git pero siguen sin rastrear. Para que el miembro del workspace funcione desde un checkout limpio, deben añadirse al cambio y quedar versionados.
- La inferencia Whisper real no se probó con modelo ni audio de extremo a extremo; la descarga de HuggingFace y la inferencia CPU quedan fuera de las pruebas unitarias locales.
- La configuración de red no se modificó: producción aún enlaza el Sidecar en `0.0.0.0`, y sus endpoints directos no heredan la autenticación del proxy Express. Se cerró el bypass desde el cliente DRP revisado, pero la exposición directa del Sidecar requiere aislar el servicio o autenticar sus rutas antes de considerarla resuelta.
- Los hallazgos estáticos de routing WebAuthn y selector staging quedaron corregidos, pero no se hicieron peticiones HTTP ni despliegues.
- El formateo y la pasada automática de Clippy alteraron cientos de archivos Rust. El diff total actual es amplio y debe revisarse por procedencia y semántica antes de integrar; no se conoce el estado inicial de cada archivo.
- `git diff --check` — PASS tras las últimas ediciones. En el corte previo a las correcciones Whisper/DRP había 510 archivos rastreados con diff y 48 sin seguimiento; esas cifras incluían trabajo previo y no atribuían procedencia.
- La auditoría del monorepo es parcial; rutas, schema, runtime Python y workflows de producto quedan fuera del alcance verificado.

## Rollback

Revertir únicamente los aliases añadidos, el ajuste de Node, las reglas focales de rewrite, el selector de entorno retirado, los cambios de `swarm-harness` y este contract; preservar todos los cambios preexistentes.
