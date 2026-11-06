# ==========================================
# ByeBut Remix - Go Backend Dockerfile
# Multi-stage build para binario estático optimizado
# Tamaño final: ~10 MB
# ==========================================

# ==========================================
# ETAPA 1: BUILD
# ==========================================
FROM golang:1.21-alpine AS builder

# Instalar dependencias de build
RUN apk add --no-cache git ca-certificates

# Establecer directorio de trabajo
WORKDIR /app

# Copiar go.mod y go.sum (si existen)
COPY go.mod go.sum ./

# Descargar dependencias
RUN go mod download || true

# Copiar código fuente
COPY *.go ./

# Compilar binario estático
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
    -ldflags="-w -s" \
    -o byebut-go-backend \
    .

# ==========================================
# ETAPA 2: RUNTIME
# ==========================================
FROM alpine:3.20

# Copiar certificados SSL desde builder
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/

# Copiar binario compilado
COPY --from=builder /app/byebut-go-backend /byebut-go-backend

# Instalar wget para healthcheck (scratch no lo tiene)
RUN apk add --no-cache wget

# Exponer puerto 8081
EXPOSE 8081

# Usuario no-root (security best practice)
RUN adduser -D -u 1000 appuser && chown appuser:appuser /byebut-go-backend
USER appuser

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null --tries=1 http://localhost:8081/health || exit 1

# Comando de inicio
ENTRYPOINT ["/byebut-go-backend"]
