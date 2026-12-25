> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# ✅ Checklist de Migración: Railway → Hetzner + Coolify

**Fecha**: 2026-10-03
**Tiempo estimado**: 2-3 días
**Ahorro**: ~$168/mes (89%)

---

## 📋 Pre-migración (Antes de empezar)

### Cuenta Hetzner

- [ ] Crear cuenta en <[https://console.hetzner.com>](https://console.hetzner.com>)
- [ ] Verificar identidad (KYC)
- [ ] Agregar método de pago (PayPal/tarjeta)
- [ ] Generar API Token (opcional, para CLI)

### VPS Hetzner

- [ ] Crear VPS CPX22 (2 vCPU, 4 GB RAM, 80 GB NVMe)
- [ ] Location: Helsinki (fsn1) o Falkenstein (nbg1)
- [ ] Image: Ubuntu 24.04 LTS
- [ ] Agregar SSH key pública
- [ ] Crear firewall (puertos 22, 80, 443, 8000)
- [ ] Anotar IP address: `_______________`

### DNS Preparation

- [ ] Agregar registros A en Cloudflare:
  - [ ] api.byebut.com → <HETZNER_IP>
  - [ ] rust.byebut.com → <HETZNER_IP>
  - [ ] www.byebut.com → <HETZNER_IP>
  - [ ] coolify.byebut.com → <HETZNER_IP>
- [ ] Habilitar proxy (naranja) en Cloudflare
- [ ] Esperar propagación DNS (5-10 min)

---

## 🚀 Día 1: Setup Servidor + Coolify

### SSH al servidor

````bash
ssh root@<SERVER_IP>

```text
- [ ] Conexión SSH exitosa
- [ ] Correr script de setup:

  ```bash
  curl -fsSL [https://cdn.coollabs.io/coolify/install.sh](https://cdn.coollabs.io/coolify/install.sh) | bash
````

- [ ] Docker instalado y corriendo
- [ ] Firewall configurado (ufw)
- [ ] Coolify instalado en /data/coolify

### Acceso Coolify

- [ ] Acceder a [http://<SERVER_IP>:8000](http://<SERVER_IP>:8000)
- [ ] Crear cuenta admin
- [ ] Configurar GitHub App:
  - [ ] Settings → Sources → Add → GitHub
  - [ ] Crear app: coolify-byebut-prod
  - [ ] Autorizar repo ByeBut-Remix

### Conectar servidor

- [ ] Servers → Add Server
- [ ] Agregar SSH private key
- [ ] IP: <SERVER_IP>
- [ ] Port: 22
- [ ] User: root
- [ ] Validar conexión (debe estar verde)

---

## 🏗️ Día 2: Deploy Databases + Backend

### PostgreSQL

- [ ] Project: ByeBut-Remix → Add Resource → Database → PostgreSQL
- [ ] Server: byebut-prod-1
- [ ] Network: default
- [ ] Image: PostgreSQL 18
- [ ] Start
- [ ] Esperar health check (debe estar verde)
- [ ] Copiar Internal URL: `_____________________`

### Redis

- [ ] Add Resource → Database → Redis
- [ ] Server: byebut-prod-1
- [ ] Network: default
- [ ] Start
- [ ] Esperar health check
- [ ] Copiar Internal URL: `_____________________`

### Express Backend

- [ ] Add Resource → Application
- [ ] Source: GitHub → ByeBut-Remix
- [ ] Branch: main
- [ ] Base Directory: /server
- [ ] Build Pack: Nixpacks
- [ ] Port: 3002
- [ ] Environment Variables:
  - [ ] NODE_ENV=production
  - [ ] PORT=3002
  - [ ] DATABASE_URL=<PostgreSQL URL>
  - [ ] REDIS_URL=<Redis URL>
  - [ ] SUPABASE_URL=<[https://bcnlkieshcjseyyqnrwx.supabase.co>](https://bcnlkieshcjseyyqnrwx.supabase.co>)
  - [ ] SUPABASE_SERVICE_ROLE_KEY=<from .env>
  - [ ] DEVICE_JWT_SECRET=<32+ chars>

- [ ] Domain: api.byebut.com
- [ ] Deploy
- [ ] Esperar build + deploy (5-10 min)
- [ ] Verificar: curl [https://api.byebut.com/health](https://api.byebut.com/health)

---

## 🦀 Día 3: Deploy Rust + Frontend

### Rust Sidecar

- [ ] Add Resource → Application
- [ ] Source: GitHub → ByeBut-Remix
- [ ] Branch: main
- [ ] Base Directory: /rust-sidecar
- [ ] Build Pack: Dockerfile
- [ ] Port: 8080
- [ ] Environment Variables:
  - [ ] RUST_SIDECAR_PORT=8080
  - [ ] DATABASE_URL=<PostgreSQL URL>

- [ ] Domain: rust.byebut.com
- [ ] Deploy
- [ ] Esperar build (cargo build toma tiempo)
- [ ] Verificar: curl [https://rust.byebut.com/api/health](https://rust.byebut.com/api/health)

### Next.js Frontend

- [ ] Add Resource → Application
- [ ] Source: GitHub → ByeBut-Remix
- [ ] Branch: main
- [ ] Base Directory: /landing-next
- [ ] Build Pack: Nixpacks
- [ ] Port: 3000
- [ ] Environment Variables:
  - [ ] NODE_ENV=production
  - [ ] NEXT_PUBLIC_API_URL=<[https://api.byebut.com>](https://api.byebut.com>)
  - [ ] NEXT_PUBLIC_SUPABASE_URL=<[https://bcnlkieshcjseyyqnrwx.supabase.co>](https://bcnlkieshcjseyyqnrwx.supabase.co>)
  - [ ] NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<from .env>
  - [ ] NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=4a5a54881d3c5d7a5b6f54ae4a1c834c

- [ ] Domain: www.byebut.com
- [ ] Deploy
- [ ] Esperar build
- [ ] Verificar: curl [https://www.byebut.com](https://www.byebut.com)

---

## ✅ Día 4: Verificación + Cutover

### Health Checks

- [ ] curl [https://api.byebut.com/health](https://api.byebut.com/health) → 200 OK
- [ ] curl [https://rust.byebut.com/api/health](https://rust.byebut.com/api/health) → 200 OK
- [ ] curl [https://www.byebut.com](https://www.byebut.com) → 200 OK
- [ ] Coolify dashboard: todos los servicios verdes

### Migration de Datos (opcional)

- [ ] Export desde Railway PostgreSQL:

  ```bash
  pg_dump $RAILWAY_DATABASE_URL > backup.sql
  ```

- [ ] Import a Coolify PostgreSQL:

  ```bash
  psql $COOLIFY_POSTGRES_URL < backup.sql
  ```

- [ ] Verificar datos migrados

### DNS Cutover

- [ ] Verificar DNS apunta a Hetzner IP:

  ```bash
  dig api.byebut.com
  dig www.byebut.com
  ```

- [ ] Confirmar TTL expiró (esperar si necesario)
- [ ] Railway services: Set to Sleep o Delete
- [ ] Monitorear logs por 24 horas

---

## 🧹 Cleanup (Día 7)

### Railway Decommission

- [ ] Verificar que todo funciona en Hetzner por 7 días
- [ ] Railway UI → Project → Delete
- [ ] Eliminar Railway API Token de GitHub Secrets
- [ ] Actualizar documentación si cambió algo

### Actualizar Documentación

- [ ] AGENTS.md: actualizar sección de deployment
- [ ] README.md: agregar sección de infraestructura
- [ ] docs/HETZNER_COOLIFY_MIGRATION.md: marcar como completado
- [ ] docs/DEPLOYMENT.md: crear guía de deployment rápido

---

## 📊 Métricas de Éxito

### Antes de Migración

- [ ] Costo mensual Railway: ~$189
- [ ] Uptime: _____%
- [ ] Tiempo de deploy: _____ min

### Después de Migración

- [ ] Costo mensual Hetzner: ~$21
- [ ] Uptime: _____%
- [ ] Tiempo de deploy: _____ min
- [ ] Ahorro mensual: ~$168 (89%)

---

## 🆘 Troubleshooting Rápido

### Coolify no conecta al servidor

````bash
ssh root@<SERVER_IP>
docker ps  # Verificar Docker corriendo
ufw status  # Verificar firewall

```text
### Build falla

- [ ] Verificar logs en Coolify Dashboard
- [ ] Aumentar límite de memoria en build settings
- [ ] Verificar que Dockerfile existe

### SSL no se genera

- [ ] Verificar DNS apunta al IP correcto
- [ ] Esperar 5-10 min para propagación
- [ ] Coolify generará cert automáticamente

### Database connection refused

- [ ] Verificar que apps están en misma red Docker
- [ ] Revisar INTERNAL_URL vs EXTERNAL_URL

---

## 📞 Soporte

- [Coolify Docs]([https://coolify.io/docs](https://coolify.io/docs))
- [Coolify Discord]([https://discord.gg/coollabsio](https://discord.gg/coollabsio))
- [Hetzner Docs]([https://docs.hetzner.com](https://docs.hetzner.com))
- [Issue Tracker]([https://github.com/coollabsio/coolify/issues](https://github.com/coollabsio/coolify/issues))

---

**Estado**: _____ (En progreso / Completado)
**Fecha inicio**: _____
**Fecha fin**: _____
**Notas**: _____________________________
````
