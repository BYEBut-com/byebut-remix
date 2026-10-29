#!/usr/bin/env bash

set -Eeuo pipefail

if [[ "${BYEBUT_LOCAL_ENV_PREPARED:-}" != "true" ]]; then
    printf 'Start the local environment with node scripts/setup/start-local.mjs to isolate external integrations.\n' >&2
    exit 1
fi

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

PORT_PLAN="$(node scripts/setup/local-ports.mjs --tsv)"
IFS=$'\t' read -r FRONTEND_PORT BACKEND_PORT RUST_PORT <<< "$PORT_PLAN"
BACKEND_URL="http://127.0.0.1:${BACKEND_PORT}"
RUST_URL="http://127.0.0.1:${RUST_PORT}"
FRONTEND_ORIGINS="http://localhost:${FRONTEND_PORT},http://127.0.0.1:${FRONTEND_PORT}"
SERVICE_PIDS=()

cleanup() {
    trap - EXIT INT TERM
    for pid in "${SERVICE_PIDS[@]}"; do
        kill "$pid" 2>/dev/null || true
    done
    for pid in "${SERVICE_PIDS[@]}"; do
        wait "$pid" 2>/dev/null || true
    done
}
trap cleanup EXIT INT TERM

wait_for_http() {
    local url="$1"
    local name="$2"
    local timeout_seconds="${3:-900}"
    for _ in $(seq 1 "$timeout_seconds"); do
        if curl --silent --show-error --fail "$url" >/dev/null 2>&1; then
            printf '%s ready: %s\n' "$name" "$url"
            return 0
        fi
        sleep 1
    done
    printf '%s did not become ready: %s\n' "$name" "$url" >&2
    return 1
}

printf 'Starting isolated ByeBut development ports: frontend=%s backend=%s rust=%s\n' \
    "$FRONTEND_PORT" "$BACKEND_PORT" "$RUST_PORT"

(
    cd rust-sidecar
    env -u RAILWAY_ENVIRONMENT NODE_ENV=development HOST=127.0.0.1 PORT="$RUST_PORT" \
        CORS_ALLOWED_ORIGINS="$FRONTEND_ORIGINS" \
        ENABLE_AUTONOMOUS_BACKGROUND_TASKS=false \
        cargo run --bin byebut-sidecar
) &
SERVICE_PIDS+=("$!")
wait_for_http "$RUST_URL/health" 'Rust sidecar'

env -u RAILWAY_ENVIRONMENT NODE_ENV=development HOST=127.0.0.1 PORT="$BACKEND_PORT" \
    RUST_SIDECAR_URL="$RUST_URL" ENABLE_BACKGROUND_JOBS=false ENABLE_AUXILIARY_JOBS=false \
    npm run dev:server &
SERVICE_PIDS+=("$!")
wait_for_http "$BACKEND_URL/ready" 'Express backend' 60

env -u RAILWAY_ENVIRONMENT NODE_ENV=development PORT="$FRONTEND_PORT" HOSTNAME=127.0.0.1 \
    BACKEND_URL="$BACKEND_URL" NEXT_PUBLIC_API_URL="$BACKEND_URL" \
    NEXT_PUBLIC_BACKEND_URL="$BACKEND_URL" \
    NEXT_PUBLIC_BACKEND_WS_URL="ws://127.0.0.1:${BACKEND_PORT}" \
    RUST_SIDECAR_URL="$RUST_URL" NEXT_PUBLIC_RUST_SIDECAR_URL="$RUST_URL" \
    NEXT_PUBLIC_SWARM_API_URL="$RUST_URL/api/swarm" \
    NEXT_PUBLIC_RUST_SIDECAR_WS_URL="ws://127.0.0.1:${RUST_PORT}" \
    NEXT_PUBLIC_WS_URL="ws://127.0.0.1:${RUST_PORT}/ws" \
    FRONTEND_URL="http://127.0.0.1:${FRONTEND_PORT}" \
    npm run dev &
SERVICE_PIDS+=("$!")
wait_for_http "http://127.0.0.1:${FRONTEND_PORT}" 'Next.js frontend'

printf '\nByeBut local listo.\nFrontend: %s\nBackend:  %s\nRust:     %s\n' \
    "http://127.0.0.1:${FRONTEND_PORT}" "$BACKEND_URL" "$RUST_URL"
printf 'Aviso: Supabase Auth local no está configurado; signup y onboarding no están disponibles en este entorno.\n'
printf 'Ctrl+C detiene únicamente los procesos iniciados por esta sesión.\n'
wait
