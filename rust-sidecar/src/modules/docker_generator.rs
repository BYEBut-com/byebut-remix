//! Docker Generator Module - Generate Dockerfile and docker-compose.yml
//!
//! Provides automated Docker containerization for generated apps:
//! - Multi-stage Dockerfile optimization
//! - docker-compose.yml for development and production
//! - Health check configuration
//! - Environment variable handling
//! - Volume mounting for local development

use serde::{Deserialize, Serialize};
use tracing::info;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DockerConfig {
    pub app_name: String,
    pub app_type: String, // "nodejs", "python", "go", "rust", "static"
    pub port: u16,
    pub enable_redis: bool,
    pub enable_postgres: bool,
    pub node_version: Option<String>,
    pub python_version: Option<String>,
    pub go_version: Option<String>,
    pub rust_version: Option<String>,
}

impl Default for DockerConfig {
    fn default() -> Self {
        Self {
            app_name: "generated-app".to_string(),
            app_type: "nodejs".to_string(),
            port: 3000,
            enable_redis: false,
            enable_postgres: false,
            node_version: Some("20".to_string()),
            python_version: Some("3.11".to_string()),
            go_version: Some("1.21".to_string()),
            rust_version: Some("1.75".to_string()),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DockerOutput {
    pub dockerfile: String,
    pub docker_compose: String,
    pub dockerignore: String,
    pub readme_section: String,
}

/// Generate Docker configuration for the app
pub fn generate_docker_config(config: &DockerConfig) -> DockerOutput {
    info!(
        "Generating Docker config for {} ({})",
        config.app_name, config.app_type
    );

    let dockerfile = generate_dockerfile(config);
    let docker_compose = generate_docker_compose(config);
    let dockerignore = generate_dockerignore();
    let readme_section = generate_readme_section(config);

    DockerOutput {
        dockerfile,
        docker_compose,
        dockerignore,
        readme_section,
    }
}

/// Generate multi-stage Dockerfile
fn generate_dockerfile(config: &DockerConfig) -> String {
    match config.app_type.as_str() {
        "nodejs" => generate_nodejs_dockerfile(config),
        "python" => generate_python_dockerfile(config),
        "go" => generate_go_dockerfile(config),
        "rust" => generate_rust_dockerfile(config),
        "static" => generate_static_dockerfile(config),
        _ => generate_nodejs_dockerfile(config), // Default to Node.js
    }
}

/// Generate Node.js Dockerfile with multi-stage build
fn generate_nodejs_dockerfile(config: &DockerConfig) -> String {
    let node_version = config.node_version.as_deref().unwrap_or("20");
    let port = config.port;

    format!(
        r#"# Multi-stage build for {}
# Stage 1: Build
FROM node:{}-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --only=production

# Copy source code
COPY . .

# Build if needed
RUN npm run build || true

# Stage 2: Production
FROM node:{}-alpine

WORKDIR /app

# Copy dependencies and built files from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Change ownership
RUN chown -R nodejs:nodejs /app

USER nodejs

# Expose port
EXPOSE {}

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:{}/health', (r) => {{process.exit(r.statusCode === 200 ? 0 : 1)}})"

# Start application
CMD ["npm", "start"]
"#,
        config.app_name, node_version, node_version, port, port
    )
}

/// Generate Python Dockerfile with multi-stage build
fn generate_python_dockerfile(config: &DockerConfig) -> String {
    let python_version = config.python_version.as_deref().unwrap_or("3.11");
    let port = config.port;

    format!(
        r#"# Multi-stage build for {}
# Stage 1: Build
FROM python:{}-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache gcc musl-dev

# Copy requirements
COPY requirements.txt .

# Install dependencies
RUN pip install --no-cache-dir -r requirements.txt

# Stage 2: Production
FROM python:{}-alpine

WORKDIR /app

# Copy dependencies from builder
COPY --from=builder /usr/local/lib/python*/site-packages /usr/local/lib/python*/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin
COPY . .

# Create non-root user
RUN addgroup -g 1001 -S python && \
    adduser -S python -u 1001

# Change ownership
RUN chown -R python:python /app

USER python

# Expose port
EXPOSE {}

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:{}/health')"

# Start application
CMD ["python", "main.py"]
"#,
        config.app_name, python_version, python_version, port, port
    )
}

/// Generate Go Dockerfile with multi-stage build
fn generate_go_dockerfile(config: &DockerConfig) -> String {
    let go_version = config.go_version.as_deref().unwrap_or("1.21");
    let port = config.port;

    format!(
        r#"# Multi-stage build for {}
# Stage 1: Build
FROM golang:{}-alpine AS builder

WORKDIR /app

# Copy go files
COPY go.* ./
RUN go mod download

# Copy source code
COPY . .

# Build application
RUN CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -o main .

# Stage 2: Production
FROM alpine:latest

RUN apk --no-cache add ca-certificates

WORKDIR /root/

# Copy binary from builder
COPY --from=builder /app/main .

# Create non-root user
RUN addgroup -g 1001 -S appuser && \
    adduser -S appuser -u 1001

# Change ownership
RUN chown -R appuser:appuser /root

USER appuser

# Expose port
EXPOSE {}

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:{}/health || exit 1

# Start application
CMD ["./main"]
"#,
        config.app_name, go_version, port, port
    )
}

/// Generate Rust Dockerfile with multi-stage build
fn generate_rust_dockerfile(config: &DockerConfig) -> String {
    let rust_version = config.rust_version.as_deref().unwrap_or("1.75");
    let port = config.port;

    format!(
        r#"# Multi-stage build for {}
# Stage 1: Build
FROM rust:{}-alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache musl-dev

# Copy Cargo files
COPY Cargo.toml Cargo.lock ./

# Create dummy main to cache dependencies
RUN mkdir src && \
    echo "fn main() {{}}" > src/main.rs && \
    cargo build --release && \
    rm -rf src

# Copy source code
COPY src ./src

# Build application
RUN cargo build --release

# Stage 2: Production
FROM alpine:latest

RUN apk --no-cache add ca-certificates

WORKDIR /app

# Copy binary from builder
COPY --from=builder /app/target/release/{} .

# Create non-root user
RUN addgroup -g 1001 -S appuser && \
    adduser -S appuser -u 1001

# Change ownership
RUN chown -R appuser:appuser /app

USER appuser

# Expose port
EXPOSE {}

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:{}/health || exit 1

# Start application
CMD ["./{}"]
"#,
        config.app_name,
        rust_version,
        config.app_name.replace("-", "_"),
        port,
        port,
        config.app_name.replace("-", "_")
    )
}

/// Generate static site Dockerfile (nginx)
fn generate_static_dockerfile(config: &DockerConfig) -> String {
    let port = config.port;

    format!(
        r#"# Static site Dockerfile for {}
FROM nginx:alpine

# Copy static files
COPY . /usr/share/nginx/html

# Copy custom nginx config if exists
COPY nginx.conf /etc/nginx/conf.d/default.conf 2>/dev/null || true

# Expose port
EXPOSE {}

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=40s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:{}/ || exit 1

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
"#,
        config.app_name, port, port
    )
}

/// Generate docker-compose.yml
fn generate_docker_compose(config: &DockerConfig) -> String {
    let mut compose = String::new();

    compose.push_str(&format!(
        r#"version: '3.8'

services:
  app:
    build: .
    container_name: {}
    ports:
      - "{}:{}"
    environment:
      - NODE_ENV=production
      - PORT={}
"#,
        config.app_name, config.port, config.port, config.port
    ));

    if config.enable_postgres {
        compose.push_str(&format!(
            r#"      - DATABASE_URL=postgresql://postgres:postgres@postgres:5432/{}
  postgres:
    image: postgres:15-alpine
    container_name: {}-postgres
    environment:
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=postgres
      - POSTGRES_DB={}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 10s
      timeout: 5s
      retries: 5

"#,
            config.app_name, config.app_name, config.app_name
        ));
    }

    if config.enable_redis {
        compose.push_str(&format!(
            r#"      - REDIS_URL=redis://redis:6379
  redis:
    image: redis:7-alpine
    container_name: {}-redis
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

"#,
            config.app_name
        ));
    }

    compose.push_str("    restart: unless-stopped\n");

    if config.enable_postgres {
        compose.push_str("\nvolumes:\n  postgres_data:\n");
    }

    compose
}

/// Generate .dockerignore
fn generate_dockerignore() -> String {
    r#"# Dependencies
node_modules/
__pycache__/
target/
*.pyc
*.pyo
*.pyd

# Environment
.env
.env.local
.env.*.local

# Git
.git/
.gitignore

# IDE
.vscode/
.idea/
*.swp
*.swo
*~

# OS
.DS_Store
Thumbs.db

# Logs
logs/
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Testing
coverage/
.nyc_output/
.pytest_cache/

# Build artifacts
dist/
build/
*.tsbuildinfo

# Documentation
docs/
*.md
!README.md
"#
    .to_string()
}

/// Generate README section for Docker
fn generate_readme_section(config: &DockerConfig) -> String {
    format!(
        r#"
## Docker Deployment

### Prerequisites
- Docker installed on your system
- Docker Compose (for multi-container setups)

### Build the image
```bash
docker build -t {} .
```

### Run with Docker
```bash
docker run -p {}:{} {}
```

### Run with Docker Compose
```bash
docker-compose up -d
```

### Health Check
The container includes a health check on http://localhost:{}/health

### Environment Variables
Configure the following environment variables:
- `PORT`: Application port (default: {})
- `NODE_ENV`: Environment (development/production)
{}

### Volumes
For development, mount your source code:
```bash
docker run -v $(pwd):/app -p {}:{} {}
```
"#,
        config.app_name,
        config.port,
        config.port,
        config.app_name,
        config.port,
        config.port,
        if config.enable_postgres {
            "- `DATABASE_URL`: PostgreSQL connection string\n"
        } else {
            ""
        },
        config.port,
        config.port,
        config.app_name
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_nodejs_dockerfile() {
        let config = DockerConfig {
            app_name: "test-app".to_string(),
            app_type: "nodejs".to_string(),
            port: 3000,
            ..Default::default()
        };

        let dockerfile = generate_nodejs_dockerfile(&config);
        assert!(dockerfile.contains("FROM node:"));
        assert!(dockerfile.contains("EXPOSE 3000"));
        assert!(dockerfile.contains("HEALTHCHECK"));
    }

    #[test]
    fn test_generate_docker_compose() {
        let config = DockerConfig {
            app_name: "test-app".to_string(),
            app_type: "nodejs".to_string(),
            port: 3000,
            enable_postgres: true,
            enable_redis: true,
            ..Default::default()
        };

        let compose = generate_docker_compose(&config);
        assert!(compose.contains("test-app"));
        assert!(compose.contains("postgres"));
        assert!(compose.contains("redis"));
    }
}
