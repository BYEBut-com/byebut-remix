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

# Preserve sibling layout: rust-sidecar and rust-shared-modules must be adjacent
# because rust-sidecar depends on ../rust-shared-modules
COPY rust-shared-modules /workspace/rust-shared-modules
COPY rust-sidecar /workspace/rust-sidecar

# Workspace root manifest (required by rust-shared-modules workspace deps)
COPY Cargo.toml /workspace/Cargo.toml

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
COPY --from=builder /workspace/rust-sidecar/target/release/byebut-sidecar /usr/local/bin/byebut-sidecar

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8080/health || exit 1

# Run the application
CMD ["byebut-sidecar"]
