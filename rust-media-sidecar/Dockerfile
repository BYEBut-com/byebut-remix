FROM rust:1.98-slim AS builder

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential pkg-config libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Workspace root (rust-media-sidecar is a member and uses workspace deps).
# Cargo requires manifests for ALL workspace members to be present.
WORKDIR /workspace
COPY Cargo.toml Cargo.toml
COPY Cargo.lock Cargo.lock

# All workspace member crates (manifests + sources; cargo parses every member)
COPY rust-shared-modules rust-shared-modules
COPY rust-intelligent-cache rust-intelligent-cache
COPY crates/byebut-chain-node crates/byebut-chain-node
COPY ai_predictor ai_predictor
COPY generated_apps/landing_generator/backend generated_apps/landing_generator/backend
COPY rust-sidecar-core rust-sidecar-core
COPY rust-media-sidecar rust-media-sidecar
COPY rust-autonomous-sidecar rust-autonomous-sidecar
COPY rust-prediction-sidecar rust-prediction-sidecar
COPY rust-game-dev-sidecar rust-game-dev-sidecar
COPY rust-dev-core-gateway rust-dev-core-gateway

WORKDIR /workspace/rust-media-sidecar
RUN cargo build --locked --release --bin rust-media-sidecar

FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /workspace/target/release/rust-media-sidecar /usr/local/bin/rust-media-sidecar

ENV RUST_MEDIA_SIDECAR_HOST=0.0.0.0
ENV RUST_MEDIA_SIDECAR_PORT=8083

EXPOSE 8083

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl --fail --silent http://127.0.0.1:8083/ready || exit 1

CMD ["rust-media-sidecar"]
