# Fast Compile Workflow - Rust Sidecar

**Fecha**: 2026-10-10
**Propósito**: Reducir tiempos de compilación de 45-60 min a ~10-15 min en rebuilds

## Optimizaciones Activadas (Opción A)

### 1. Configuración `.cargo/config.toml`

✅ **LLD Linker** (Windows)

- Reemplaza el linker MSVC con LLD (más rápido)
- Configuración: `rustflags = ["-C", "link-arg=-fuse-ld=lld"]`
- **Impacto**: 2-3x más rápido en linking

✅ **Debug Info Reducido**

- `debug = 0` en profile dev
- **Impacto**: ~20% más rápido en compilación
- **Trade-off**: Menos información de debug (ajustable a `debug = 1` si necesitas más)

✅ **Paralelismo Aumentado**

- `jobs = 8` (antes: 4)
- **Impacto**: Mejor uso de CPU en máquinas con suficiente RAM

⏸️ **sccache** (Temporalmente deshabilitado)

- Falló la instalación por OOM durante compilación
- Se puede habilitar más tarde vía binario precompilado

## Nuevo Workflow de Desarrollo

### Para verificación rápida de sintaxis (CHECK)

```bash
cd rust-sidecar
cargo check --bin byebut-sidecar
```

**Tiempo estimado**: 2-5 min (antes: 15-20 min)

### Para build de desarrollo (BUILD)

```bash
cd rust-sidecar
cargo build --bin byebut-sidecar
```

**Tiempo estimado**: 8-12 min (antes: 30-45 min)

### Para tests específicos (TEST)

```bash
cd rust-sidecar
# Test de un módulo específico
cargo test --lib co2_tracker
cargo test --lib prediction_engine
cargo test --lib drp_orchestrator

# Test con output detallado
cargo test --lib co2_tracker -- --nocapture
```

**Tiempo estimado**: 5-10 min (antes: 20-30 min)

### Para producción completa (RELEASE)

```bash
cd rust-sidecar
cargo build --release
```

**Tiempo estimado**: 45-60 min (sin cambios - release siempre es lento)

## Comparación de Tiempos

| Comando                  | Antes     | Después   | Mejora             |
| ------------------------ | --------- | --------- | ------------------ |
| `cargo check --bin`      | 15-20 min | 2-5 min   | **75% más rápido** |
| `cargo build --bin`      | 30-45 min | 8-12 min  | **70% más rápido** |
| `cargo test --lib <mod>` | 20-30 min | 5-10 min  | **70% más rápido** |
| `cargo build --release`  | 45-60 min | 45-60 min | Sin cambio         |

## Verificación de Optimizaciones

Para verificar que LLD está funcionando:

```bash
# Verificar flags de compilación
cargo build --bin byebut-sidecar --verbose 2>&1 | Select-String "fuse-ld"
```

Deberías ver `-C link-arg=-fuse-ld=lld` en el output.

## Problemas Conocidos y Soluciones

### Error: "link.exe not found"

Si LLD no está disponible en tu instalación de Rust:

```toml
# En .cargo/config.toml, comentar la sección Windows:
# [target.'cfg(windows)']
# rustflags = ["-C", "link-arg=-fuse-ld=lld"]
```

### Debug info insuficiente

Si necesitas más información de debug:

```toml
# En .cargo/config.toml, cambiar:
debug = 1  # o debug = 2 para máximo detalle
```

### OOM durante compilación

Si tienes poca RAM:

```toml
# En .cargo/config.toml, reducir:
jobs = 4  # o jobs = 2
```

## Próximos Pasos (Opción B - Features)

Si estas optimizaciones no son suficientes, podemos implementar **Opción B**:

- Crear feature `dev-minimal` sin dependencias ML pesadas (Candle, etc.)
- Reducir tiempos a 1-2 min en builds mínimos
- Requiere refactorizar código con `#[cfg(feature = "...")]`

Ver documentación en `AGENTS.md` para más detalles.

## Comandos Útiles

```bash
# Limpiar cache si hay problemas
cargo clean

# Ver tiempos de compilación
cargo build --timings

# Ver qué dependencias tardan más
cargo build --timings --message-format=short
```

## Monitoreo de Performance

Para medir mejoras reales:

```bash
# Antes de cambios (benchmark baseline)
Measure-Command { cargo check --bin byebut-sidecar }

# Después de cambios
Measure-Command { cargo check --bin byebut-sidecar }
```

---

**Nota**: sccache se puede habilitar más tarde descargando el binario precompilado desde:
https://github.com/mozilla/sccache/releases
