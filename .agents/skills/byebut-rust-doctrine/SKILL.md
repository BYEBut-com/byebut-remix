---
name: byebut-rust-doctrine
description: Doctrina Rust destilada de The Rust Programming Language (doc.rust-lang.org/book, 2024 edition, 22 capítulos) mapeada a los crates reales del repo (sidecars actix-web/axum + tokio, rust-shared-modules, rust-sidecar monolito). USE WHEN tocás CUALQUIER código Rust del repo — sidecars, crates compartidos, FFI, tests, Cargo.toml — o cuando un agente swarm Rust (DIANA, SPARK, OMNI-TEST, NEXUS, etc.) deba razonar sobre ownership, async, traits, concurrencia o manejo de errores. NO for docs TypeScript/Next.js ni para decisiones de arquitectura de producto (eso va a AGENTS.md / docs/).
last_sync: 2026-12-27
sync_status: current
version: 1.0.1
---

# ByeBut Rust Doctrine — El libro de Rust aplicado a nuestro código

Fuente canónica: *The Rust Programming Language* (doc.rust-lang.org/book,
edition 2024, cap. 1–22 + apéndices A–G). Este skill NO reemplaza al libro:
resume cada capítulo en la regla que nos gobierna y en **dónde ya la
aplicamos** (o dónde la estamos violando). Si hay duda sobre sintaxis fina,
abrir el capítulo del libro — el HTML completo está en
`doc.rust-lang.org/book/print.html`.

Mapa de crates (verificar siempre contra disco, puede haber drift):

| Crate | Rol | Stack clave |
|---|---|---|
| `rust-sidecar/` | Monolito L1 (~34.9K líneas, EXCLUIDO del workspace Cargo) | tokio, axum, tokio-tungstenite, serde, actix-web |
| `rust-shared-modules/` | Crate compartido (events, adaptive_memory, hash_chain, single_flight, provenance, BICC cache) | tokio, serde, dashmap, lru, once_cell, prometheus, opentelemetry, tonic, axum, redis, zstd |
| `rust-sidecar-core/` | 5 Superpoderes + DRP + ESG | actix-web, sqlx, validator, rand, regex |
| `rust-autonomous-sidecar/` | Orquestador de subagentes + Proof-of-Uptime Ed25519 | actix-web, ed25519-dalek, sha2, toml |
| `rust-prediction-sidecar/` | Prediction Engine + battery RAG | actix-web, reqwest, sqlx+rusqlite, flate2, syn (proc-macros) |
| `rust-llm-sidecar/` | ByeBut Engine, billing, Fusion providers | actix-web, actix-multipart, reqwest, rusqlite |
| `rust-game-dev-sidecar/` | Casino games, assets, plugins Godot/Unity | rand_chacha, blake3 (provably-fair commit-reveal), image |
| `rust-media-sidecar/` | Neural Media Studio | actix-files, image, rodio/hound (audio local) |
| `rust-dev-core-gateway/` | Gateway dev :4040, reverse proxy, service bridge | actix-web, reqwest+hyper, notify, sysinfo |
| `rust-tech-lead-sidecar/` / `rust-superarita-sidecar/` | Sidecars nuevos | actix-web (+bevy en superarita) |

**Invariante del repo**: NO existe un Cargo workspace unificado — cada
sidecar es un crate standalone con su propio `Cargo.toml` y lockfile
(excepto `rust-shared-modules` que usa `[workspace.dependencies]` para los
bins BICC). No "unifiques" crates en un workspace sin ADR: el monolito
`rust-sidecar` está excluido a propósito.

---

## Cap. 1–2 — Getting Started + Guessing Game (fundamentos)

- `cargo new`/`cargo build`/`cargo run`/`cargo check`: `check` es el loop
  de verificación más barato; `build` produce binario; `--release` activa
  optimizaciones (ver cap. 14).
- `println!("{}", x)` con placeholders; `cargo` maneja deps de crates.io.
- `rand::thread_rng().gen_range(1..=100)` — el juego enseña el patrón
  generar→comparar→loop con feedback: mismo patrón que usan nuestros
  juegos de casino (commit → reveal → verify).
- **Aplicación**: todo sidecar se verifica con `cargo check -p <crate>` o
  `cargo check --manifest-path <crate>/Cargo.toml` desde su directorio.
  Nunca asumir que compila porque otro crate compila.

## Cap. 3 — Conceptos comunes

### 3.1 Variables y mutabilidad

- `let` = inmutable por defecto; `mut` explícito. `const` = compile-time,
  sin tipo inferido opcional pero convención SCREAMING_CASE.
- **Shadowing**: `let x = x + 1` crea binding nuevo (no mutación). Permite
  re-tipear (`let s = s.trim()`), distinto de mutar.
- Aplicación: en handlers actix/axum preferí shadowing + valores
  inmutables; `mut` solo cuando el estado cambia de verdad (buffers,
  contadores). Estado compartido → NO `static mut`; usar `once_cell`/
  `lazy_static`/`DashMap` (ver cap. 15 y 16).

### 3.2 Tipos de datos

- Escalares: `i32` default, `u64`, `f64`, `bool`, `char` (4 bytes, Unicode
  scalar). Compound: tuplas `(i32, f64)`, arrays `[T; N]` (stack, tamaño
  fijo), slices `&[T]` (vista sin tamaño).
- **Integer overflow**: en debug panic, en release wrap silencioso →
  usar `checked_add`/`saturating_add`/`wrapping_*` explícito en código de
  consenso contable (billing LLM sidecar, PnL sidecar). NUNCA arithmetic
  `+` sobre montos UYU sin revisar overflow.
- Aplicación: montos → `i64`/`u64` o decimal de punto fijo, NUNCA `f64`
  para plata. IDs → `uuid::Uuid` o strings; timestamps → `chrono`.

### 3.3 Funciones

- Firma `fn nombre(param: Tipo) -> Retorno`; los params necesitan tipo,
  el retorno se infiere salvo que sea `()`. Statements (`let`, `fn`)
  llevan `;`; expressions no. El último expression sin `;` es el return.
- Aplicación: error boundary = la función que devuelve `Result`; el
  caller decide panic vs recover (cap. 9).

### 3.4 Comentarios

- `//` línea, `/* */` bloque, `///` doc-comment (rustdoc). Doc comments
  en APIs públicas de `rust-shared-modules` — los agentes leen docs,
  mantenelos honestos (three-lenses: si el doc miente, es peor que nada).

### 3.5 Control flow

- `if` es EXPRESSION (devuelve valor): `let x = if c {1} else {2};`
- `match` exhaustivo sobre enums; `loop`/`while`/`for` (for itera
  `IntoIterator`, nunca índices crudos cuando se puede).
- Aplicación: `match` exhaustivo es nuestra herramienta #1 para state
  machines de agentes (Nervio states, mission states) — el compilador
  nos obliga a cubrir todos los estados, eso es gratis.

## Cap. 4 — Ownership (LA regla madre de Rust)

- Cada valor tiene UN owner; al asignar/mover (`let b = a` para
  `String`/`Vec`) el ownership se transfiere — el original queda
  inválido. Tipos `Copy` (escalares, arrays de Copy, tuplas de Copy) se
  copian en vez de mover.
- Stack vs heap: scalars/arrays fijos en stack; `String`/`Vec`/`Box`/
  structs grandes en heap con puntero+len+cap en stack.
- **Regla de oro para agentes**: si el compilador reclama "borrow of
  moved value", NO clones en pánico — pensá quién debe ser el owner
  (¿el estado del agente? ¿el request? ¿un `Arc` compartido?).

### 4.2 References and Borrowing

- `&T` = borrow inmutable (N lectores simultáneos OK); `&mut T` = borrow
  mutable (UN solo, y ningún `&` concurrente). Lifetimes las valida el
  compilador (cap. 10.3).
- Aplicación: handlers async NO pueden tener `&mut` cruzando `.await`
  si el estado es compartido — por eso usamos `Arc<Mutex>`/`DashMap`/
  `tokio::sync::RwLock`. Elegir bien:
  - `std::sync::Mutex` para secciones cortas sin `.await` adentro
    (regla: NUNCA `.await` con std Mutex tomado — deadlock);
  - `tokio::sync::Mutex`/`RwLock` si hay `.await` dentro de la sección;
  - `DashMap` (usado en rust-shared-modules) para mapas concurrentes
    de alto read:write — evita lock manual.

### 4.3 Slices

- `&[T]` vista contigua sin ownership; `&str` es slice de bytes UTF-8.
- Aplicación: funciones que procesan buffers de eventos/provenance deben
  recibir `&[u8]`/`&str`, no `Vec` por valor — cero copia.

## Cap. 5 — Structs y Methods

- `struct` = datos agrupados; `impl` = métodos; `self`/`&self`/`&mut self`
  receiver. Constructor idiomático: `fn new(...) -> Self`.
- Struct update syntax `..base`, field init shorthand.
- Aplicación: nuestros `agent_contracts`, eventos Nervio y records de
  battery son structs con `serde::{Serialize, Deserialize}` — el orden
  de campos y `#[serde(rename_all)]` son contrato, no detalle.

## Cap. 6 — Enums y Pattern Matching

- Enums con datos: `enum Msg { Ping, Data(Vec<u8>) }` — sum types.
  `Option<T>` y `Result<T,E>` SON enums del std.
- `match` exhaustivo + `if let`/`let...else` para casos simples.
- Aplicación: modelar estados de misión/agente como enum (no strings ni
  bools sueltos). `Result`/`Option` en signatures públicas de
  `rust-shared-modules` — nunca `unwrap()` en código de producción de
  sidecars (ver cap. 9).

## Cap. 7 — Packages, Crates, Modules

- Package = Cargo.toml + 1+ crates (lib + bins). Module = `mod` +
  archivos; `pub` controla visibilidad; `use` trae paths al scope;
  `crate::`/`self::`/`super::` paths absolutos/relativos.
- Aplicación: `rust-sidecar` monolito tiene `mod` por dominio — mantener
  boundaries claros. En sidecars chicos, un `mod.rs`/lib.rs + modules por
  feature (routes/, services/, engine/). Items privados por defecto:
  si un agente externo necesita una función, `pub` explícito, no `pub` todo.

## Cap. 8 — Colecciones

- `Vec<T>` (lista growable), `String`/`&str` (UTF-8 — String es Vec<u8>
  validado), `HashMap<K,V>`.
- `String` vs `&str`: `String` owned growable, `&str` borrowed slice.
  Regla: APIs reciben `&str`, guardan `String`.
- Aplicación: records JSONL de la battery → `serde_json` + buffers;
  lookups de agentes/contratos → `HashMap` o `DashMap` si concurrente.

## Cap. 9 — Error Handling (CRÍTICO para sidecars)

- `panic!` = unrecoverable (bugs, invariantes rotas). `Result<T,E>` =
  recoverable. `?` propaga errores; `.unwrap()`/`.expect()` = panic
  disfrazado.
- **`thiserror`** para errores de librería (enum tipado, Display/Error
  derive); **`anyhow`** para errores de aplicación/binarios (contexto
  rico, `anyhow::Context`, `bail!`). Patrón del repo: libs comparten
  `thiserror`, handlers/bin usan `anyhow`.
- Regla de panic en servidores: NUNCA panic dentro de un handler — un
  panic en actix mata el worker; en tokio puede tumbar el task. Convertir
  a `Result` + log + respuesta 500 controlada.
- `catch_unwind` solo en bordes (FFI, plugins Godot/Unity del game-dev
  sidecar — código no confiable de terceros).
- Aplicación: sidecars devuelven `Result<HttpResponse, Error>`; el
  `Circuit Breaker` de `server/services/rustBridge.ts` asume que un
  sidecar caído = proceso muerto o timeout, no panic HTTP 200 con error.

## Cap. 10 — Genéricos, Traits, Lifetimes

- Generics `<T>` monomorfizados en compile-time (cero costo runtime).
  `where` clauses para bounds complejos.
- Traits = interfaces; `impl Trait for Type`; `dyn Trait` = trait objects
  (dynamic dispatch, vtable — permite heterogeneidad, cuesta indirección).
- Lifetimes `'a`: el compilador verifica que las referencias no superen
  a su dueño. `'static` = vive todo el programa (cuidado: `&'static str`
  literals vs datos).
- Aplicación:
  - `rust-shared-modules` es EL crate de traits/abstracciones —
    `Provenance`, eventos, memory traits viven ahí;
  - `dyn` aparece en provider chains (LLM Fusion: distintos providers
    detrás de un trait) y en `actix-web-actors`;
  - lifetimes explícitas raras en async — el compilador las infiere;
    si aparecen `'a` en structs que guardan referencias, revisar que no
    haya self-references (eso pide `ouroboros`/`Box` — evitar).

## Cap. 11 — Tests automatizados

- `#[test]` unitarios junto al código (`#[cfg(test)] mod tests`),
  `tests/` integración (usan la lib como crate externo),
  `cargo test`, `-- --nocapture`, `#[should_panic]`, doc-tests `/// ``` `.
- Aplicación: cada crate Rust debe tener tests de sus invariantes
  (hash_chain verifica cadena, single_flight verifica dedup,
  provably-fair verifica commit-reveal). OMNI-TEST agent existe para
  esto — rutearle generación/auditoría de tests, no escribir tests
  triviales a mano si el swarm puede.

## Cap. 12 — Proyecto I/O CLI (patrones)

- `std::env::args`, `fs::read_to_string`, `process::exit`,
  `eprintln!` para errores (stdout = datos, stderr = diagnósticos),
  TDD con lib+bin separation.
- Aplicación: bins de `rust-shared-modules` (bicc-cli, bicc-cache-server,
  bicc-bench) siguen esto — args por clap/structopt, errores a stderr.
  Regla: stdout limpio parseable, logs a stderr/tracing.

## Cap. 13 — Closures e Iterators

- Closures `|x| x*2` capturan environment por referencia/prestado;
  `move` fuerza captura por valor (necesario para `tokio::spawn`).
- Iterators lazy: `map/filter/collect/enumerate/zip`; `for` los consume.
  Preferir iterators sobre loops indexados (cap. 13.4: mismo perf,
  menos bugs de bounds).
- Aplicación: pipelines de eventos Nervio y transforms de provenance se
  escriben como cadenas de iterators; `tokio::spawn`/`actix` handlers
  que mueven datos → `move` closures + `Arc` para estado compartido.

## Cap. 14 — Cargo y Crates.io

- Release profiles: `[profile.release] opt-level`, `lto`, `codegen-units`,
  `panic="abort"` (más chico/rápido pero sin unwinding — NO usar si hay
  catch_unwind/FFI). Debug = assertions + overflow checks ON.
- Workspaces: `[workspace]` con members + `[workspace.dependencies]`.
  Nuestro repo NO usa workspace unificado (ver invariante arriba) —
  `rust-shared-modules` sí tiene sección workspace deps para sus bins.
- `cargo install` para bins; custom subcomandos via `cargo-<name>`.
- Aplicación: sidecars nuevos copian el Cargo.toml de un sidecar vecino
  (mismas versiones de tokio/actix/serde — CONSISTENCIA > latest).
  Al agregar dep: versión fijada o compatible acotada, nunca `*`/`latest`.

## Cap. 15 — Smart Pointers

- `Box<T>` heap ownership; `Deref` para tratar smart pointers como `T`;
  `Drop` para cleanup (RAII — equivalente a destructors, corre siempre
  al salir de scope, incluso en panic).
- `Rc<T>` single-thread refcount; `RefCell<T>` interior mutability con
  checks runtime (panics si reglas violadas); `Arc<T>` = Rc thread-safe;
  `Arc<Mutex<T>>`/`Arc<RwLock<T>>` = estado compartido mutable real.
- **Regla de combinación**: `Arc<Mutex<S>>` para estado de agente
  compartido entre tasks tokio; `Arc<RwLock>` si reads >> writes;
  `DashMap` si el mapa entero es el estado (shard-level locking,
  mejor que un Mutex gigante).
- `Weak<T>` para romper reference cycles — relevante si modelamos
  grafos de agentes que se referencian entre sí (Nervio topology).
- Aplicación: `single_flight` en rust-shared-modules probablemente usa
  `DashMap<key, Arc<OnceCell>>` o similar — patrón canónico de
  deduplicación de trabajo concurrente.

## Cap. 16 — Concurrencia (threads)

- `thread::spawn` + `mpsc::channel` (message passing, "don't share
  memory, share memory by communicating"); `Arc<Mutex>` para shared state;
  `Send`/`Sync` auto-traits: `Send` = se puede mover entre threads,
  `Sync` = se puede compartir `&T` entre threads.
- Aplicación: la mayoría del paralelismo real está en TOKIO (cap. 17),
  no en threads pelados. `std::thread` aparece en cpu-bound blocking
  (image processing en media/game-dev sidecar) → `tokio::task::spawn_blocking`
  o thread dedicado, nunca bloquear el reactor async.

## Cap. 17 — Async/Await/Futures/Streams (EL capítulo de los sidecars)

- `async fn` devuelve `impl Future` (state machine lazy — NO corre hasta
  `.await`/poll). `.await` = yield point: el executor puede cambiar de
  task. Un `.await` puede tardar → todo lo que no puede ceder el thread
  va a `spawn_blocking`.
- `tokio::spawn` requiere `Send + 'static` → los datos movidos deben ser
  owned o `Arc` (nada de `&` prestados que no vivan 'static).
- `futures::join!`/`select!`/`try_join!` para concurrencia dentro de un
  task; `FuturesUnordered` para N dinámico; `Stream` = async iterator
  (`.next().await`).
- **Reglas duras para nuestros sidecars**:
  1. Runtime = `#[tokio::main]`/`actix_web::main` (actix ya es tokio).
  2. TODO I/O (reqwest, sqlx, redis) es async — jamás `reqwest::blocking`
     ni llamadas sync dentro de handlers.
  3. `.await` dentro de `std::sync::Mutex` guard = deadlock potencial →
     `tokio::sync::*` para locks que cruzan await.
  4. Timeouts SIEMPRE en llamadas externas: `tokio::time::timeout` o
     `reqwest::Client::builder().timeout(...)`. Un sidecar colgado sin
     timeout = circuit breaker del gateway disparado (visto en producción:
     byebut-api 29 restarts).
  5. Graceful shutdown: `tokio::signal::ctrl_c` + drain — los sidecars
     reciben SIGTERM de pm2 en deploys blue-green; perder requests en
     vuelo rompe el traffic-switch de `rebuild-sidecar.mjs`.
  6. `actix-web` handlers: `web::Data<T>` para estado compartido (Arc
     interno), extractors (`web::Json`, `web::Path`, `web::Query`) hacen
     validación+deserialización; responder `Result<HttpResponse, Error>`.
  7. `async-trait` para traits async (los providers LLM, memory backends).
- Streams: rx de tokio (`mpsc`), broadcast para eventos a dashboards
  (rust-sidecar WS server :8085), `futures::StreamExt`.

## Cap. 18 — OOP features

- Rust NO es OOP clásico: sin herencia, sin `nil`. Encapsulación =
  `pub`/privado; polimorfismo = traits + generics o `dyn Trait`;
  "mensajes" = methods.
- `dyn Trait` objects para heterogeneidad runtime (providers, plugins);
  generics para homogeneidad compile-time (más rápido).
- Aplicación: el patrón Strategy del LLM Fusion (elegir provider por
  costo/latencia) = trait + Vec<Box<dyn Provider>> o enum dispatch.

## Cap. 19 — Patterns y Matching

- Patrones en: `let`, `if let`, `while let`, `for`, params de función,
  `match`. Refutabilidad: irrefutable (`let (a,b) = t`) vs refutable
  (`let Some(x) = opt` NO compila — usar `if let`/`match`/`let else`).
- Sintaxis: literals, ranges `1..=5`, `|` or, structs/enums destructuring,
  `@` bindings, guards `if cond`, wildcards `_`/`..`.
- Aplicación: destructuring de eventos Nervio (`Event::Promise { task, .. }`)
  y de payloads serde — exhaustividad = safety net del compilador.

## Cap. 20 — Advanced Features

- **20.1 Unsafe Rust**: `unsafe {}` para: desreferenciar raw pointers,
  llamar funciones unsafe, acceder a campos static mut, impl traits
  unsafe. SOLOS en FFI (game-dev plugins, device-agent si toca hardware)
  o perf extrema justificada con comentario. En sidecars HTTP: prohibido
  salvo justificación en el PR.
- **20.2 Advanced traits**: associated types, `impl Trait` en retorno,
  fully-qualified syntax `<T as Trait>::method`, supertraits.
- **20.3 Advanced types**: type aliases, `!` never type, `dyn`, impl Trait.
- **20.4 Advanced functions/closures**: fn pointers, higher-order
  functions — base de los pipelines de events.
- **20.5 Macros**: `macro_rules!` (declarativos), proc-macros
  (función/derive/attribute — rust-prediction-sidecar ya usa syn/
  proc-macro2, probablemente para su battery ingestion). Macros para
  reducir boilerplate repetido entre los 11 sidecars (auth middleware,
  health endpoint, error envelope) — evaluar antes de copiar-pegar.

## Cap. 21 — Web server multithreaded (el proyecto final)

- `TcpListener` + threads + `Arc<Mutex<Pool>>` de conexiones; graceful
  shutdown con channel + `join`; `ThreadPool` propio con mpsc.
- **Aplicación directa**: es el blueprint de por qué actix/tokio existen —
  nosotros NO implementamos esto a mano (excepto rust-sidecar WS server
  que usa axum). Lecciones transferibles:
  - pool de workers + queue = backpressure;
  - shutdown ordenado: dejar de aceptar → drenar → cerrar;
  - `Arc<Mutex>` en el ejemplo es didáctico — en producción real es
    `tokio::sync` o sharding.

## Cap. 22 + Apéndices A–G — Referencia

- **A Keywords**: `async`/`await`/`dyn` reservados; `union`, `raw`,
  `macro_rules` contextuales.
- **B Operators**: ranges `..`/`..=`, `?` try-operator (cap. 9),
  deref `*`/`box` syntax.
- **C Derivable traits**: `#[derive(Debug, Clone, PartialEq, Eq, Hash,
  Default, Serialize, Deserialize)]` — Debug en TODO struct público
  (los logs de tracing lo usan), Clone solo si tiene sentido semántico.
- **D Dev tools**: `rustfmt`/`cargo fmt` (obligatorio — CI debería
  verificar), `clippy` (`cargo clippy -- -D warnings` antes de merge),
  `rustdoc`, `rust-analyzer`, `cargo-expand` para macros.
- **E Editions**: 2015/2018/2021/2024 — nuestros crates están en
  `edition = "2021"`; no subir a 2024 sin verificar compat de deps.
- **F Translations**: existe versión en español del libro.
- **G Nightly**: features inestables (`let_chains`, `async_fn_in_trait`)
  — NO usar en sidecars de producción; stable only.

---

## Checklist pre-merge para código Rust (resumen operativo)

1. `cargo fmt` + `cargo clippy -- -D warnings` + `cargo test` en el crate.
2. Cero `unwrap()`/`expect()` en paths de request (solo en tests,
   `main` arranque, o invariantes documentadas).
3. Todo `.await` tiene timeout o está dentro de un scope con timeout.
4. Ningún lock std (`Mutex`/`RwLock`) se mantiene a través de `.await`.
5. Errores: `thiserror` en libs, `anyhow`+`Context` en bins/handlers;
   nada de `panic!` en handlers.
6. Estado compartido: `Arc` + `DashMap`/`tokio::sync::*`, nunca
   `static mut` ni `lazy_static` mutables sin revisar Send/Sync.
7. Montos/dinero: enteros (`i64`/`u64`), nunca `f64`; overflow explícito.
8. Async: `Send + 'static` en spawns; `move` closures correctos;
   `spawn_blocking` para CPU/fs pesado.
9. Serde: structs de eventos/contratos con derives completos y
   `rename_all` consistente — son contratos entre sidecars.
10. Deps nuevas: versión acotada, `cargo audit`/revisión, misma versión
    que usan los otros sidecars cuando aplique.

## Anti-patrones vistos/prohibidos en este repo

- `reqwest::blocking` o `std::fs` sync en handlers async (bloquea el
  reactor → timeouts en cascada).
- `.await` con `std::sync::Mutex` tomado.
- `unwrap()` en handlers/middleware de sidecars.
- Clonar `Arc<Mutex<GrandState>>` por handler en vez de `web::Data`.
- Strings para estados de misión/agente (usar enums + match).
- `f64` para montos UYU o probabilidades de juego (usar enteros o
  point-fixed; blake3/commit-reveal para provably-fair).
- Unificar crates en workspace Cargo sin ADR (rompe el build aislado
  por sidecar y el deploy blue-green por slot pm2).
