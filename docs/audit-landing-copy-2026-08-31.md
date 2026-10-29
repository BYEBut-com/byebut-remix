# Auditoría Landing Copy vs Implementación Real

**Fecha**: 2026-08-31
**Alcance**: Claims de producto en `landing-next/src/app/`
**Línea de honestidad**: 6 Ago — No vender E2E completo, Ceibal, LocalFirst 100%, o agent-prod sin contrato

---

## RESUMEN EJECUTIVO

**Claims problemáticos encontrados**: 5
**Nivel de riesgo**: ⚠️ MEDIO (marketing ahead of product)

---

## CLAIMS AUDITADOS

### 1. **Encriptación E2E "completa"** ⚠️ PROBLEMA

**Ubicaciones**:

- `landing-next/src/app/security/page.tsx:12` — "Seguridad E2E"
- `landing-next/src/app/security/page.tsx:14` — "encriptación de extremo a extremo (E2E) para proteger toda la información"
- `landing-next/src/app/privacy-updated/page.tsx:64` — "End-to-end encryption for all data in transit"
- `landing-next/src/app/privacy/page.tsx:51` — "Implementamos encriptación de extremo a extremo (E2E)"
- `landing-next/src/app/press/page.tsx:47` — "Encriptación de extremo a extremo (E2E)"
- `landing-next/src/app/coppa/page.tsx:95` — "encriptación de extremo a extremo (E2E)"

**Estado real**:

- ❌ **NO hay evidencia** de E2E implementado en:
  - `server/` (backend Express) — usa Supabase Postgres sin capa E2E
  - `device-agent/main.py` — no hay módulo de cifrado
  - `landing-next/` — auth con Supabase estándar (no E2E)

**Contexto**:

- Supabase tiene cifrado en tránsito (TLS) y en reposo (AES-256) → ✅ SÍ
- E2E significa que ni Supabase ni ByeBut pueden leer los datos → ❌ NO

**Recomendación**:

````diff

- "Encriptación de extremo a extremo (E2E)"
+ "Cifrado en tránsito (TLS) y en reposo (AES-256)"

```text
O agregar flag explícito:

```tsx
{
  process.env.NEXT_PUBLIC_E2E_ENABLED === 'true' && <p>Encriptación E2E disponible</p>;
}

```text
---

### 2. **LocalFirst / On-Prem "shipped"** ⚠️ PROBLEMA

**Ubicaciones**:

- `landing-next/src/app/terms/page.tsx:25` — "on-prem/local-first para instituciones"
- `landing-next/src/app/tech-startups/page.tsx:230` — "On-Prem/Local-First"
- `landing-next/src/app/privacy-updated/page.tsx:61` — "on-prem/local-first mode for institutions"
- `landing-next/src/app/privacy/page.tsx:14` — "modo on-prem/local-first para instituciones"
- `landing-next/src/app/gdpr/page.tsx:20` — "on-prem/local-first para instituciones"
- `landing-next/src/app/enterprise/page.tsx:227` — "On-Prem/Local-First"
- `landing-next/src/app/coppa/page.tsx:20` — "on-prem/local-first para instituciones"
- `landing-next/src/app/about/page.tsx:57` — "Modo on-prem/local-first"

**Estado real**:

- ✅ Enum `storage_mode` existe en DB (`local | cloud | hybrid`)
- ✅ Se valida en `server/routes/devices-unified.ts:351`
- ❌ **Lógica diferencial NO implementada** (confirmado en análisis anterior)
- ❌ No hay deployment on-prem documentado ni script de instalación
- ❌ Device agent Python NO tiene modo SQLite local (solo Supabase)

**Contexto del producto**:

> Default: `cloud` (hasta que el modo local esté probado).
> — `.kiro/steering/product-truth.md`

**Recomendación**:

```diff

- "Modo on-prem/local-first para instituciones con restricciones de soberanía"
+ "Próximamente: Modo on-prem para instituciones con restricciones de soberanía (contactar ventas)"

```text
O agregar flag:

```tsx
{
  process.env.NEXT_PUBLIC_ONPREM_AVAILABLE === 'true' ? (
    <p>Modo on-prem disponible</p>
  ) : (
    <p>Modo on-prem próximamente (contactar ventas)</p>
  );
}

```text
---

### 3. **"Sin datos en la nube - 100% privacidad garantizada"** ❌ FALSO

**Ubicación**:

- `landing-next/src/app/press/page.tsx:47` — "Sin datos en la nube - 100% privacidad garantizada"

**Estado real**:

- ❌ **El sistema USA Supabase** (cloud) como DB principal
- ❌ Redis en Railway (cloud)
- ❌ Device agent envía heartbeats a `server/` (cloud)

**Recomendación**: **ELIMINAR este claim o clarificar**:

```diff

- "Sin datos en la nube - 100% privacidad garantizada"
+ "Opción de deployment on-prem disponible para instituciones (contactar ventas)"

```text
---

### 4. **Blockchain / On-Chain** ⚠️ PARCIAL

**Ubicaciones**:

- `landing-next/src/app/dashboard/nft/page.tsx:291` — "Minería de CO₂ verificada on-chain"
- `landing-next/src/app/dashboard/nft/page.tsx:683` — "yield diario on-chain"
- `landing-next/src/app/dashboard/nft/page.tsx:810` — "Red Blockchain: Polygon Amoy (80002)"
- `landing-next/src/app/dashboard/enterprise/page.tsx:189` — "Auditado On-Chain"

**Estado real**:

- ✅ `server/routes/nftMarketplace.ts` existe y está montado
- ✅ `server/services/nftMarketplaceService.ts` (Supabase como fuente de verdad)
- ⚠️ **No confirmamos** si hay minting on-chain real o es off-chain puro
- ⚠️ No hay integración visible con wagmi/viem en `nftMarketplace.ts` (solo Supabase)

**Evidencia de integración web3**:

- ✅ `landing-next/package.json` tiene `wagmi`, `viem`, `@rainbow-me/rainbowkit`
- ✅ `landing-next/src/app/web3-providers.tsx` configura providers
- ⚠️ Pero `server/routes/nftMarketplace.ts` NO llama contratos (solo DB)

**Hipótesis**:

- Frontend puede tener hooks de blockchain (`useMarketplace.ts`)
- Backend es off-chain (Supabase) con **intención** de integrar blockchain

**Recomendación**:

- Si on-chain NO está live → flag como "Beta" o "Preview"
- Si on-chain SÍ está live → agregar tests que verifiquen minting

```tsx
{
  process.env.NEXT_PUBLIC_BLOCKCHAIN_ENABLED === 'true' ? (
    <span>Verificado On-Chain</span>
  ) : (
    <span>Verificación blockchain (próximamente)</span>
  );
}

```text
---

### 5. **Ceibal** ✅ OK (no mencionado)

**Búsqueda**: No encontrado en landing.
**Status**: ✅ Cumple con directiva de honestidad (no vender Ceibal sin contrato).

---

## CLAIMS CORRECTOS (no acción necesaria)

### ✅ **Storage modes como concepto**

Varias páginas dicen:

> "cloud-first para familias, on-prem para instituciones"

Esto es correcto **como roadmap** si se presenta como opción futura, no como feature live.

### ✅ **Control en dispositivo**

- `landing-next/src/app/about/page.tsx:59` — "Control en el dispositivo"
- ✅ Device agent Python existe (`device-agent/main.py`)
- ✅ Heartbeat funcional (`/devices/heartbeat`)

### ✅ **Gamificación, CO₂, Swarm**

- ✅ `server/routes/carbon.ts`, `co2.ts`, `carbonCredits.ts` existen
- ✅ Montados en `/api/v1/`
- ⚠️ No verificamos con tests, pero arquitectura existe

---

## ACCIÓN RECOMENDADA POR PRIORIDAD

### 🚨 URGENTE (antes demo 31/08)

1. **Corregir claim "Sin datos en la nube"** en `press/page.tsx:47`
   - Es factualmente falso
   - Puede generar reclamos legales

1. **Flaggear E2E** como "próximamente" o cambiar a "cifrado en tránsito/reposo"
   - 6 archivos afectados
   - Usar feature flag si es posible

### ⚠️ MEDIO (post-demo)

1. **Clarificar on-prem/local-first** como "disponible bajo contrato" o "próximamente"
   - 8 archivos afectados
   - Agregar CTA: "Contactar ventas para deployment on-prem"

1. **Verificar blockchain** está live o agregar badge "Beta"
   - 4 archivos en dashboard NFT

### ✅ BAJO (opcional)

1. Agregar tests E2E de claims críticos:
   - `npm run test:claims` que verifique feature flags vs copy
   - Hook de pre-commit que bloquee deploy si claim no tiene flag

---

## SCRIPT DE VERIFICACIÓN (futuro)

```bash
#!/bin/bash
# Verifica que claims de landing tengan feature flags

grep -r "E2E" landing-next/src/app/ && echo "⚠️ E2E claim sin flag"
grep -r "on-prem" landing-next/src/app/ && echo "⚠️ on-prem claim sin flag"
grep -r "Sin datos en la nube" landing-next/src/app/ && echo "❌ FALSO"

```text
---

## CONCLUSIÓN

El landing está **marketing-forward**: presenta features como shipped cuando están en estado:

- **E2E**: No implementado (solo TLS + AES-256 estándar)
- **LocalFirst**: Enum exists, lógica NO
- **Blockchain**: Arquitectura existe, no confirmamos on-chain live
- **"Sin nube"**: Factualmente falso

**Riesgo legal**: MEDIO (COPPA, GDPR, privacy claims pueden ser auditados).

**Recomendación final**:

1. Corregir "Sin datos en la nube" HOY
2. Feature-flag el resto antes de demo
3. Post-demo: implementar o remover

---

_Auditoría ejecutada según §8.4 AGENTS.md (Claims de producto)._
````
