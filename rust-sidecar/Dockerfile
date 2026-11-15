# Dockerfile for Rust Sidecar - ByeBut Ecosystem
# Optimized for Coolify deployment on Hetzner
# Build context: repository root (path deps on ../rust-shared-modules)

# Build stage — debe matchear rust-toolchain.toml (channel 1.98.1) para que
# rustup no descargue un segundo toolchain en pleno build (OOM en Railway).
FROM rust:1.98-slim as builder

# Install build dependencies (including lld/clang for rapid link times)
RUN apt-get update && apt-get install -y \
    build-essential \
    pkg-config \
    libssl-dev \
    libpq-dev \
    clang \
    lld \
    mold \
    && rm -rf /var/lib/apt/lists/*

# Todos los miembros del workspace son requeridos: cargo resuelve el
# Cargo.toml raiz completo aunque solo se buildee --bin byebut-sidecar.
COPY rust-shared-modules /workspace/rust-shared-modules
COPY rust-intelligent-cache /workspace/rust-intelligent-cache
COPY ai_predictor /workspace/ai_predictor
COPY generated_apps/landing_generator/backend /workspace/generated_apps/landing_generator/backend
COPY rust-sidecar-core /workspace/rust-sidecar-core
COPY rust-media-sidecar /workspace/rust-media-sidecar
COPY rust-autonomous-sidecar /workspace/rust-autonomous-sidecar
COPY rust-prediction-sidecar /workspace/rust-prediction-sidecar
COPY rust-game-dev-sidecar /workspace/rust-game-dev-sidecar
COPY rust-dev-core-gateway /workspace/rust-dev-core-gateway
COPY rust-sidecar /workspace/rust-sidecar
COPY rust-patent-forge /workspace/rust-patent-forge
COPY byebut-lab /workspace/byebut-lab

# Manifests del workspace + lockfile para build reproducible
COPY Cargo.toml /workspace/Cargo.toml
COPY Cargo.lock /workspace/Cargo.lock

WORKDIR /workspace/rust-sidecar

# Build release (optimized for production with fast lld/mold linker)
ENV RUSTFLAGS="-C link-arg=-fuse-ld=lld"
RUN cargo build --release --bin byebut-sidecar

# Runtime stage
FROM debian:bookworm-slim

WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    curl \
    libssl3 \
    libpq5 \
    && rm -rf /var/lib/apt/lists/*

# Copy binary from builder
# El target dir es compartido del workspace (/workspace/target), no por crate.
COPY --from=builder /workspace/target/release/byebut-sidecar /usr/local/bin/byebut-sidecar

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8080/health || exit 1

# Run the application
CMD ["byebut-sidecar"]
