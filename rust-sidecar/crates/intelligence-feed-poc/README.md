# Intelligence Feed POC - Sistema de Inteligencia con Razonamiento Profundo

Sistema autónomo de inteligencia que agrega conocimiento de 5 fuentes tecnológicas heterogéneas, aplica 13 tipos de análisis rigurosos, valida insights mediante consenso de múltiples fuentes, detecta obsolescencia temporal, y toma decisiones automáticas basadas en 8 umbrales configurables.

## Características

- **Agregación Multi-Fuente**: RSS, JSON API, HTML scraping
- **13 Análisis**:
  - 6 matemáticos (ROI, MonteCarlo, Bayesiano, Sensibilidad, Matriz, Intervalos)
  - 5 razonamiento profundo (Analogías, Socrático, Sesgos, MultiNicho, Métricas Temporales)
  - 1 ético (6 principios con poder de veto)
  - 1 validación cruzada de fuentes
- **Detección de Obsolescencia**: Decay exponencial temporal
- **Decisión Autónoma**: 8 umbrales configurables
- **Integración GitHub**: Auto-creación de issues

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
│   └── cli/                # 7 subcomandos
├── Cargo.toml
├── .env.example
└── README.md
```

## CLI Subcomandos

| Comando | Descripción |
|---------|-------------|
| `escanear-feeds` | Fetch y parsea 5 fuentes configuradas |
| `listar-insights` | Lista insights con puntajes |
| `reporte <id>` | Muestra análisis detallado |
| `validar-cruzado <id>` | Ejecuta validación cross-source |
| `auto-decidir <id>` | Pipeline completo + decisión |
| `re-validar-todos` | Detecta insights obsoletos |
| `metricas-precision` | Calcula métricas del POC |

## Umbrales Configurables

| Variable | Default | Descripción |
|----------|---------|-------------|
| `AUTO_EXEC_ROI_MINIMO` | 200.0 | ROI mínimo (%) |
| `AUTO_EXEC_EXITO_MINIMO` | 0.70 | Probabilidad éxito |
| `AUTO_EXEC_MONTECARLO_MIN` | 0.50 | Success rate MC |
| `AUTO_EXEC_PUNTAJE_MIN` | 60.0 | Puntaje matriz |
| `AUTO_EXEC_COSTO_MAX` | 5000.0 | Costo máximo USD |
| `AUTO_EXEC_ETICO_MIN` | 6.0 | Puntaje ético (veto) |
| `AUTO_EXEC_CONSENSO_MIN` | 70.0 | Consenso fuentes (%) |
| `AUTO_EXEC_DECAY_MIN` | 0.50 | Factor decay temporal |

## Status Implementación

**Tarea 1 completada**:
- ✅ Estructura de proyecto Cargo workspace
- ✅ Módulos definidos (9 módulos principales)
- ✅ Schema SQL con 5 tablas + índices + RLS
- ✅ Modelos Rust con SQLx derives
- ✅ Sistema de configuración con defaults
- ✅ CLI skeleton con 7 subcomandos
- ✅ Connection pooling configurado
- ✅ `.env.example` completo

**Próximos pasos** (tareas 2-19):
- [ ] Implementar parsers de feeds
- [ ] Implementar 13 análisis
- [ ] Tests unitarios y property-based
- [ ] Integración GitHub
- [ ] Systemd timer

## Licencia

MIT - ByeBut LATAM Team
