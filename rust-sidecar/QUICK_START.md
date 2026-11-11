# RUST SIDECAR - QUICK START

**Tiempo estimado**: 10 minutos  
**Objetivo**: Rust sidecar corriendo localmente

---

## ⚡ Setup Rápido (Windows)

### 1. Verificar Rust

```powershell
rustc --version
# Si no está instalado: https://rustup.rs/
```

### 2. Clonar y Configurar

```powershell
cd "c:\Users\byebu\Desktop\ByeBut Remix\rust-sidecar"

# Copiar .env
Copy-Item .env.example .env

# Compilar (primera vez tarda ~2-3 min)
cargo build --release
```

### 3. Ejecutar

```powershell
cargo run --release

# ✓ Server corriendo en http://127.0.0.1:8080
```

### 4. Verificar

```powershell
# Test 1: Health Check
curl http://localhost:8080/api/health

# Test 2: CO2 Calculation
curl -X POST http://localhost:8080/api/co2/calculate-savings `
  -H "Content-Type: application/json" `
  -d '{\"screen_time_hours\":2.5,\"device_type\":\"laptop\",\"energy_efficiency\":0.065,\"carbon_intensity\":0.5}'
```

---

## 🔧 Sin PostgreSQL (MVP Básico)

El sidecar funciona SIN database para MVP inicial:

- ✅ Curfew validation (en memoria)
- ✅ CO2 calculations (stateless)
- ✅ WebSocket server
- ❌ Persistencia (se pierde al reiniciar)

Para agregar PostgreSQL luego:

```powershell
# Opción 1: Docker
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:15

# Opción 2: Supabase (cloud)
# https://supabase.com/
```

---

## 🐛 Troubleshooting

### Error: "could not compile"

```powershell
# Actualizar Rust
rustup update

# Limpiar cache
cargo clean
cargo build --release
```

### Puerto 8080 ocupado

```powershell
# Cambiar puerto en .env
echo "PORT=8081" >> .env
```

### Performance lento en dev

```powershell
# Siempre usar --release para performance real
cargo run --release
# NO usar: cargo run (es modo debug, ~10x más lento)
```

---

## 📚 Próximos Pasos

1. Leer [RUST_WORKER.md](./RUST_WORKER.md) - Arquitectura completa
2. Conectar desde Node.js - Ver sección "Integración"
3. Habilitar PostgreSQL - Ver "Iteración 1"
4. Tests: `cargo test`
5. Benchmarks: `cargo bench`

---

**Dudas**: Ver [RUST_WORKER.md](./RUST_WORKER.md) o preguntar al Rust Team
