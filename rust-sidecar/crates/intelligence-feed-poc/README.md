# Intelligence Feed POC - Evaluación de Decisiones con Aprendizaje Verificable

POC de evaluación de decisiones que agrega conocimiento de fuentes heterogéneas, aplica análisis rigurosos, valida insights mediante consenso, detecta obsolescencia temporal, y **registra resultados reales** para medir el error de las predicciones.

**Este es un laboratorio de medición, no un sistema autónomo que se modifica solo.**

## Características

- **Agregación Multi-Fuente**: RSS, JSON API, HTML scraping
- **13 Análisis**:
  - 6 matemáticos (ROI, MonteCarlo, Bayesiano, Sensibilidad, Matriz, Intervalos)
  - 5 razonamiento profundo (Analogías, Socrático, Sesgos, MultiNicho, Métricas Temporales)
  - 1 ético (6 principios con poder de veto)
  - 1 validación cruzada de fuentes
- **Detección de Obsolescencia**: Decay exponencial temporal
- **Evaluación de Umbrales**: 8 umbrales configurables para recomendación
- **Registro de Resultados**: Persiste ROI/tiempo reales vs estimados
- **Cálculo de Error**: RMSE contra resultados reales (no contra predicciones)

## Setup

### 1. Configurar Base de Datos

Ejecutar la migración SQL en Supabase:

```bash
cd rust-sidecar/crates/intelligence-feed-poc
psql $DATABASE_URL < src/persistencia/schema.sql
```

O usando Supabase CLI:

```bash
supabase db push
```

### 2. Configurar Variables de Entorno

```bash
cp .env.example .env
# Editar .env con tus credenciales
```

Variables requeridas:

- `DATABASE_URL`: Postgres connection string
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key para RLS

Variables opcionales:

- `REDIS_URL`: Cache (sistema opera sin Redis)
- `GITHUB_TOKEN`: Para auto-crear issues
- `GITHUB_REPO`: Repositorio destino (e.g., "byebut/ByeBut-Remix")

### 3. Compilar

```bash
cargo build --release
```

### 4. Ejecutar

```bash
# Ver ayuda
./target/release/intelligence-feed-poc --help

# Escanear feeds
./target/release/intelligence-feed-poc escanear-feeds

# Listar insights
./target/release/intelligence-feed-poc listar-insights

# Ejecutar análisis completo
./target/release/intelligence-feed-poc auto-decidir <insight_id>

# Ver métricas
./target/release/intelligence-feed-poc metricas-precision

# Registrar el resultado real de una decisión
./target/release/intelligence-feed-poc registrar-resultado <insight_id> \
  --roi-real 85.5 \
  --tiempo-real-dias 6 \
  --resultado "implementado sin regresiones" \
  --leccion "La estimación fue conservadora"
```

## Arquitectura

```
intelligence-feed-poc/
├── src/
│   ├── agregacion/         # Sistema de agregación de feeds
│   │   └── parsers/        # RSS, JSON API, HTML
│   ├── analisis/
│   │   ├── matematicos/    # 6 análisis matemáticos
│   │   ├── razonamiento/   # 5 análisis de razonamiento
│   │   └── etico/          # Evaluación ética
│   ├── validacion/         # Validación cruzada + obsolescencia
│   ├── decision/           # Motor de decisión
│   ├── integracion/        # Cliente GitHub
│   ├── persistencia/       # Capa de datos (SQLx)
│   ├── cache/              # Redis opcional
│   ├── config/             # Configuración y umbrales
│   ├── aprendizaje/        # Evaluación de resultados reales
│   └── cli/                # 8 subcomandos
├── Cargo.toml
├── .env.example
└── README.md
```

## CLI Subcomandos

| Comando                    | Descripción                                               |
| -------------------------- | --------------------------------------------------------- |
| `escanear-feeds`           | Fetch y parsea 5 fuentes configuradas                     |
| `listar-insights`          | Lista insights con puntajes                               |
| `reporte <id>`             | Muestra análisis detallado                                |
| `validar-cruzado <id>`     | Ejecuta validación cross-source                           |
| `auto-decidir <id>`        | Pipeline completo + decisión                              |
| `re-validar-todos`         | Detecta insights obsoletos                                |
| `metricas-precision`       | Calcula métricas del POC                                  |
| `registrar-resultado <id>` | Guarda el resultado real y mide el error de la predicción |

## Cómo aprende de verdad

**Este sistema NO modifica su código automáticamente.** El ciclo verificable es:

1. `auto-decidir` guarda una predicción y la decisión recomendada.
2. Una persona ejecuta, rechaza o corrige la propuesta en el mundo real.
3. `registrar-resultado` guarda el ROI real, el tiempo real y la lección observados.
4. `metricas-precision` calcula el RMSE comparando `roi_estimado` contra `roi_real`.
5. Una mejora futura debe demostrar menor error sobre datos históricos antes de cambiar umbrales o modelos.

**En lenguaje simple**: primero predice, después espera el resultado del mundo real y recién entonces mide si tenía razón. Sin ese cierre humano, no hay aprendizaje verificable.

Este es un **cuaderno de resultados** con una regla para puntuarlos, no un organismo que se mejora solo.

## Umbrales Configurables

| Variable                   | Default | Descripción           |
| -------------------------- | ------- | --------------------- |
| `AUTO_EXEC_ROI_MINIMO`     | 200.0   | ROI mínimo (%)        |
| `AUTO_EXEC_EXITO_MINIMO`   | 0.70    | Probabilidad éxito    |
| `AUTO_EXEC_MONTECARLO_MIN` | 0.50    | Success rate MC       |
| `AUTO_EXEC_PUNTAJE_MIN`    | 60.0    | Puntaje matriz        |
| `AUTO_EXEC_COSTO_MAX`      | 5000.0  | Costo máximo USD      |
| `AUTO_EXEC_ETICO_MIN`      | 6.0     | Puntaje ético (veto)  |
| `AUTO_EXEC_CONSENSO_MIN`   | 70.0    | Consenso fuentes (%)  |
| `AUTO_EXEC_DECAY_MIN`      | 0.50    | Factor decay temporal |

## Estado Actual (8 sept 2026)

**Verificado**:

- ✅ `cargo check -p intelligence-feed-poc` compila desde `rust-sidecar/`
- ✅ Módulo `aprendizaje/mod.rs` con clasificación (Éxito/Parcial/Fallo/SinDatos)
- ✅ CLI `registrar-resultado` cableado con guardia de integridad (falla sin decisión previa)
- ✅ CLI `metricas-precision` calcula RMSE contra `roi_real` (no vs promedio de predicciones)
- ✅ Tests unitarios en `aprendizaje/mod.rs` y `metricas_precision.rs`

**No verificado en este sandbox**:

- ❌ Ejecución de `registrar-resultado` contra Postgres vivo (sin credenciales/DB del turno)
- ❌ Tests de integración con DB real
- ❌ Que Bayes/analogías/Monte Carlo consuman la lección nueva (fase 2)

**Contrato de honestidad**:

- Este es un **POC de evaluación**, no "IA autónoma"
- Compilar + tests unitarios ≠ aprendizaje en producción
- Sin fila en `intelligence.decisiones_historicas` generada por comando contra DB real, el circuito vertical no está cerrado

## Status Implementación

**Tarea 1 completada**:

- ✅ Estructura de proyecto Cargo workspace
- ✅ Módulos definidos (9 módulos principales)
- ✅ Schema SQL con 5 tablas + índices + RLS
- ✅ Modelos Rust con SQLx derives
- ✅ Sistema de configuración con defaults
- ✅ CLI skeleton con 8 subcomandos (incluye `registrar-resultado`)
- ✅ Connection pooling configurado
- ✅ `.env.example` completo

**Próximos pasos** (fase 2 - aprendizaje real):

- [ ] Registrar un resultado real contra Postgres de dev
- [ ] Verificar fila en `decisiones_historicas` con SELECT
- [ ] Demostrar que RMSE cambia con ≥N resultados reales
- [ ] Comando que emite diff/patch candidato + score holdout (sin aplicar)
- [ ] Gate humano: sin flag/aprobación, cero escritura fuera de tablas de inteligencia

## Licencia

MIT - ByeBut LATAM Team
