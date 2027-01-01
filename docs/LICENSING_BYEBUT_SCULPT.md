# Estrategia de Licencias e IP — ByeBut 3D (`byebut-kernel3d` vs. `byebut-sculpt`)

**Creado:** 2026-12-30 23:46 UYT (`America/Montevideo`)
**Estado:** Vigente (requiere revisión de abogado antes de registro formal de patente o contratos OEM)

---

## 1. Frontera legal estricta (sin contaminación de licencias)

Para proteger la propiedad intelectual de ByeBut y habilitar venta comercial cerrada, SaaS, OEM y eventual patente, el stack 3D se separa en **dos capas independientes**:

| Capa | Ubicación en el repo | Licencia | Uso comercial permitido |
|---|---|---|---|
| **Núcleo propietario clean-room** | `byebut-kernel3d/` | `LicenseRef-ByeBut-Commercial` (Todos los derechos reservados) | **100% propietario.** SaaS, API paga, configuradores web WASM cerrados, licencias OEM/Enterprise, patentable. Cero dependencias GPL. |
| **Orquestación, cotización y módulos de producto** | `rust-media-sidecar/src/modules/byebut_kernel_bridge.rs`, `byebut_cad.rs`, `byebut_templates.rs`, `byebut_textures.rs`, `byebut_scene.rs`, `byebut_sculpt.rs` | `LicenseRef-ByeBut-Commercial` | **100% propietario.** Motor de cotización/BOM, catálogo de materiales UY/LatAm, estimación CO2, provenance SHA-256, integración con Predictor/Oráculo y Swarm. |
| **Workspace externo opt-in (fork)** | `byebut-sculpt/` (excluido del workspace raíz en `Cargo.toml`) | `GPL-3.0-or-later` | Solo como adaptador/backend opcional para funciones avanzadas no cubiertas por `byebut-kernel3d` (booleans complejos, STEP, FEM, sheet metal, USD, UE). **No redistribuir código cerrado enlazado estáticamente con crates GPL sin cumplir GPL-3.0.** |

> [!IMPORTANT]
> Para **configuradores web cerrados, SDKs OEM embebidos y clientes Enterprise** que no quieren obligaciones copyleft (GPL-3.0), usar **exclusivamente `byebut-kernel3d`** (`/api/v1/media/kernel3d/*`).

---

## 2. Qué es Patentable vs. Qué va como Trade Secret

- **Candidatos a Patente Provisional (USPTO / PCT cuando haya tracción comercial)**:
  1. Pipeline determinista de generación 3D con verificación *watertight* + huella criptográfica canónica (`geometry_sha256`) + cálculo de masa/costo/CO2 en el mismo paso de evaluación sin GPU.
  2. Ciclo de verificación cerrada (Predictor / RLVR): parámetros → geometría *manifold* → métricas físicas exactas (volumen, centro de masa) → recompensa verificable y *rollback* automático.
- **Trade Secret (NO publicar)**:
  - Librería curada de templates paramétricos por vertical (carpintería, packaging, repuestos industriales).
  - Tablas calibradas de tiempos de máquina, mermas, márgenes y costos reales por región/proveedor.
  - Heurísticas de pricing dinámico y calibración del Predictor/Oráculo.

---

## 3. Prueba de anterioridad (sello SHA-256 + timestamp externo)

El manifiesto exacto de hashes SHA-256 de los archivos propios de ByeBut vive en:
- `docs/IP_MANIFEST_BYEBUT_3D_2026-12-30.sha256`

Pasos recomendados para fecha cierta externa (costo USD 0–150):
1. Subir `docs/IP_MANIFEST_BYEBUT_3D_2026-12-30.sha256` a **OpenTimestamps** (`ots stamp`) para anclar el hash en Bitcoin de forma gratuita e inmutable.
2. Alternativa/complemento local en Uruguay: **depósito de software en Dirección Nacional de la Propiedad Industrial (DNPI) / Biblioteca Nacional (Derechos de Autor)**.
3. *(Aclaración)*: un hash/timestamp demuestra existencia en una fecha dada; **no equivale a una patente concedida**.

---

## 4. Tiers de licenciamiento comercial (`byebut-kernel3d`)

| Tier | Precio sugerido (ilustrativo) | Qué incluye |
|---|---|---|
| **Starter / API** | Free (100 evals/mes) / Pro USD 29/mes (5k evals) | `GLB`/`STL`/`OBJ`/`DXF`/`SVG` + `geometry_sha256` + métricas |
| **Team / Manufacturing** | USD 99/mes (25k evals) | Motor BOM/cotización multi-moneda (USD/UYU) + CO2 + templates privados |
| **Vertical SaaS (Carpintería / Packaging / Repuestos)** | USD 149–499/mes + setup USD 2.5k–12k | Configurador web WASM + lista de cortes/DXF + branding del cliente |
| **OEM / Enterprise Closed License** | USD 5.000–25.000/año | Binario/WASM `byebut-kernel3d` cerrado sin GPL, SLA/soporte y white-label |
