FROM rust:1.98-slim AS builder

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential pkg-config \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY Cargo.toml Cargo.toml
COPY Cargo.lock Cargo.lock
COPY src src
RUN cargo build --locked --release --bin rust-media-sidecar

FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=builder /app/target/release/rust-media-sidecar /usr/local/bin/rust-media-sidecar

ENV RUST_MEDIA_SIDECAR_HOST=0.0.0.0
ENV RUST_MEDIA_SIDECAR_PORT=8083

EXPOSE 8083

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl --fail --silent http://127.0.0.1:8083/ready || exit 1

CMD ["rust-media-sidecar"]
