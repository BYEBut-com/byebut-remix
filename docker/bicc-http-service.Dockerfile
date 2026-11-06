# BICC HTTP Service Docker Image
# Multi-stage build for production deployment

# Stage 1: Build
FROM rust:1.75-slim as builder

WORKDIR /app

# Install build dependencies
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Copy Cargo files
COPY rust-shared-modules/Cargo.toml rust-shared-modules/Cargo.lock ./
COPY rust-shared-modules/src ./src

# Build release binary
RUN cargo build --release --bin bicc-http-service

# Stage 2: Runtime
FROM debian:bookworm-slim

WORKDIR /app

# Install runtime dependencies
RUN apt-get update && apt-get install -y \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN useradd -m -u 1000 bicc

# Copy binary from builder
COPY --from=builder /app/target/release/bicc-http-service /app/bicc-http-service

# Set permissions
RUN chown -R bicc:bicc /app

# Switch to non-root user
USER bicc

# Expose port
EXPOSE 8080

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8080/health || exit 1

# Environment variables
ENV BICC_CACHE_DIR=/app/.bicc_cache
ENV BICC_PORT=8080
ENV RUST_LOG=info

# Run the service
CMD ["/app/bicc-http-service"]
