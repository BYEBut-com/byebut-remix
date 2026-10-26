# BICC: arquitectura y estado verificado

**Fecha de revisión:** 2026-10-26
**Versión del crate:** `rust-shared-modules` 0.1.0
**Estado:** prototipo alpha; no declarado apto para producción
**Fuente de implementación:** [`rust-shared-modules/src/bicc/`](../rust-shared-modules/src/bicc/)

## Alcance real

BICC implementa un cache local persistente con compresión zstd, almacenamiento direccionado por contenido BLAKE3, tiers locales y un predictor de accesos acotado. Incluye un wrapper local de Cargo y un servicio HTTP utilizado por el handler opcional de cache de Next.js.

Hay un microbenchmark reproducible con datos sintéticos, pero no benchmarks representativos que respalden ratios de producción de compresión, reducción total de disco, hit rate, aceleración de builds, ahorro de costos ni superioridad frente a otros productos. El prefetch predictivo solo se ejecuta bajo solicitud explícita; no hay scheduler autónomo. El código no implementa storage cloud ni deduplicación del árbol instalado de `node_modules`. Existe un plugin opt-in de Webpack que guarda assets emitidos con direccionamiento SHA-256 y un manifiesto en BICC; no restaura bundles ni acelera la compilación.

## Componentes

### Core Rust

- `CompressionEngine`: compresión/descompresión zstd, niveles 0–21, diccionarios explícitos y contadores de bytes/tiempo. El nivel predeterminado de BICC es 19; la compresión efectiva depende del contenido.
- `MerkleDAG`: divide entradas en chunks de 1 MiB, verifica chunks y manifests con BLAKE3, y persiste referencias y tags en el sistema de archivos. Lee manifests v1 y escribe v2.
- `TieredStorage`: directorios locales `hot`, `warm` y `cold`. Las cuotas se aplican por tier; el límite global de `max_size_bytes` se aplica además cuando es mayor que cero. La democión/evicción usa timestamps de modificación como aproximación LRU. No conecta discos ni servicios cloud diferentes.
- `PredictiveLRU`: conserva hasta 4.096 patrones en memoria. Calcula frecuencia, recencia e intervalo medio; cada acceso BICC genera una observación de entrenamiento cuya etiqueta se resuelve según si la clave vuelve a accederse dentro de 60 segundos. Las observaciones pendientes y las muestras se limitan por capacidad, se persisten junto al modelo y contienen únicamente hashes de claves BICC. El ajuste lineal automático ocurre cada 32 nuevas etiquetas y limita cada entrenamiento automático a las 256 muestras más recientes; también permite registrar etiquetas manuales y entrenar manualmente sobre las muestras retenidas. Actualiza el snapshot cada 64 accesos y después de etiquetar/entrenar, por lo que un cierre abrupto puede perder hasta 63 accesos recientes. Un archivo corrupto o con versión no compatible produce error explícito al abrir el cache; el nuevo campo de observaciones pendientes es compatible con snapshots anteriores mediante valor predeterminado vacío. `prefetch_predicted()` y `POST /v1/prefetch` promueven blobs a `hot`; pueden invocarse directamente o, si `BICC_PREFETCH_INTERVAL_SECS` es un entero de 1–86.400, el servicio los ejecuta en background en lotes de hasta 32 entradas. El scheduler está apagado por defecto (`0`), requiere predictor habilitado y reporta errores en logs estructurados. La predicción inicial es una heurística determinista hasta que haya muestras de entrenamiento.
- `BICC`: coordina almacenamiento, invalidación por tags, métricas de proceso y límites. `clear()` elimina los datos del cache y reinicia el predictor.

### Wrapper Cargo

El binario `cargo-bicc` acepta `cargo bicc build`, `--cache-dir` y `--plan-only`. Calcula una URI `bicc://<BLAKE3>` a partir del árbol de fuentes del workspace, argumentos, versión de `rustc` y un conjunto acotado de variables de entorno (incluidas las variables nativas comunes para C/C++ y OpenSSL). Usa un directorio `target` local estable por workspace/configuración, de modo que Cargo gestione los fingerprints y artefactos incrementales sin crear un nuevo `target` por cada cambio de fuente. Cada build exitoso guarda en BICC un manifiesto de archivos y objetos de contenido direccionados por BLAKE3; si el target falta o está vacío, el wrapper restaura el conjunto correspondiente a la URI, verifica tamaños y hashes, y luego Cargo valida los fingerprints normalmente. Bloqueos exclusivos por target namespace y por artifact store evitan que wrappers concurrentes corrompan almacenamiento compartido.

La URI identifica el plan; no es un protocolo de transporte. El manifiesto está limitado a 100.000 archivos, 512 MiB por archivo y 1 TiB por conjunto. Los artefactos que exceden esos límites no se guardan; el build de Cargo se conserva y el error de snapshot se reporta. La huella no puede cubrir de manera general archivos externos ni variables arbitrarias que lea un `build.rs`, ni garantiza que Cargo reconstruya entradas externas no declaradas por ese build script. No configurar el `target-dir` de BICC como `bicc://...` en `.cargo/config.toml`.

En este repositorio, ejecutar `cargo-bicc build` bajo el mutex Cargo compartido; el wrapper inicia `cargo build` como proceso hijo.

### Servicio HTTP y Next.js

El binario `bicc-cache-server` expone:

| Método   | Ruta                  | Resultado                                                                                                 |
| -------- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET`    | `/health`             | `200` si el servicio responde                                                                             |
| `GET`    | `/v1/stats`           | métricas del proceso y tamaños por tier                                                                   |
| `GET`    | `/metrics`            | métricas Prometheus de hits, misses, entradas, bytes por tier y ciclos del prefetch autónomo              |
| `GET`    | `/v1/cache/:key`      | bytes cacheados o `404`                                                                                   |
| `PUT`    | `/v1/cache/:key`      | almacena bytes y tags                                                                                     |
| `DELETE` | `/v1/cache/:key`      | elimina una entrada                                                                                       |
| `POST`   | `/v1/tags/revalidate` | invalida entradas por tags                                                                                |
| `POST`   | `/v1/prefetch`        | promueve entradas con puntuación predictiva; JSON `{ "limit": 16 }`; responde `{ "promoted_entries": n }` |

Escucha por defecto en `127.0.0.1:8088`. En un bind no-loopback exige `BICC_CACHE_TOKEN`; el token se verifica como `Authorization: Bearer …`. El tamaño máximo de datos por entrada es 64 MiB, aparte del JSON de tags. Para un directorio de cache, usar una sola instancia activa del servicio: no hay coordinación entre procesos.

El servicio implementa HTTP sin TLS propio. Un bind no-loopback debe quedar en una red confiable y detrás de un proxy TLS; no exponer el listener HTTP directamente a una red no confiable.

El servicio adquiere un bloqueo exclusivo de archivo en el directorio de cache y rechaza otra instancia concurrente que intente usarlo. `/v1/stats`, `/metrics` y `/v1/prefetch` están protegidos por el mismo middleware bearer que las operaciones de cache. `/metrics` expone contadores acumulados por proceso, incluidos ciclos, entradas promovidas y errores del prefetch automático, además de tamaños actuales por tier en formato Prometheus; los contadores se reinician al reiniciar el servicio. El endpoint no configura scraping, retención, alertas ni una plataforma externa.

`POST /v1/prefetch` promueve hasta 128 entradas existentes que superan el umbral del predictor. El predictor escoge y ordena candidatos, y el servicio promueve sus blobs comprimidos sin deserializar el valor completo. `BICC_PREFETCH_INTERVAL_SECS` habilita además un scheduler en background con lotes máximos de 32 entradas, intervalo entre 1 y 86.400 segundos, métricas Prometheus y apagado por defecto (`0`). Los errores se registran sin detener el servicio.

El handler [bicc-cache-handler.mjs](../landing-next/src/lib/cache/bicc-cache-handler.mjs) serializa entradas Next.js con `node:v8` y llama al servicio HTTP. Next.js lo habilita solamente si está configurado `BICC_CACHE_URL`; también desactiva su cache en memoria. Una vez habilitado, errores del servicio se propagan en lugar de convertirse silenciosamente en misses. El handler no administra dependencias `node_modules`, bundles Webpack ni el cache de compilación de Next.js.

El plugin [bicc-webpack-artifact-plugin.mjs](../landing-next/src/lib/cache/bicc-webpack-artifact-plugin.mjs) se habilita con `BICC_WEBPACK_CACHE_ENABLED=true` y usa `BICC_CACHE_URL` y, cuando corresponde, `BICC_CACHE_TOKEN`. En `processAssets` almacena assets emitidos de hasta 32 MiB, evita volver a subir contenido idéntico dentro de una compilación y guarda un manifiesto separado por compilador/hash. Los bytes se envían con el formato de tags requerido por el endpoint Rust; los assets `SizeOnlySource` ilegibles y los que superan el límite se omiten con advertencia. Un fallo de red o escritura falla el build. El plugin no lee ni restaura el manifiesto en builds posteriores, no reemplaza el cache de compilación de Webpack y no es un acelerador de builds.

La deduplicación del árbol de dependencias Node.js sigue pendiente y es distinta de la deduplicación de contenido que hace BICC. La sincronización deliberada del lockfile con el manifiesto actual agregó 35 entradas transitivas de Webpack y corrigió `@opentelemetry/api` de 1.10.0 a 1.9.1; no modificó `package.json`. `npm ci --ignore-scripts --dry-run` pasó después de la sincronización. `npm install --ignore-scripts` reconcilió el árbol instalado y `npm ls ajv-formats --all` pasó: `ajv-formats@3.0.1` quedó anidado bajo `schema-utils`, donde se requiere, sin presentarse como el peer opcional `^2.1.1` de `@hookform/resolvers`. El lock sincronizado contiene 156 copias redundantes de paquetes con la misma versión según el conteo de rutas, frente a 153 antes de incorporar las dependencias transitivas faltantes; las 35 entradas necesarias para Webpack explican que el grafo sea mayor. Tanto `npm dedupe --package-lock-only` como `npm dedupe --dry-run --json` sobre el grafo sincronizado proponen cero cambios, y la ejecución real de `npm dedupe` no modificó ni el manifiesto ni el lockfile. No se afirma que la deduplicación haya reducido el árbol. La verificación amplia `npm ls --all` sigue señalando que el paquete local `@byebut/pricing` declara TypeScript como devDependency no instalada en el árbol consumidor; el type-check de Next.js pasa y ese paquete no se cambió fuera del alcance.

## Configuración

Variables opcionales:

| Variable                      | Uso                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------ |
| `BICC_CACHE_DIR`              | Directorio local del servicio; predeterminado `.bicc_cache`                    |
| `BICC_CACHE_BIND`             | Dirección de escucha; predeterminada `127.0.0.1:8088`                          |
| `BICC_CACHE_TOKEN`            | Token bearer; obligatorio para binds no-loopback                               |
| `BICC_CACHE_URL`              | URL base del servicio para el handler de Next.js y el plugin Webpack           |
| `BICC_WEBPACK_CACHE_ENABLED`  | `true` para habilitar almacenamiento de assets Webpack; predeterminado `false` |
| `BICC_PREFETCH_INTERVAL_SECS` | Intervalo del prefetch automático; `0` deshabilitado, `1`–`86400` habilitado   |

No habilitar `BICC_CACHE_URL` hasta que el servicio esté disponible y ambas instancias compartan el token correspondiente.

En Windows, compilar los binarios con el mutex del repositorio y ejecutar el servicio ya compilado:

```powershell
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" -CargoArguments @(
  'build', '--manifest-path', 'rust-shared-modules\Cargo.toml',
  '--bin', 'bicc-cache-server', '--bin', 'cargo-bicc'
)
.\rust-shared-modules\target\debug\bicc-cache-server.exe
```

Para verificar un plan Cargo sin compilar:

```powershell
.\rust-shared-modules\target\debug\cargo-bicc.exe build --plan-only
```

Para compilar un workspace desde Windows, iniciar el binario bajo el wrapper serial del repositorio:

```powershell
$repo = (Get-Location).Path
Push-Location <ruta-del-workspace>
try {
  & "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" -CargoArguments @(
    'run', '--manifest-path', "$repo\rust-shared-modules\Cargo.toml",
    '--bin', 'cargo-bicc', '--', 'build'
  ) -TimeoutSec 300
} finally {
  Pop-Location
}
```

## Roadmap y límites

### Fase 1: Core Engine — implementada y cubierta por tests

- [x] Compresión zstd
- [x] Manifest/chunks BLAKE3, deduplicación configurable y lectura de manifests v1
- [x] Storage hot/warm/cold local, promoción/evicción y límites
- [x] Tests unitarios del core

### Fase 2: Predictive LRU — base implementada

- [x] Predictor acotado, extracción de features y regresión lineal
- [x] Persistencia local atómica del predictor, patrones hasheados, muestras y modelo entrenado
- [x] Etiquetado automático de trazas de acceso (reuso dentro de 60 s), ajuste cada 32 etiquetas con ventana máxima de 256 muestras y compatibilidad de estado previo
- [x] Recolección manual de etiquetas, entrenamiento manual y reporte MSE
- [x] Uso de la puntuación para decidir promoción de tier en lecturas
- [x] Tests del modelo y de su conexión con BICC
- [x] Prefetch predictivo explícito, acotado a 128 entradas y sin deserialización
- [x] Prefetch autónomo opt-in en background, apagado por defecto, intervalo validado y lote máximo de 32

### Fase 3: Cargo — wrapper local implementado

- [x] Subcomando `cargo-bicc build`
- [x] URI `bicc://` de identidad de build y clave sensible al contenido/fingerprint
- [x] `BICC_CACHE_DIR`, `--cache-dir` y `--plan-only`
- [x] Prueba manual controlada de plan, build, reutilización del `target` y cambio de fuente
- [x] Almacenamiento comprimido/deduplicado de artefactos Cargo mediante BICC
- [ ] Cobertura completa de entradas externas de build scripts

### Fase 4: Next.js — handler y almacenamiento de assets implementados

- [x] Handler de cache Next.js, tags e invalidación
- [x] Tests Vitest del handler
- [x] Prueba manual autenticada contra el servicio Rust real
- [ ] Deduplicación del árbol de dependencias Node.js (npm dedupe no propone cambios sobre el lock sincronizado; investigar duplicados restantes sin forzar versiones incompatibles)
- [x] Plugin Webpack opt-in para almacenar assets emitidos y manifiestos en BICC; no restaura assets ni evita compilar
- [x] Tests Vitest del plugin: contrato PUT, deduplicación de assets repetidos, errores de escritura y `SizeOnlySource`
- [x] Build de producción Next.js con el servicio activado (compila; ver límites de la verificación)

### Fase 5: Hardening — parcial

- [x] Errores explícitos y límite de tamaño del body
- [x] Autenticación obligatoria para binds no-loopback
- [x] Bloqueo exclusivo para impedir dos procesos con el mismo directorio de cache
- [x] Escrituras atómicas de blobs y metadatos
- [x] Métricas Prometheus de proceso y almacenamiento, endpoint de estadísticas sujeto a token y logs estructurados
- [ ] Exportación a una plataforma de observabilidad y alertas
- [x] Harness reproducible de microbenchmarks con corpus sintético determinista y verificación de round-trip
- [x] Smoke de concurrencia con 16 pares PUT/GET y recuperación de entradas tras reiniciar el servicio
- [x] Stress del servicio real con 1.000 pares PUT/GET, concurrencia máxima de 32, scheduler autónomo activo y recuperación de una entrada persistida tras reinicio del proceso
- [x] Fault injection de tier hot no disponible: el PUT devuelve HTTP 500 explícito y el servicio acepta/lee entradas tras restaurar el directorio
- [ ] Fault injection durante escrituras activas y prueba con disco realmente lleno; no se simula ENOSPC
- [x] Documentación técnica de estado y limitaciones
- [ ] Presentación/registro legal de propiedad intelectual

## Verificación disponible

Desde la raíz del repositorio:

```powershell
cargo test --manifest-path rust-shared-modules\Cargo.toml --no-fail-fast
npm --prefix landing-next test -- src/lib/cache/bicc-cache-handler.test.ts
npm --prefix landing-next run type-check
```

Para medir localmente compresión, descompresión, lecturas/escrituras y deduplicación con un build optimizado:

```powershell
& "$env:USERPROFILE\.cargo\bin\cargo-serial.ps1" -CargoArguments @(
  'run', '--release', '--manifest-path', 'rust-shared-modules\Cargo.toml',
  '--bin', 'bicc-bench', '--', '--iterations', '10', '--size-bytes', '1048576'
) -TimeoutSec 600
```

El benchmark emite JSON con la versión de Rust, perfil, parámetros y tiempos observados. El corpus es sintético y determinista; está limitado a 64 MiB por entrada, 1.000 iteraciones y 1 GiB de bytes lógicos por carga. Usarlo para comparar el mismo host/build, no como garantía de rendimiento en cargas reales.

Verificación ejecutada el 2026-10-26:

| Comando                                                                                                                                                                                                                   | Resultado                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo fmt --manifest-path rust-shared-modules\Cargo.toml -- --check`                                                                                                                                                     | Pasó                                                                                                                                                                                                                                                                                                  |
| `cargo test --manifest-path rust-shared-modules\Cargo.toml --lib bicc::`                                                                                                                                                  | Pasó: 43 tests BICC                                                                                                                                                                                                                                                                                   |
| `cargo-serial.ps1 -CargoArguments @('test', '--manifest-path', 'rust-shared-modules\Cargo.toml', '--lib', 'bicc::') -TimeoutSec 900`                                                                                      | Pasó: 50 tests BICC, incluidos etiquetado automático desde accesos, entrenamiento de ventana acotada, persistencia y compatibilidad de estado anterior                                                                                                                                                |
| `cargo test --manifest-path rust-shared-modules\Cargo.toml --bin bicc-cache-server`                                                                                                                                       | Pasó: 6 tests, incluido el smoke HTTP concurrente con recuperación tras reinicio                                                                                                                                                                                                                      |
| `cargo test --manifest-path rust-shared-modules\Cargo.toml --no-fail-fast`                                                                                                                                                | Pasó: 66 tests de biblioteca, 6 del servidor y 1 doctest                                                                                                                                                                                                                                              |
| `cargo clippy --manifest-path rust-shared-modules\Cargo.toml --all-targets`                                                                                                                                               | Pasó con cuatro warnings existentes fuera de BICC en `diana` y `llm::ollama`                                                                                                                                                                                                                          |
| `cargo clippy --manifest-path rust-shared-modules\Cargo.toml --all-targets -- -D warnings`                                                                                                                                | Falló por los cuatro warnings existentes fuera de BICC en `diana` y `llm::ollama`; no se modificaron componentes ajenos al alcance                                                                                                                                                                    |
| `cargo-bicc` con fixture Cargo temporal                                                                                                                                                                                   | Pasó: compiló, guardó artefactos, restauró el target eliminado bajo la misma URI y Cargo ejecutó correctamente el binario restaurado                                                                                                                                                                  |
| `npm --prefix landing-next test -- src/lib/cache/bicc-cache-handler.test.ts`                                                                                                                                              | Pasó: 3 tests                                                                                                                                                                                                                                                                                         |
| `npm --prefix landing-next run type-check`                                                                                                                                                                                | Pasó                                                                                                                                                                                                                                                                                                  |
| `cargo-serial.ps1 -CargoArguments @('run', '--release', '--manifest-path', 'rust-shared-modules\Cargo.toml', '--bin', 'bicc-bench', '--', '--iterations', '10', '--size-bytes', '1048576') -TimeoutSec 1200`              | Pasó: emitió JSON y verificó todos los round-trips                                                                                                                                                                                                                                                    |
| Servicio release: health, PUT/GET, `POST /v1/prefetch`, `/metrics` y bind concurrente                                                                                                                                     | Pasó: endpoint prefetch autenticado respondió `promoted_entries: 0` para cache sin candidatos; métricas autenticadas `200`, sin token `401` y una segunda instancia fue rechazada                                                                                                                     |
| `npm --prefix landing-next run build` con `BICC_CACHE_URL=http://127.0.0.1:18088` y servicio BICC local activo                                                                                                            | Pasó; Next.js completó el build con warnings de dependencias opcionales de MetaMask/pino, una dependencia dinámica de `viem`, React 18 deprecado en Next 16 y metadata `viewport` existente                                                                                                           |
| `npm --prefix landing-next test -- src/lib/cache/bicc-webpack-artifact-plugin.test.ts src/lib/cache/bicc-cache-handler.test.ts`                                                                                           | Pasó: 7 tests; incluye errores del servicio y fuente `SizeOnlySource` ilegible                                                                                                                                                                                                                        |
| `npm --prefix landing-next run build` con `BICC_WEBPACK_CACHE_ENABLED=true` y el servicio local BICC                                                                                                                      | Pasó; guardó 1.494 entradas de contenido/manifiesto (55.570.724 bytes lógicos). Esto verifica almacenamiento, no restauración ni aceleración de builds                                                                                                                                                |
| `npm --prefix landing-next install --package-lock-only --ignore-scripts --no-audit --no-fund`                                                                                                                             | Pasó; sincronizó el lockfile con el manifiesto actual, agregó 35 dependencias transitivas de Webpack y ajustó `@opentelemetry/api` a la versión requerida                                                                                                                                             |
| `npm --prefix landing-next ci --ignore-scripts --dry-run --no-audit --no-fund`                                                                                                                                            | Pasó tras sincronizar el lockfile; comprobación en seco, no reemplazó `node_modules`                                                                                                                                                                                                                  |
| `npm --prefix landing-next install --ignore-scripts --no-audit --no-fund` + `npm --prefix landing-next ls ajv-formats --all`                                                                                              | Pasó; movió `ajv-formats@3.0.1` bajo `schema-utils`; no ejecutó lifecycle scripts                                                                                                                                                                                                                     |
| `npm --prefix landing-next dedupe --package-lock-only --ignore-scripts --no-audit --no-fund` + `npm --prefix landing-next dedupe --dry-run --json --ignore-scripts --no-audit --no-fund` + ejecución real de `npm dedupe` | Sobre el lock sincronizado, las simulaciones propusieron cero cambios y la ejecución real dejó manifiesto/lock iguales; el conteo de rutas duplicadas sigue en 156, sin mejora demostrada                                                                                                             |
| `npm --prefix landing-next dedupe --prefer-dedupe --package-lock-only --dry-run --json --ignore-scripts --no-audit --no-fund`                                                                                             | Pasó sin cambios: npm informa `added: 0`, `changed: 0`, `removed: 0`; la deduplicación Node sigue pendiente.                                                                                                                                                                                          |
| `npm --prefix landing-next ls ajv-formats --all`                                                                                                                                                                          | Pasó: `ajv-formats@3.0.1` queda bajo `schema-utils@4.8.1` → Webpack → Sentry; no se fuerza la versión incompatible requerida por otros peers.                                                                                                                                                         |
| `npm --prefix landing-next ls --all` + `npm --prefix server ls --all`                                                                                                                                                     | Pasaron tras declarar TypeScript como peer de `@byebut/pricing` (rango `>=5.8.2 <6`), consistente con TypeScript 5.8.3 en Next.js y 5.9.3 en Express. El type-check del paquete pricing también pasó.                                                                                                 |
| `npm ls --all` en la raíz                                                                                                                                                                                                 | No pasó por drift del árbol raíz ajeno a BICC/pricing: `semantic-release@25.0.9` incompatible con `@semantic-release/changelog@5.0.1`, peers ausentes `@testing-library/dom` y `react-is`, y `esbuild@0.28.1` fuera del rango del consumidor root. No se forzó ni modificó ese árbol.                 |
| `cargo-serial.ps1 -CargoArguments @('test', '--manifest-path', 'rust-shared-modules\Cargo.toml', '--bin', 'bicc-cache-server') -TimeoutSec 900`                                                                           | Pasó: 9 tests, incluyendo validación de intervalo, ejecución periódica del worker, métricas de prefetch y recuperación ante fallo de escritura                                                                                                                                                        |
| `cargo-serial.ps1 -CargoArguments @('test', '--manifest-path', 'rust-shared-modules\Cargo.toml', '--bin', 'bicc-cache-server', 'reports_storage_write_failure_and_recovers_after_storage_is_restored') -TimeoutSec 900`   | Pasó: el endpoint informa el fallo de escritura y recupera PUT/GET al restaurarse el tier                                                                                                                                                                                                             |
| `cargo-serial.ps1 -CargoArguments @('test', '--manifest-path', 'rust-shared-modules\Cargo.toml', '--lib', '--bin', 'bicc-cache-server') -TimeoutSec 1200`                                                                 | No pasó como suite conjunta: 97/99 tests de biblioteca pasaron; fallaron 2 asserts de `guardian` (`sast_scanner` y workflow completo), fuera de BICC; el binario de servidor no se ejecutó porque Cargo detuvo el comando en la biblioteca. Los tests BICC y servidor dirigidos pasaron por separado. |
| `rustfmt --edition 2021 --check rust-shared-modules\src\bin\bicc-cache-server.rs rust-shared-modules\src\bicc\predictive_lru.rs rust-shared-modules\src\bicc\mod.rs`                                                      | Pasó                                                                                                                                                                                                                                                                                                  |
| `npm --prefix landing-next test -- src/lib/cache/bicc-webpack-artifact-plugin.test.ts src/lib/cache/bicc-cache-handler.test.ts`                                                                                           | Pasó: 7 tests                                                                                                                                                                                                                                                                                         |
| `npm --prefix landing-next run type-check`                                                                                                                                                                                | Pasó                                                                                                                                                                                                                                                                                                  |
| Stress de `bicc-cache-server` compilado: 1.000 pares PUT/GET, hasta 32 solicitudes simultáneas, `BICC_PREFETCH_INTERVAL_SECS=1`                                                                                           | Pasó: 93 ciclos automáticos registrados; tras terminar la carga se detuvo el proceso, se reinició sobre el mismo directorio y se recuperó correctamente una entrada con su payload esperado. No simula disco lleno.                                                                                   |

En el build con solo el handler Next.js, `/v1/stats` no reportó lecturas ni escrituras; ese build únicamente verificó que Next.js acepta la configuración. El build posterior con el plugin Webpack habilitado sí persistió artefactos, como muestra la métrica anotada arriba. Ninguna de estas pruebas demuestra reutilización/restauración en un segundo build ni es un benchmark, y no justifica claims de producto o rendimiento. Repetirlas antes de publicar una versión.
