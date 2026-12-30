# Spec — Flujo unificado 3D Studio + Verificación L1 + Tasación

> **Fecha**: 2026-12-29 22:30 UYT (`America/Montevideo`)
> **Estado**: Fase 1 y 2 cableadas en código; `byebut-sculpt` pendiente de instalación en `PATH` local.
> **Relacionado**: `docs/research/FLIPPA_VALUATION_BENCHMARK_2026-12-29.md`, `.agents/skills/byebut-sculpt-integration/SKILL.md`

---

## 1. Objetivo

Conectar en una sola experiencia familiar (para usuarios que ya conocen Spline, Meshy, Tinkercad o Flippa) tres capacidades que ya existían aisladas en ByeBut:

1. **Generación 3D paramétrica watertight** (`byebut-sculpt` vía `server/routes/model3d-generation.ts`).
2. **Verificación criptográfica en Blockchain L1** (`server/routes/blockchain_l1.ts` + página pública `/verify/[kind]/[ref]`).
3. **Confianza y readiness comercial** (patrón de benchmark de Flippa: evidencia verificable, rango, metadata y link público para comprador/cliente).

## 2. Arquitectura del flujo

```text
landing-next (/studio/3d)
  ├── GET  /api/v1/assets/status            → estado honesto del binario byebut-sculpt
  ├── POST /api/v1/assets/generate          → genera GLB/STL/STEP/OBJ + PNG preview
  │     ├── SHA-256 del binario (assetHash)
  │     ├── SHA-256 de la spec  (specHash)
  │     └── POST /api/v1/blockchain-l1/anchor (kind: "asset_3d", no bloqueante)
  ├── GET  /api/v1/assets/models/:modelId   → descarga / preview
  └── Link público /verify/asset_3d/:id     → verificación independiente por terceros
```

## 3. Contratos implementados

### `GET /api/v1/assets/status`
Devuelve `{ available, engine, setupGuide, supportedFormats, supportedUnits }`. Nunca simula disponibilidad.

### `POST /api/v1/assets/generate`
Mantiene compatibilidad con el payload previo y agrega el bloque `verification`:
```json
{
  "verification": {
    "algorithm": "sha256",
    "assetHash": "<hex64>",
    "specHash": "<hex64>",
    "verifyUrl": "/verify/asset_3d/<hex12>",
    "l1Anchored": true,
    "l1Status": "anchored | unavailable"
  }
}
```

## 4. Próximos pasos (para el Swarm o siguientes sesiones)

1. Instalar `byebut-sculpt` en el `PATH` del host / contenedor de producción (`GET /api/v1/assets/setup`).
2. Agregar un viewer WebGL interactivo (`.glb`) dentro del panel central de `/studio/3d` cuando el binario esté activo.
3. Enlazar `SpecAgent` / `AssetGeneratorAgent` para traducir prompts en lenguaje natural a scripts `.vzs` dentro de `/studio/3d`.
4. Conectar los metadatos del activo verificado al motor de tasación (`/api/v1/tasacion/*`) siguiendo el patrón de Deal Room / Data Room del benchmark Flippa.
