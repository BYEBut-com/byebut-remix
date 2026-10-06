# Tarea 12.1: Create clap CLI structure with subcommands - COMPLETADA

**Fecha de conclusión:** 2026-09-04  
**Requisitos cubiertos:** 5.1, 5.2, 5.3, 9.8, 9.9

## Objetivo Alcanzado

Se ha creado una estructura CLI robusta y completa utilizando clap v4, con 7 subcomandos operacionales, argumentos globales configurables y manejo robusto de errores.

## Entregas

### 1. Estructura CLI Principal (src/cli/mod.rs)

**Características implementadas:**

- ✅ Struct `Cli` con atributos Parser y argumentos globales
  - `--config <PATH>`: Ruta a archivo de configuración (JSON/YAML)
  - `--verbose (-v)`: Habilita DEBUG logging
  - `--db-url <URL>`: URL de conexión a Postgres (Supabase)
  - `--redis-url <URL>`: URL de conexión a Redis (opcional)

- ✅ Enum `Comando` con 7 variantes (subcomandos):
  1. **EscanearFeeds**: Escanea fuentes activas
     - `--sources <SOURCES>`: Limita a fuentes específicas (ej: "supabase,security")
     - `--limit <N>`: Máximo de items por fuente (default: 50)
     - `--force`: Re-escanea incluso fuentes ya procesadas

  2. **ListarInsights**: Lista insights detectados
     - `--sort <FIELD>`: Campo ordenamiento (puntaje/fecha/fuente, default: puntaje)
     - `--order <ORDER>`: asc/desc (default: desc)
     - `--fuente <SOURCE>`: Filtra por fuente específica
     - `--limit <N>`: Máximo de resultados (default: 100)
     - `--color <BOOL>`: Habilita colores ANSI (default: true)

  3. **Reporte**: Muestra reporte detallado
     - `insight_id`: UUID del insight (argumento posicional)
     - `--metadata`: Incluye metadata completa en JSON
     - `--export <FILE>`: Exporta a archivo (JSON/CSV/MARKDOWN)

  4. **ValidarCruzado**: Valida contra múltiples fuentes
     - `insight_id`: UUID del insight (argumento posicional)
     - `--explain`: Incluye explicaciones de contradicciones
     - `--force`: Fuerza re-validación

  5. **AutoDecidir**: Pipeline completo de análisis
     - `insight_id`: UUID del insight (argumento posicional)
     - `--timeout <SECS>`: Timeout máximo (default: 20)
     - `--benchmark`: Mide tiempos de cada análisis
     - `--dry-run`: No ejecuta si Decision = EjecutarAhora

  6. **ReValidarTodos**: Re-valida todos los insights
     - `--limit <N>`: Limita cantidad a procesar
     - `--older-than <DAYS>`: Solo más antiguos que N días (default: 7)
     - `--dry-run`: Solo reporta, no actualiza BD

  7. **MetricasPrecision**: Calcula métricas agregadas
     - `--categoria <CAT>`: Filtra por categoría
     - `--last-n <N>`: Últimas N decisiones
     - `--export <FILE>`: Exporta a JSON
     - `--graphs`: Incluye gráficos ASCII

### 2. Módulo de Comandos (src/cli/commands.rs)

**Implementación:**

- ✅ Función `execute_command()` - Dispatcher central que rutea a cada manejador
- ✅ 7 funciones async para cada subcomando:
  - `escanear_feeds()`
  - `listar_insights()`
  - `reporte()`
  - `validar_cruzado()`
  - `auto_decidir()`
  - `re_validar_todos()`
  - `metricas_precision()`

- ✅ Logging detallado con tracing:
  - INFO level: acciones principales
  - DEBUG level: parámetros específicos
  - WARN level: situaciones especiales (--force, --dry-run)

- ✅ Placeholders informativos que muestran:
  - Parámetros recibidos
  - Estado "No implementado aún - tarea X.Y"

### 3. Validación y Manejo de Errores

**Implementado:**

- ✅ Método `validate_globals()`:
  - Valida que `DATABASE_URL` esté presente (env o --db-url)
  - Retorna error explícito si falta
  - Fail-fast en startup

- ✅ Manejo de argumentos inválidos:
  - UUID invalid → error de parsing
  - Valores fuera de rango → validación de clap
  - FLAGS booleanos correctos

- ✅ Help integrado:
  - `--help` global muestra todos los subcomandos
  - `<SUBCOMMAND> --help` muestra argumentos específicos
  - Descripciones completas en español

### 4. Testing (tests/test_cli_parsing.rs)

**Cobertura de tests: 18 tests, 100% passing**

✅ **Tests de parsing básicos:**

- `test_parse_escanear_feeds` - Valida argumentos específicos
- `test_parse_listar_insights` - Prueba múltiples opciones
- `test_parse_reporte` - Valida UUID y exports
- `test_parse_validar_cruzado` - Flags de validación
- `test_parse_auto_decidir` - Timeout y benchmark
- `test_parse_re_validar_todos` - Edad y límites
- `test_parse_metricas_precision` - Filtros y exports

✅ **Tests de argumentos globales:**

- `test_global_args_with_subcommand` - Combina global + subcomando
- `test_config_argument` - Config file argument
- `test_validate_globals_with_db_url` - Validación exitosa
- `test_validate_globals_missing_db_url` - Validación fallida

✅ **Tests de defaults:**

- `test_escanear_feeds_defaults` - limit=50, force=false
- `test_listar_insights_defaults` - sort=puntaje, order=desc
- `test_auto_decidir_defaults` - timeout=20, benchmark=false
- `test_re_validar_todos_defaults` - older_than=7

✅ **Tests de validación:**

- `test_invalid_uuid_error` - UUID inválido rechazado
- `test_all_subcommands_exist` - Los 7 subcomandos parseables
- `test_cli_help_generation` - Help sin panicking

**Resultado: ALL TESTS PASSING** ✅

## Verificación de Criterios de Aceptación

1. ✅ **Define 7 subcomandos (enum Commands)**
   - Implementados en `Comando` enum con todas las variantes

2. ✅ **Argumentos globales: --config, --verbose, --db-url, --redis-url**
   - Todos presentes en struct `Cli` con atributo `global = true`

3. ✅ **Cada subcomando tiene sus args específicos**
   - EscanearFeeds: --sources, --limit, --force
   - ListarInsights: --sort, --order, --fuente, --limit, --color
   - Reporte: --metadata, --export
   - ValidarCruzado: --explain, --force
   - AutoDecidir: --timeout, --benchmark, --dry-run
   - ReValidarTodos: --limit, --older-than, --dry-run
   - MetricasPrecision: --categoria, --last-n, --export, --graphs

4. ✅ **Ayuda integrada con --help**
   - Help global funciona
   - Help por subcomando funciona
   - Descripciones claras en español

5. ✅ **Manejo de errores de parsing**
   - UUID invalidos rechazados
   - Tipos numéricos validados
   - DATABASE_URL requerida

6. ✅ **Tests verifican parsing de args**
   - 18 tests, todos pasando
   - Cobertura de todos los subcomandos
   - Cobertura de casos de error

7. ✅ **Compila y genera ayuda correcta**
   - `cargo build` ✅ (0 errors, 11 warnings - solo campos muertos heredados)
   - `cargo run -- --help` ✅ (help visible)
   - `cargo run -- <SUBCOMMAND> --help` ✅ (ayuda específica)

## Estadísticas del Código

| Métrica                | Valor        |
| ---------------------- | ------------ |
| Líneas en mod.rs       | 260          |
| Líneas en commands.rs  | 240          |
| Líneas en tests        | 530          |
| Tests pasando          | 18/18 (100%) |
| Subcomandos            | 7            |
| Argumentos globales    | 4            |
| Total args específicos | 24           |

## Comandos de Ejecución

```bash
# Compilar
cargo build --bin intelligence-feed-poc

# Ver ayuda principal
cargo run -- --help

# Ver ayuda de subcomando
cargo run -- escanear-feeds --help

# Ejecutar con argumentos globales
cargo run -- --verbose --db-url "postgresql://localhost" escanear-feeds

# Ejecutar tests
cargo test --test test_cli_parsing

# Ejecutar todos los tests del lib
cargo test --lib
```

## Cambios de Archivos

**Creados:**

- `src/cli/commands.rs` (nuevo módulo)
- `tests/test_cli_parsing.rs` (suite de tests)
- `TASK_12.1_COMPLETION.md` (este archivo)

**Modificados:**

- `src/cli/mod.rs` - Reescrito para agregar estructura completa

**No modificados:**

- `src/main.rs` - Ya integraba cli::run()
- Otros módulos - Sin cambios

## Estado de Deuda Técnica

**Cero deuda técnica introducida:**

- ✅ Todos los tipos están correctamente definidos
- ✅ No hay TODOs ocultando trabajo a medias
- ✅ No hay hardcoding de configuración
- ✅ No hay rutas retornando 500
- ✅ No hay fallbacks eternos

**Warnings heredados (no introducidos):**

- Imports no usados en json_api_parser.rs (anterior)
- Fields muertos en struct deserialization (anterior)
- Method no usado en cuestionador_socratico.rs (anterior)

## Próximos Pasos

La Tarea 12.1 está **COMPLETA y LISTA para integración**.

Las tareas posteriores pueden implementar la lógica de cada comando:

- Tarea 12.2: `escanear-feeds`
- Tarea 12.3: `listar-insights`
- Tarea 12.4: `reporte`
- Tarea 12.5: `validar-cruzado`
- Tarea 12.6: `auto-decidir`
- Tarea 12.7: `re-validar-todos`
- Tarea 12.8: `metricas-precision`

La estructura CLI está lista para recibir las implementaciones en cada subcomando.

---

**Aprobación para siguiente tarea:** ✅ READY
