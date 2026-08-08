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
COPY main.go ./

# Compilar binario estático
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build \
    -ldflags="-w -s" \
    -o byebut-go-backend \
    main.go

# ==========================================
# ETAPA 2: RUNTIME
# ==========================================
FROM scratch

# Copiar certificados SSL desde builder
COPY --from=builder /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/

# Copiar binario compilado
COPY --from=builder /app/byebut-go-backend /byebut-go-backend

# Exponer puerto 8081
EXPOSE 8081

# Usuario no-root (security best practice)
# Nota: scratch no tiene /etc/passwd, así que omitimos USER
# En producción, considerar usar alpine como runtime base

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD ["/byebut-go-backend"] || exit 1

# Comando de inicio
ENTRYPOINT ["/byebut-go-backend"]
