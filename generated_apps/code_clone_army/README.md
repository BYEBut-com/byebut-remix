# Code Clone Army CLI

Herramienta CLI de escritorio que genera múltiples variaciones de código optimizadas a partir de código fuente.

## Características

- **Multi-lenguaje**: Soporta Rust, TypeScript, Python
- **Múltiples variaciones**: Genera hasta 10 variaciones optimizadas en un solo comando
- **Optimizaciones**: Niveles de optimización (basic, aggressive, experimental)
- **Tipos de variación**: Performance, memoria, legibilidad, error handling, async
- **Lifetime license**: $49 USD (pago único)
- **Cross-platform**: Windows, Mac, Linux

## Tech Stack

- **Lenguaje**: Rust
- **CLI Framework**: Clap
- **Pagos**: Mercado Pago (Uruguay)

## Instalación

### Desde código fuente

```bash
# Prerrequisitos: Rust 1.70+
git clone <repo-url>
cd code_clone_army
cargo build --release
```

El binario se generará en `target/release/cca` (o `cca.exe` en Windows).

### Desde release precompilado (recomendado)

Descarga el binario para tu plataforma desde GitHub Releases:

- Windows: `cca-x86_64-pc-windows-msvc.exe`
- Mac: `cca-x86_64-apple-darwin`
- Linux: `cca-x86_64-unknown-linux-gnu`

Mueve el binario a tu PATH:

```bash
# Linux/Mac
sudo mv cca /usr/local/bin/

# Windows (agregar a PATH manualmente)
# O usa PowerShell:
[Environment]::SetEnvironmentVariable("Path", $env:Path + ";C:\path\to\cca", "User")
```

## Uso

### Comandos principales

```bash
# Generar variaciones de código
cca generate --input src/main.rs --count 10 --optimization basic

# Con salida personalizada
cca generate -i src/main.ts -o ./variations -c 5 -l typescript

# Ver estado de licencia
cca license

# Activar licencia
cca license --key YOUR_LICENSE_KEY

# Comprar licencia (abre Mercado Pago)
cca purchase

# Listar variaciones generadas
cca list --output ./variations
```

### Ejemplos

#### Rust

```bash
cca generate --input my_crate/src/lib.rs --language rust --count 10
```

Genera 10 variaciones del archivo Rust con diferentes optimizaciones:

- `lib_variation_1.rs` - Performance optimized
- `lib_variation_2.rs` - Memory efficient
- `lib_variation_3.rs` - Readability improved
- `lib_variation_4.rs` - Error handling enhanced
- `lib_variation_5.rs` - Async converted
- ... y más

#### TypeScript

```bash
cca generate --input src/utils.ts --language typescript --optimization aggressive
```

#### Python

```bash
cca generate --input app.py --language python --count 5
```

## Tipos de Variación

- **performance_optimized**: Optimizaciones de rendimiento
- **memory_efficient**: Reducción de uso de memoria
- **readability_improved**: Mejora de legibilidad
- **error_handling_enhanced**: Manejo de errores mejorado
- **async_converted**: Conversión a async/await

## Niveles de Optimización

- **basic**: Optimizaciones estándar
- **aggressive**: Inline functions, loop unrolling, cache
- **experimental**: Optimizaciones experimentales y compiler hints

## Licencia

### Pricing

- **Lifetime License**: $49 USD (pago único)
- **Incluye**:
  - Generación ilimitada de variaciones
  - Soporte para 3 lenguajes
  - Todos los niveles de optimización
  - Actualizaciones gratuitas

### Comprar Licencia

```bash
cca purchase
```

Esto abrirá el checkout de Mercado Pago donde podrás pagar con:

- Tarjeta de crédito/débito
- Mercado Pago
- Transferencia bancaria
- Efectivo en puntos de pago

### Activar Licencia

Después de la compra, recibirás una license key por email:

```bash
cca license --key YOUR_LICENSE_KEY
```

## Integración Mercado Pago

### Backend API (para producción)

El CLI se comunica con el backend de Mercado Pago para:

1. Crear preferencias de pago
2. Validar licencias
3. Verificar pagos

Endpoints:

- `POST /api/checkout/create` - Crear preferencia de pago
- `POST /api/license/validate` - Validar license key
- `POST /api/payments/webhook` - Webhook de Mercado Pago

## Empaquetado para Distribución

### Windows

```bash
cargo build --release --target x86_64-pc-windows-msvc
```

Genera `target/x86_64-pc-windows-msvc/release/cca.exe`

### Mac

```bash
cargo build --release --target x86_64-apple-darwin
```

Genera `target/x86_64-apple-darwin/release/cca`

### Linux

```bash
cargo build --release --target x86_64-unknown-linux-gnu
```

Genera `target/x86_64-unknown-linux-gnu/release/cca`

### Crear instalador (opcional)

Para Windows, puedes usar NSIS o WiX para crear un instalador `.msi`.
Para Mac, puedes crear un `.dmg` con `create-dmg`.
Para Linux, puedes crear un `.deb` o `.rpm`.

## Estructura del Proyecto

```
code_clone_army/
├── src/
│   └── main.rs       # CLI principal + Code Clone Engine
├── Cargo.toml
└── README.md
```

## Desarrollo

```bash
# Build de desarrollo
cargo build

# Run con logs
RUST_LOG=debug cargo run -- generate --input test.rs

# Tests
cargo test

# Release build
cargo build --release
```

## Troubleshooting

### "No valid license found"

Comprar licencia con `cca purchase` y activar con `cca license --key KEY`.

### "Could not detect language"

Especifica el lenguaje con `--language rust` (o `typescript`, `python`).

### "Input file not found"

Verifica que la ruta al archivo sea correcta. Usa rutas absolutas si hay problemas.

## Roadmap

- [ ] Integración con LLM para variaciones más inteligentes
- [ ] Soporte para más lenguajes (Go, Java, C#)
- [ ] Plugin system para optimizaciones custom
- [ ] GUI opcional (Tauri)
- [ ] Integración con GitHub Copilot

## Licencia

Copyright © 2026 ByeBut. Todos los derechos reservados.

## Soporte

Email: support@byebut.com
Issues: https://github.com/byebut/code-clone-army/issues
