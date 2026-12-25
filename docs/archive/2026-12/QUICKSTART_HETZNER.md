> **ARCHIVED 2026-12-24** — doc sin referencias en el corpus de agentes (triage .harness/docs-triage-2026-12-24.md). Contenido histórico, no verificado como vigente.

# 🚀 Quick Start: Migración a Hetzner + Coolify

**Tiempo total**: 2-3 días
**Ahorro**: ~$168/mes (89%)
**Estado**: Listo para ejecutar

---

## 📋 Resumen Ejecutivo

### ¿Por qué migrar YA?

Railway tiene **3 problemas críticos** que te frenan:

1. **Trials que vencen** - 30 días máximo
2. **Límites de crédito** - $5-20 de crédito, luego bloqueo
3. **Pricing por uso** - Escala a $500+/mes sin aviso

Hetzner + Coolify resuelve TODOS:

- Sin límites de tiempo
- Precio fijo mensual
- Sin bloqueos por crédito

### Costos Comparativos

| Servicio        | Railway       | Hetzner + Coolify |
| --------------- | ------------- | ----------------- |
| Express Backend | $30/mo        | Incluido          |
| Rust Sidecar    | $40/mo        | Incluido          |
| PostgreSQL      | $87/mo        | Incluido          |
| Redis           | $30/mo        | Incluido          |
| Bandwidth       | $2.50/mo      | Incluido (20 TB)  |
| **TOTAL**       | **~$189/mes** | **~$21/mes**      |

**Ahorro: ~$168/mes (89%)**

---

## ⚡ Inicio Inmediato (30 min)

### Paso 1: Crear cuenta Hetzner (5 min)

1. Ve a [https://console.hetzner.com](https://console.hetzner.com)
2. Sign up con email
3. Verifica identidad (KYC - 5 min)
4. Agregar PayPal o tarjeta

### Paso 2: Crear VPS (5 min)

1. Servers → Add Server
2. Location: Helsinki (fsn1)
3. Image: Ubuntu 24.04 LTS
4. Type: CPX22 (2 vCPU, 4 GB RAM, 80 GB NVMe)
5. SSH Key: Agregar tu clave pública
6. Firewall: Puertos 22, 80, 443, 8000
7. Costo: €19.49/mo (~$21)
8. **Copiar IP**: `_______________`

### Paso 3: Instalar Coolify (10 min)

````bash
# SSH al servidor

ssh root@<SERVER_IP>

# Instalar Coolify (automático)

curl -fsSL [https://cdn.coollabs.io/coolify/install.sh](https://cdn.coollabs.io/coolify/install.sh) | bash

# Acceder al dashboard
# [http://<SERVER_IP>:8000](http://<SERVER_IP>:8000)

```text
### Paso 4: Configurar DNS (10 min)

En Cloudflare:

```A records:
api.byebut.com → <SERVER_IP>
rust.byebut.com → <SERVER_IP>
www.byebut.com → <SERVER_IP>
coolify.byebut.com → <SERVER_IP>

Proxy: Enable (naranja)

```text
---

## 🎯 Próximos Pasos (Día 2-3)

### Día 2: Deploy Databases + Backend

1. **Coolify Dashboard** → Add Resource → PostgreSQL
2. **Coolify Dashboard** → Add Resource → Redis
3. **Coolify Dashboard** → Add Resource → Application (Express Backend)
   - Source: GitHub → ByeBut-Remix
   - Directory: /server
   - Port: 3002
   - Environment Variables (ver guía completa)

### Día 3: Deploy Rust + Frontend

1. **Coolify Dashboard** → Add Resource → Application (Rust Sidecar)
   - Directory: /rust-sidecar
   - Build Pack: Dockerfile (ya creado)
   - Port: 8080

1. **Coolify Dashboard** → Add Resource → Application (Next.js)
   - Directory: /landing-next
   - Port: 3000
   - Environment Variables (ver guía completa)

### Día 4: Verificación + Cutover

1. Health checks: curl cada endpoint
2. DNS cutover: cambiar Railway → Hetzner
3. Monitorear 24 horas
4. Decommission Railway (Día 7)

---

## 📚 Documentación Completa

- **Guía completa**: `docs/HETZNER_COOLIFY_MIGRATION.md`
- **Checklist**: `docs/MIGRATION_CHECKLIST.md`
- **Dockerfiles**: `rust-sidecar/Dockerfile` + `server/Dockerfile`
- **Scripts**: `scripts/setup-hetzner-coolify.sh`

---

## ✅ Lo que ya está listo

- [x] Guía de migración completa (5,847 palabras)
- [x] Comparación de costos detallada
- [x] Dockerfile para Rust Sidecar
- [x] Dockerfile para Express Backend
- [x] Scripts de setup automatizados
- [x] Checklist paso a paso
- [x] Documentación actualizada (AGENTS.md, Railway docs)

---

## 🚀 Empezar AHORA

```bash
# 1. Crear cuenta Hetzner
# [https://console.hetzner.com](https://console.hetzner.com)

# 2. Crear VPS CPX22
# Costo: €19.49/mo (~$21)

# 3. SSH e instalar Coolify

ssh root@<SERVER_IP>
curl -fsSL [https://cdn.coollabs.io/coolify/install.sh](https://cdn.coollabs.io/coolify/install.sh) | bash

# 4. Acceder a [http://<SERVER_IP>:8000](http://<SERVER_IP>:8000)
# 5. Seguir guía: docs/HETZNER_COOLIFY_MIGRATION.md

```text
---

**¿Preguntas?** Revisa `docs/HETZNER_COOLIFY_MIGRATION.md` o abre issue en GitHub.
````
