# Patent Filing Package — ByeBut (preparación para abogado)

**Fecha**: 2026-12-18
**Estado**: ✅ INVENTARIO COMPLETO — pendiente revisión de abogado de PI
**Confidencialidad**: TRADE SECRET hasta filing

---

## 1. Inventario real

- **67 documentos** `docs/IP_REGISTRATION_*.md` (no ~29 como estimaba el índice viejo).
- **31** declaran explícitamente `TRADE SECRET / PATENT PENDING`.
- El resto (~36, mayoría del 2026-12-09/10/14) son registros con formato "System and method for ... with prior-art differentiation" — verificaciones de novedad preliminares, no todos con claims redactados para filing.
- Índice histórico: `docs/IP_REGISTRATION_MASTER_INDEX_2026-10-16.md` (solo cubre los 17 originales — **desactualizado**, hay 50 registros posteriores sin indexar).

## 2. Candidatos priorizados para filing provisional

Ordenados por (valor comercial × diferenciación × madurez del código):

| # | Innovación | Doc fuente | Código verificable | Por qué primero |
|---|------------|-----------|--------------------|-----------------|
| 1 | **Capa de calibración pública del oráculo** (Brier/ECE/conformal expuesto, endpoint `/api/v1/predictions/accuracy`, metodología pública) | ⚠️ NO REGISTRADA — candidata nueva (ver §4) | `server/routes/predictions-rust.ts`, `landing-next/src/app/accuracy/` | Es el wedge comercial actual; nadie más publica accuracy calibrada por dominio |
| 2 | **Merkle TSA — sellado de tiempo verificable** | `IP_REGISTRATION_VAULT_MERKLE_TSA_2026-12-10` | vault/merkle en rust-sidecar | Base de confianza para audiencias govtech (pruebas de integridad de reportes) |
| 3 | **Sentinel / Educational Sovereign Sentinel** | `IP_REGISTRATION_EDUCATIONAL_SOVEREIGN_SENTINEL_2026-10-27` | vertical government + sentinel | Wedge gobierno LATAM (Ceibal/AGESIC) — decisión FASE 5 |
| 4 | **Ensemble Forecaster + calibration override** | `IP_REGISTRATION_ENSEMBLE_FORECASTER_..._2026-12-14` | rust prediction sidecar | Núcleo del motor de predicción multi-dominio |
| 5 | **Generational Hash Chain / Fencing / Idempotency FSM** | `IP_REGISTRATION_GENERATIONAL_HASH_CHAIN_..._2026-12-10` | rust-sidecar | Idempotencia verificable — diferencial técnico fuerte |
| 6 | **NERVIO — ownership lease + epoch commitment** | `IP_REGISTRATION_NERVIO_..._2026-12-10` | `rust-sidecar/crates/nervio` | Coordinación multi-agente con leases — claim de arquitectura |
| 7 | **Repair Governance Loop** (auto-remediación con gobernanza) | `IP_REGISTRATION_REPAIR_GOVERNANCE_LOOP_2026-11-17` | `rust-autonomous-sidecar/src/repair_policy.rs` | + P0-3 de esta sesión (repair_errors estructurado al oráculo) lo fortalece |
| 8 | **Proof-of-Impact Chain** | `IP_REGISTRATION_BYEBUT_CHAIN_2026-10-14` | blockchain L1 | Diferenciador grande PERO experimental — filing después de validar el wedge SaaS |

## 3. Lo que necesita el abogado

Por cada candidato a filing:

1. **Doc de registro IP** (ya existe en `docs/`) → base del "invention disclosure".
2. **Fecha de primera divulgación pública** — crítico para prior art: los docs dicen 2026-10-14 en adelante; si hubo demos/pitches públicos antes, anotarlo.
3. **Inventor(s)**: definir persona(s) — si es titular empresa, asignación de derechos.
4. **Jurisdicción**: Uruguay (DNPI) para protección local; **USPTO provisional** (~12 meses para completar, costo oficial bajo para micro/small entity) como paso típico antes de PCT.
5. **Claims**: los docs actuales describen la innovación pero NO tienen claims formateados estilo patente — el abogado los redacta. Yo puedo generar un "claim draft" técnico por candidato si querés.

## 4. Candidata nueva NO registrada (recomiendo registrar antes de filing)

**BEC P0 — Verifier anti-alucinación del pipeline de código** (implementado 2026-12-18):

- Import Manifest (deps reales del workspace inyectadas al prompt del oráculo).
- Verifier nivel 3-4: resolución de imports JS/TS/Rust + `tsc --noEmit` real por proyecto.
- `repair_errors` estructurado JSON que regenera contenido con el error concreto.
- Métrica JSONL de hallucination rate (baseline A/B).

Archivos: `rust-autonomous-sidecar/src/subagents/import_manifest.rs`, `codegen_verifier.rs`, `goal_pipeline.rs` (commits `e9e53cc4`, `10e2a477`, `f5239d54`).

**Ventana**: registrar como trade secret + doc `IP_REGISTRATION_BEC_ANTIALUCINACION_2026-12-18.md` ANTES de cualquier filing — es la pieza más reciente y menos divulgada.

## 5. Proceso sugerido (checklist)

- [ ] Definir inventor/titular y ejecutar assignment si aplica.
- [ ] Marcar fecha de primera divulgación pública de cada candidato.
- [ ] Registrar candidata §4 (trade secret doc).
- [ ] Abogado: redactar claims para top 3 (calibración pública, Merkle TSA, Sentinel).
- [ ] USPTO provisional para top 3-5.
- [ ] PCT a 12 meses si hay tracción comercial/gobierno.
- [ ] Marcas: "ByeBut", "Sentinel", "$BYE" — proceso separado (DNPI/USPTO trademark), no mezclar con patentes.

## 6. Costo estimado (orientativo, verificar con abogado)

- USPTO provisional: fee oficial bajo (micro entity) + honorarios abogado.
- PCT: ~3-4k USD + traducciones.
- Abogado LATAM vs USD: considerar firma uruguaya/argentina con corresponsal USPTO.

---

*Generado automáticamente el 2026-12-18 a partir del inventario real de `docs/IP_REGISTRATION_*.md`. No es asesoría legal — es el paquete de insumos para la consulta.*
