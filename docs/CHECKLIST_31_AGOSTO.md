# ✅ Checklist del 31 de Agosto 2026

**Objetivo**: Entregar un flujo funcional de punta a punta, no un sistema perfecto.

---

## 🎯 Criterios de Éxito (Non-Negotiable)

Un padre debe poder:

1. ✅ Registrar un dispositivo (laptop del hijo)
2. ✅ Ver el dispositivo online en el dashboard
3. ✅ Ver que RLS funciona (no ve dispositivos de otros usuarios)
4. ✅ Cambiar el storage mode (local → cloud → hybrid)
5. ✅ Recibir heartbeat del agente Python en tiempo real

**Si estos 5 puntos no funcionan, no hay entrega.**

---

## 📋 Checklist Técnica

### Día 1 (27 de agosto) — Base cero ✅

- [x] Backup de `.env` ejecutado
- [x] Documentación movida a `docs/_archive/2026-08/`
- [x] `.gitignore` reforzado
- [x] `AGENTS.md` creado (reglas para agentes AI)
- [x] `docs/SOURCE_OF_TRUTH.md` creado (stack real)
- [x] `.kiro/steering/byebut-rules.md` creado (auto-loaded)
- [x] `scripts/hygiene.ps1` creado y ejecutado
- [x] Migración `devices_unified` creada
- [x] `README.md` limpio en la raíz
- [ ] **Ejecutar migración en Supabase ByeBut-v2**
- [ ] Actualizar `.env` para apuntar a ByeBut-v2

### Día 2 (28 de agosto) — Camino dispositivo

- [ ] Express: `/api/v1/child-devices/register` → escribe en `devices_unified`
- [ ] Express: `/api/v1/child-devices/heartbeat` → llama `update_device_heartbeat()`
- [ ] Rust WS: validar JWT con `DEVICE_JWT_SECRET` (sacar bypass `user-123`)
- [ ] Python agent: actualizar endpoint de heartbeat
- [ ] **Test manual**: registrar 1 laptop → heartbeat → ver online en dashboard

### Día 3 (29 de agosto) — Híbrido + no mentir

- [ ] Flag `storage_mode` en el dashboard (dropdown: local | cloud | hybrid)
- [ ] Apagar mocks visibles:
  - [ ] ESG estático (78.5)
  - [ ] CO2 hardcodeado (500 kg)
  - [ ] `Math.random()` en metaverso/NFT
- [ ] PostHog: unificar a un solo host (EU) o desactivar
- [ ] Go backend: fail-fast si no hay Postgres (sacar modo simulación)
- [ ] CI mínimo en GitHub Actions: checkout + npm ci + lint (sin Playwright)

### Día 4 (30 de agosto) — Demo + freeze

- [ ] Flujo completo manual:
  1. Padre crea cuenta → login
  2. Crea perfil de hijo
  3. Instala agente Python en laptop (o simula con curl)
  4. Ve dispositivo online en dashboard
  5. Cambia storage mode a "cloud"
  6. Verifica RLS: crear segundo usuario, no debe ver el device del primero
- [ ] README actualizado con instrucciones de demo
- [ ] `docs/DEMO_SCRIPT.md` con comandos exactos para reproducir
- [ ] Video/screenshots del flujo (opcional pero recomendado)
- [ ] **Freeze de código**: solo hotfixes críticos después de esto

### Día 5 (31 de agosto) — Entrega

- [ ] Commit final con mensaje: `chore: freeze for 31-ago delivery`
- [ ] Push a `main`
- [ ] Deploy a Vercel (frontend) y Railway (backend) **solo si el flujo anda**
- [ ] Documento de entrega (1 página):
  - Qué funciona
  - Qué es stub/mock (CO2, ESG, NFT)
  - Cómo levantar en local
  - Próximos pasos post-entrega

---

## 🚫 Out of Scope (Marcar "No Ship")

Estos features NO entran al 31. Post-entrega:

- [ ] CarbonNFT + yield farming
- [ ] Verra API real
- [ ] Quantum architecture (`quantum_architecture.rs`)
- [ ] BERT AI para hábitos
- [ ] 100% de 350 endpoints con tests
- [ ] Playwright E2E completo
- [ ] Docker unificado (4 Dockerfiles → 1)
- [ ] Mercado Pago full integration (solo estructura)

---

## 🔥 Hotfixes Permitidos Post-Freeze

Solo si rompe la demo:

- Auth no funciona (login/signup)
- Dispositivo no registra (500 error)
- RLS permite ver datos de otros usuarios (crítico de seguridad)
- Dashboard no carga (crash del frontend)

Cualquier otra cosa espera a post-entrega.

---

## 📊 Métricas de Éxito

Al 31 de agosto:

- **1 flujo funcional** (padre → hijo → dispositivo → dashboard)
- **RLS funcionando** (aislamiento de datos por usuario)
- **0 mocks en caminos críticos** (auth, device registration, heartbeat)
- **README claro** (otro dev puede levantar el proyecto en < 10 min)

**No importa**:
- Cantidad de features implementadas
- Cobertura de tests (nice to have, no bloqueante)
- Perfección del código (refactor post-entrega)
- Deploy a producción (si anda en local, deploy es 1 hora más)

---

## 🎯 Entregable Final

**Documento de entrega** (1-2 páginas):

### Qué funciona
- Registro de dispositivos (laptop, TV, tablet, phone)
- Heartbeat en tiempo real
- RLS (row-level security)
- Storage mode configurable (local/cloud/hybrid)
- Dashboard de padres (ver dispositivos online)

### Qué es stub/mock (no producción)
- CO2 calculation (números placeholder)
- ESG score (formula básica, no IA)
- CarbonNFT (UI mockup, no blockchain)
- Verra API (no integrado)

### Cómo levantar
- Paso 1: Clonar repo
- Paso 2: `npm install` en raíz, landing-next, server
- Paso 3: Configurar `.env` con Supabase
- Paso 4: Ejecutar migración SQL
- Paso 5: `docker-compose up` o correr servicios manualmente
- Paso 6: Ir a `http://localhost:3000`

### Próximos pasos (post-31)
1. Integrar cálculo real de CO2 (Rust sidecar)
2. Implementar CarbonNFT (blockchain)
3. Verra API (verificación de offsets)
4. BERT AI (análisis de hábitos)
5. Testing completo (Playwright E2E)
6. CI/CD automatizado
7. Deploy a producción (Vercel + Railway)

---

## 📝 Notas

- **Prioridad absoluta**: que el flujo dispositivo funcione. Todo lo demás es secundario.
- **No perfectionism**: código limpio > código perfecto.
- **Ask before refactor**: no tocar más de 3 archivos sin confirmar.
- **Fail-fast**: si algo no tiene DB/Redis, que muera (no modo simulación).

---

_Última actualización: 2026-08-27_
_Días restantes: 4_
