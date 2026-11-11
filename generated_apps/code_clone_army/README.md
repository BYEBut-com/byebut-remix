# Code Clone Army CLI

Herramienta CLI de escritorio que genera múltiples variaciones de código optimizadas a partir de código fuente.

**Status**: ✅ READY FOR DEPLOYMENT (2026-11-08)

## Características

- **Motor LLM real**: Genera variaciones con `byebut-mistral` vía Ollama local — código real, no templates
- **Verification loop**: Cada variación se compila (`rustc` / `tsc` / `py_compile`) y se reintenta con feedback del error hasta `--max-attempts`
- **Few-shot opcional**: `--dataset DIR` recupera ejemplos relevantes (.txt/.md/.jsonl) para guiar la generación
- **Multi-lenguaje**: Soporta Rust, TypeScript, Python
- **Múltiples variaciones**: Genera hasta 10 variaciones en un solo comando
- **Manifest**: `variations_manifest.json` con estado de verificación por variante
- **Engine heuristic**: `--engine heuristic` conserva el modo legacy sin LLM
- **Optimizaciones**: Niveles de optimización (basic, aggressive, experimental)
- **Tipos de variación**: Performance, memoria, legibilidad, error handling, async
- **Lifetime license**: $49 USD (pago único)
- **Cross-platform**: Windows, Mac, Linux
- **Backend integration**: ByeBut server with Mercado Pago

## Requisitos para el motor LLM

- [Ollama](https://ollama.com) corriendo en `localhost:11434`
- Modelo `byebut-mistral` (o el que definas en `CCA_OLLAMA_MODEL`):

```bash
ollama pull byebut-mistral   # o: ollama create byebut-mistral -f Modelfile
```

Variables de entorno:

| Var                  | Default                  | Descripción                               |
| -------------------- | ------------------------ | ----------------------------------------- |
| `CCA_OLLAMA_URL`     | `http://localhost:11434` | URL del servidor Ollama                   |
| `CCA_OLLAMA_MODEL`   | `byebut-mistral:latest`  | Modelo a usar                             |
| `CCA_MAX_TOKENS`     | `4096`                   | Máximo de tokens de salida por generación |
| `CCA_OLLAMA_TIMEOUT` | `300`                    | Timeout por request (segundos)            |
| `CCA_API_URL`        | backend Railway          | URL del backend de licencias              |

## Tech Stack

- **Lenguaje**: Rust
- **CLI Framework**: Clap
- **Pagos**: Mercado Pago (Uruguay)
- **Backend**: Node.js/Express (ByeBut server)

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
# Generar variaciones de código (motor LLM + verificación)
cca generate --input src/main.rs --count 10 --optimization basic

# Con dataset few-shot y más reintentos de verificación
cca generate -i src/main.rs -c 5 --dataset ../../.agents/training/canonical --max-attempts 3

# Engine legacy sin LLM (sin verificación)
cca generate -i src/main.rs -c 10 --engine heuristic

# Con salida personalizada
cca generate -i src/main.ts -o ./variations -c 5 -l typescript

# Ver estado de licencia
cca license

# Activar licencia
cca license --key YOUR_LICENSE_KEY

# Comprar licencia (checkout real de Mercado Pago, requiere email)
cca purchase --email you@example.com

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
cca purchase --email you@example.com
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

El CLI se comunica con el backend de ByeBut para licencias y pagos:

1. `POST /api/v1/code-clone-army/checkout` - Crear preferencia de pago (registra compra pendiente)
2. `POST /api/v1/code-clone-army/validate` - Validar license key (lookup por hash SHA-256)
3. `POST /api/v1/code-clone-army/generate` - Emitir licencia tras pago aprobado (verifica pago contra API de Mercado Pago)
4. `POST /api/v1/code-clone-army/status` - Consultar estado de compra
5. `POST /api/payments/webhook` - Webhook unificado de Mercado Pago: pagos `approved` con referencia `cca-*` emiten la licencia automáticamente; `refunded` la revoca

### Seguridad de licencias

- Keys de 32 caracteres generadas con CSPRNG (~160 bits de entropía)
- Solo se almacena el hash SHA-256 de cada key en Supabase (`cca_licenses`) — una filtración de DB no expone keys utilizables
- Compras persistidas en `cca_purchases` con `external_reference` único (`cca-<uuid>`)
- Fulfillment idempotente por compra y por payment ID
- El CLI revalida la licencia online en cada uso; 30 días de gracia offline para licencias previamente validadas
- Variable de entorno `CCA_API_URL` permite apuntar a otro backend (default: producción Railway)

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
