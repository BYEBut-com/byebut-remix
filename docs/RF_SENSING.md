# RF Sensing / SDR — Diseño del vertical

> Estado: **Fase 1 implementada** (2026-12-21): migración `20261221000000_rf_sensing.sql` aplicada al remoto, router `server/routes/rf.ts` montado en `/api/v1/rf/*`, sim `scripts/demo/rf-sim.ts` (`npm run demo:rf-sensor`) verificado end-to-end con JWT real (dashboard/readings/devices OK). Sin hardware aún — el sim emula rtl_433/ADS-B/AIS/spectrum. Pendiente: dashboard `/dashboard/rf`, device-agent `sdr_listener.py` real, analytics del swarm.
> IP candidata: pipeline propietario de detección espectral + scoring → evaluar con `patent_scan`/`semantic_novelty` antes de exponer.

## 1. Concepto

Un dongle **RTL-SDR** (~USD 30–50, 24 MHz–1,76 GHz) en la máquina del usuario convierte al device-agent en un **sensor de espectro RF**: detecta, demodula y reporta señales de radio del entorno (IoT doméstico, tráfico aéreo/marítimo, GNSS ~1,6 GHz, interferencias). Los datos entran por el backend existente y alimentan un vertical nuevo de sensing.

## 2. Arquitectura propuesta

```text
RTL-SDR USB
   │  (I/Q samples)
   ▼
device-agent (Python, edge)          ← módulo nuevo sdr_listener.py
   │  ├─ rtl_433 / dump1090 (binarios open-source, demodulación)
   │  ├─ pyrtlsdr (fallback / spectrum sweep)
   │  └─ buffer local + batching
   ▼
POST /api/v1/rf/readings  (Express, server/routes/rf.ts)
   │  auth: API key de device (mismo patrón agro readings)
   ▼
Supabase: rf_spectrum_readings / rf_devices
   ▼
Dashboard /dashboard/rf + vertical hub
   ▲
Swarm (async): InsightsAgent/PlanningAgent analizan snapshots,
patent_scan evalúa novelty, missions investigan bandas URSEC
```

## 3. Dónde entra cada tecnología (decisión)

| Capa | Tecnología | Por qué |
|---|---|---|
| Captura/demodulación edge | Python device-agent + `rtl_433`, `dump1090`, `pyrtlsdr` | Device-agent ya es el agente de producción; Python tiene ecosistema SDR maduro. `rust-device-agent` es experimental (README: NOT FOR PRODUCTION) |
| DSP pesado (futuro) | `rust-sdr-sidecar` opcional | Rust > Python para FFT/filtrado en tiempo real. Solo si el volumen I/Q crudo lo justifica; MVP no lo necesita |
| Backend ingest | Express `server/routes/rf.ts` + Supabase | Mismo patrón que `POST /api/v1/agro/readings` (bulk ingest, `server/routes/agro.ts:466`) |
| Inteligencia | Swarm async (missions, InsightsAgent, patent_scan) | El swarm no es real-time; sirve para análisis de espectro, anomalías y evaluación de IP |
| Vertical UI | `/dashboard/rf` + hub Tier-B | Mismo patrón que agro/custodia |

## 4. Hardware

| Opción | Precio | Rango | Uso |
|---|---|---|---|
| RTL-SDR v3/v4 | ~USD 30–50 | 24 MHz–1,76 GHz | MVP: FM, ADS-B, AIS, 915 MHz ISM, GNSS L1 (~1,575 GHz) |
| RTL-SDR Blog V4 | ~USD 40 | 500 kHz–1,76 GHz | Mejor front-end |
| HackRF One | ~USD 300–400 | 1 MHz–6 GHz + TX | Solo si se necesita transmitir/research |
| PlutoSDR | ~USD 200–300 | 325 MHz–3,8 GHz + TX | Alternativa abierta |

**Nota GNSS**: recepción pasiva de GPS L1 (1575,42 MHz ≈ 1,6 GHz) requiere antena activa; útil para detección de presencia/interferencia más que para posicionamiento preciso.

## 5. Bandas prioritarias (Uruguay)

- **915 MHz ISM** (Región 2 FCC / uso local): LoRa, sensores agro/industriales — `rtl_433` decodifica muchos protocolos.
- **1090 MHz ADS-B**: tráfico aéreo → dashboard "sky traffic" (wow factor, demo fácil).
- **162 MHz AIS**: tráfico fluvial/portuario — Río de la Plata, on-brand.
- **88–108 MHz FM / 530–1700 kHz AM**: baseline de pruebas.
- **GNSS L1 1575 MHz**: detección de dispositivos GNSS, jamming/spoofing.
- **400–800 MHz**: monitoreo pasivo de espectro (legal: solo recepción).

## 6. Datos propuestos

```sql
rf_devices        -- id, org_id, name, sdr_model, last_seen_at, capabilities jsonb
rf_readings       -- id, device_id, ts, band_mhz, protocol, source_id,
                   metric, value_num, value_text, raw jsonb, confidence
rf_spectrum_snapshots -- id, device_id, ts, center_mhz, span_mhz, bins jsonb
```

Ingest: `POST /api/v1/rf/readings` (objeto o array, mismo contrato que agro readings). Lecturas de `rtl_433` se mapean a `protocol` + `metric` + `value_*`; ADS-B a `value_text` JSON decodificado.

## 7. Rol del Swarm (async, no real-time)

- **InsightsAgent / PlanningAgent**: analizar `rf_spectrum_snapshots` históricos → detectar portadoras nuevas, horas de actividad, correlación con eventos.
- **patent_scan**: correr `semantic_novelty` sobre el pipeline (detección + correlación + scoring) → si novelty alta, candidato a portfolio/patente.
- **Missions `.agents/missions/`**: investigar regulación URSEC de bandas ISM en UY, catálogo de protocolos `rtl_433` relevantes para agro/empresa.
- **ContextBroker**: las lecturas RF entran como fuente de contexto para dashboards y forecasts.

## 8. Fases

1. **Spike** (este repo, sin hardware): `scripts/demo/rf-sim.ts` que emite lecturas sintéticas realistas al endpoint → valida schema + dashboard sin dongle. (Análogo a `agro-sensor-sim.ts`.)
2. **MVP hardware**: usuario compra RTL-SDR → `sdr_listener.py` en device-agent → `rtl_433` JSON → POST readings → `/dashboard/rf` básico (barras por protocolo/banda).
3. **Analytics**: spectrum snapshots + panel de anomalías + mission URSEC.
4. **IP**: si el scoring/espectro-propio resulta novel → `patent_scan` + doc de patente.

## 9. Riesgos / honestidad

- Recepción pasiva es legal; **transmisión requiere licencia URSEC** — HackRF/PlutoSDR con TX quedan fuera del MVP.
- GNSS pasivo sin antena activa da detección pobre; no prometer posicionamiento.
- `rtl_433`/`dump1090` son dependencias externas (binarios) — documentar versiones y fallback.
- Datos RF de terceros: solo metadata de protocolo (temperatura, ID de sensor), nunca payloads privados.
- Host ya está saturado (STATE.md: CPU/RAM ~95%) — el sim y el listener deben ser livianos y apagables por env.
