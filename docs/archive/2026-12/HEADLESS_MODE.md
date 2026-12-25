> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# Headless Mode - CI/CD Automation

## Overview

The Headless Generator is a CLI binary for automated app generation in CI/CD pipelines. It provides a command-line interface for generating, regenerating, and checking the status of apps without requiring a web interface.

## Installation

Build the headless generator binary:

````bash
cd rust-sidecar
cargo build --release --bin headless-generator

```text
The binary will be available at:

- Linux/macOS: `target/release/headless-generator`
- Windows: `target/release/headless-generator.exe`

## Usage

### Generate a New App

```bash
headless-generator generate \
  --template wellness \
  --app-name MyApp \
  --description "My wellness app" \
  --region global \
  --output ./generated \
  --json

```text
**Options:**

- `--template <template>`: Template name (wellness, parental, co2, biomimesis, typescript_nextjs, etc.)
- `--app-name <name>`: App name
- `--description <desc>`: App description (optional)
- `--region <region>`: Region code (default: global)
- `--output <path>`: Output directory
- `--json`: Output JSON format for CI/CD parsing

**Valid Templates:**

- Original: wellness, parental, co2, biomimesis
- TypeScript: typescript_nextjs, typescript_react, typescript_node_express, typescript_node_fastify, typescript_nestjs, typescript_serverless
- Python: python_django, python_flask, python_fastapi, python_streamlit, python_dash
- Go: go_gin, go_echo, go_standard_library, go_grpc
- Java/Kotlin: java_spring_boot, java_quarkus, kotlin_spring_boot, kotlinktor
- C#/.NET: csharp_aspnet_core, csharp_aspnet_webapi, csharp_blazor
- PHP: php_laravel, php_wordpress
- Ruby: ruby_rails, ruby_sinatra
- Swift: swift_uikit, swift_vapor
- Dart: dart_flutter, dart_serverpod
- C++: cpp_boost_asio, cpp_otel

### Regenerate an Existing App

```bash
headless-generator regenerate \
  --app-id <uuid> \
  --output ./regenerated \
  --json

```text
**Options:**

- `--app-id <uuid>`: App ID (UUID)
- `--output <path>`: Output directory
- `--json`: Output JSON format

### Check App Status

```bash
headless-generator status \
  --app-id <uuid> \
  --json

```text
**Options:**

- `--app-id <uuid>`: App ID (UUID)
- `--json`: Output JSON format

## Output Format

### JSON Output (with `--json` flag)

**Generate/Regenerate:**

```json
{
  "status": "generated",
  "app_id": "550e8400-e29b-41d4-a716-446655440000",
  "app_name": "MyApp",
  "template": "wellness",
  "files_generated": 45,
  "output_path": "./generated",
  "diagnostics": ["Template: wellness", "Region: global", "Output: ./generated"],
  "duration_ms": 1234,
  "success": true
}

```text
**Status:**

```json
{
  "app_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "generated",
  "created_at": "2026-10-06T10:00:00Z",
  "generated_at": "2026-10-06T10:05:00Z",
  "file_count": 45
}

```text
### Human-Readable Output (without `--json` flag)

```✓ App generated successfully
  App ID: 550e8400-e29b-41d4-a716-446655440000
  App Name: MyApp
  Template: wellness
  Files: 45
  Output: ./generated
  Duration: 1234ms

```text
## CI/CD Integration

### GitHub Actions

```yaml
name: Generate App

on:
  push:
    branches: [main]

jobs:
  generate:
    runs-on: ubuntu-latest
    steps:

      - uses: actions/checkout@v3

      - name: Install Rust
        uses: actions-rs/toolchain@v1
        with:
          toolchain: stable

      - name: Build headless generator
        run: |
          cd rust-sidecar
          cargo build --release --bin headless-generator

      - name: Generate app
        run: |
          ./rust-sidecar/target/release/headless-generator generate \
            --template wellness \
            --app-name MyApp \
            --output ./generated \
            --json > result.json

      - name: Upload generated app
        uses: actions/upload-artifact@v3
        with:
          name: generated-app
          path: ./generated

```text
### Railway Deploy

```yaml
name: Deploy to Railway

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:

      - uses: actions/checkout@v3

      - name: Install Rust
        uses: actions-rs/toolchain@v1
        with:
          toolchain: stable

      - name: Build headless generator
        run: |
          cd rust-sidecar
          cargo build --release --bin headless-generator

      - name: Generate and deploy
        env:
          RAILWAY_TOKEN: ${{ secrets.RAILWAY_TOKEN }}
        run: |
          ./rust-sidecar/target/release/headless-generator generate \
            --template wellness \
            --app-name MyApp \
            --output ./generated \
            --json > result.json

          # Deploy to Railway using the generated files
          railway up

```text
## Environment Variables

The headless generator respects the following environment variables:

- `DATABASE_URL`: PostgreSQL connection string (for app metadata storage)
- `APP_SECRETS_ENCRYPTION_KEY`: AES-256-GCM encryption key for secrets
- `RAILWAY_TOKEN`: Railway API token (for deployment integration)

## Error Handling

The headless generator returns non-zero exit codes on errors:

- `1`: Invalid template or app ID
- `2`: File system error (cannot create output directory)
- `3`: Generation/regeneration failed

Error output in JSON format:

```json
{
  "status": "error",
  "error": "Invalid template: invalid_template. Valid templates: wellness, parental, co2, ...",
  "success": false
}

```text
## Performance

Typical generation times (on modern hardware):

- Simple templates (wellness, parental): ~1-2 seconds
- Complex templates (full-stack apps): ~3-5 seconds
- Regeneration (with caching): ~0.5-1 second

## Limitations

- No interactive prompts (fully automated)
- No hot-reload (use Live Preview service for development)
- No real-time progress updates (check logs for detailed output)
- No web UI (use the main generator interface for interactive use)

## Troubleshooting

### "Invalid template" error

Ensure the template name is one of the valid templates listed above. Template names are case-sensitive.

### "Failed to create output directory" error

Check that:

- The parent directory exists
- You have write permissions
- The path is not too long (Windows limitation)

### Generation fails silently

Check the logs for detailed error messages. Use `--json` flag to get structured error output.

## Future Enhancements

- Parallel generation for multiple apps
- Incremental generation (only changed files)
- Direct deployment to cloud providers
- Integration with prediction engines for optimization
- Custom template support
````
