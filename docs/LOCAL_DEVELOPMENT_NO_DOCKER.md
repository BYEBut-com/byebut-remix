# Desarrollo Local Sin Docker

Este documento explica cómo ejecutar el proyecto ByeBut localmente sin usar Docker.

## Requisitos Previos

### Node.js

- Node.js 20+ instalado
- npm o bun

### Rust (para el sidecar)

- Rust toolchain instalado: [https://rustup.rs/](https://rustup.rs/)
- Cargo (viene con Rust)

### PostgreSQL

- PostgreSQL 15+ instalado y ejecutándose
- **macOS**: `brew install postgresql@15` y `brew services start postgresql@15`
- **Linux**: `sudo apt install postgresql-15` y `sudo systemctl start postgresql`
- **Windows**: Instalar desde [https://www.postgresql.org/download/windows/](https://www.postgresql.org/download/windows/)

### Variables de Entorno

Copia el archivo `.env.example` a `.env` y configura las variables necesarias:

````bash
cp .env.example .env

```text
Variables mínimas requeridas:

- `DATABASE_URL=postgresql://usuario:password@localhost:5432/nombre_db`
- `JWT_SECRET=tu_secreto_jwt`
- `RUST_SIDECAR_URL=[http://localhost:8080`](http://localhost:8080`)
- `PORT=3002`

## Ejecución Local

### Opción 1: Script Automatizado (Recomendado)

####

```bash
npm run local:start

```text
####

```cmd
npm run local:start:win

```text
Este script:

1. Verifica que PostgreSQL esté ejecutándose
2. Ejecuta las migraciones de base de datos
3. Inicia el Rust sidecar en el puerto 8080
4. Inicia el servidor Node.js en el puerto 3002
5. Inicia el frontend Next.js en el puerto 3000

### Opción 2: Manual (Paso a Paso)

#### 1. Base de Datos

Asegúrate de que PostgreSQL esté ejecutándose y crea la base de datos si es necesario:

```bash
# Conéctate a PostgreSQL

psql -U postgres

# Crea la base de datos

CREATE DATABASE byebut;
\q

```text
#### 2. Ejecuta Migraciones

```bash
npm run migrate:db

```text
#### 3. Inicia Rust Sidecar

En una terminal:

```bash
cd rust-sidecar
cargo run

```text
El sidecar se ejecutará en `[http://localhost:8080`](http://localhost:8080`)

#### 4. Inicia Servidor Node.js

En otra terminal:

```bash
npm run local:server

```text
El servidor se ejecutará en `[http://localhost:3102`](http://localhost:3102`)

#### 5. Inicia Frontend Next.js

En otra terminal:

```bash
cd landing-next
npm run dev

```text
El frontend se ejecutará en `[http://localhost:3100`](http://localhost:3100`)

### Opción 3: Comandos Individuales npm

```bash
# Solo Rust sidecar

npm run local:rust

# Solo servidor Node.js

npm run local:server

# Frontend Next.js + Servidor Node.js (sin Rust)

cd landing-next && npm run dev

```text
## Verificación

Una vez que todos los servicios estén ejecutándose, verifica:

1. **Frontend**: [http://localhost:3100](http://localhost:3100)
2. **Backend API**: [http://localhost:3102/api/health](http://localhost:3102/api/health)
3. **Rust Sidecar**: [http://localhost:8080/health](http://localhost:8080/health)
4. **API Docs**: [http://localhost:3102/api/docs](http://localhost:3102/api/docs)

## Troubleshooting

### PostgreSQL no está ejecutándose

```⚠️  PostgreSQL is not running. Please start PostgreSQL first.

```text
**Solución**: Inicia PostgreSQL según tu sistema operativo.

### Puerto ya en uso

Si obtienes un error de puerto en uso:

```bash
# Linux/macOS

lsof -i :3000
lsof -i :3001
lsof -i :8080

# Windows

netstat -ano | findstr :3000
netstat -ano | findstr :3001
netstat -ano | findstr :8080

```text
### Migraciones fallan

Asegúrate de que `DATABASE_URL` en `.env` sea correcta y que la base de datos exista.

### Rust sidecar no compila

Asegúrate de tener Rust instalado:

```bash
rustc --version
cargo --version

```text
## Diferencias con Docker

###
- Servicios ejecutan directamente en tu máquina
- Más rápido para desarrollo (sin overhead de contenedores)
- Depuración más sencilla
- Requiere instalación manual de dependencias (PostgreSQL, Rust)

###
- Todo en contenedores aislados
- Entorno consistente entre máquinas
- Requiere Docker instalado
- Más lento para desarrollo
- Mejor para staging/producción

## Scripts Docker (Mantenidos para Uso Futuro)

Los scripts Docker originales se mantienen en el proyecto para deployment en staging/producción:

- `docker-compose.yml` - Configuración producción
- `docker-compose.staging.yml` - Configuración staging
- `Dockerfile` - Build de la aplicación
- `scripts/deploy-staging.sh` - Deployment a staging

Para usar Docker:

```bash
npm run staging:deploy

```text
## Desarrollo vs Producción

### Desarrollo (Sin Docker)

- Usa `npm run local:start` o comandos individuales
- Variables de entorno en `.env`
- Logs en terminal
- Hot reload activo

### Producción (Con Docker)

- Usa `npm run staging:deploy`
- Variables de entorno en `.env.staging`
- Logs via `docker-compose logs`
- Build optimizado
````
