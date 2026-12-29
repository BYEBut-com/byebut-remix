# Spec: Oracle `finance_binance_funding` — funding rate de futuros USDⓈ-M

> Creado: 2026-12-27 · Estado: ✅ implementado y deployado (2026-12-27, oracle_code 31, generado por CodeGenerationAgent vía swarm)
> Contexto: segundo oráculo Binance. Funding rate = costo de mantener
> posición en perpetuos — señal de sentimiento apalancado que NINGÚN otro
> oráculo del grid tiene (CoinGecko/Frankfurter no lo exponen).

## Objetivo

Nuevo oráculo en `rust-prediction-sidecar` que mide el **funding rate**
del perpetual de BTCUSDT en futuros USDⓈ-M de Binance.

- Endpoint: `GET https://fapi.binance.com/fapi/v1/premiumIndex?symbol={SYM}`
  → `{"symbol":"BTCUSDT","markPrice":"...","lastFundingRate":"0.0001",...}`
  (`lastFundingRate` es fracción: 0.0001 = 0.01% por período de 8h).
- Símbolo configurable: `BYEBUT_BINANCE_FUNDING_SYMBOL` (default `BTCUSDT`).
- Scalar = **nivel** en %: `funding_pct = lastFundingRate * 100`
  (ej. 0.0001 → 0.01). Métrica de nivel, mismo patrón que
  `finance_binance_breadth`: `reference_value` = funding al predecir,
  `resolve()` devuelve el funding actual absoluto, `scalar_prediction`
  = `Some(pending.reference_value)` (persistencia).
- DomainType::Finance. Delay default **14400s** (4h — el funding se
  actualiza cada 8h; resolvemos antes del próximo funding para que el
  actual sea comparable).
- Una sola `PredictionSpec` por generación: `key="funding_rate"`,
  `meta={venue:"binance_futures", symbol, product:"usd_m_perpetual"}`.
- Base URL override: `BYEBUT_BINANCE_FUNDING_BASE` (default
  `https://fapi.binance.com`) — permite mock en tests.

## Contrato Oracle

| Método | Valor |
|---|---|
| `id()` | `"finance_binance_funding"` |
| `domain()` | `DomainType::Finance` |
| `env_key()` | `"BINANCE_FUNDING"` |
| `delay_secs()` | `BYEBUT_ORACLE_BINANCE_FUNDING_DELAY_SECS`, default 14400 |
| `min_create_interval_secs()` | `Some(BYEBUT_ORACLE_BINANCE_FUNDING_MIN_INTERVAL_SECS.unwrap_or(14400))` |
| `predict()` | fetch premiumIndex → 1 spec como arriba |
| `resolve()` | re-fetch → `lastFundingRate * 100` (absoluto) |
| `scalar_prediction()` | `Some(pending.reference_value)` |
| `matches_legacy()` | `false` |

## Archivos a tocar

1. **CREAR** `rust-prediction-sidecar/src/api/oracles/finance_binance_funding.rs`
   — mismo estilo que `finance_binance_breadth.rs` (copiar estructura:
   doc `//!`, helpers puros testeables, warn_skip, HashMap features/meta).
   Parsear `lastFundingRate` (string→f64) y `markPrice` (feature
   `mark_price`).
2. **MODIFICAR** `rust-prediction-sidecar/src/api/oracles/mod.rs`
   - `pub mod finance_binance_funding;` junto a los otros `finance_*`.
   - `Box::new(...)` **AL FINAL del registry** (después de
     `finance_binance_breadth`).
3. **MODIFICAR** `docs/ORACLE_CATALOG.md` — fila nueva en la tabla
   ESTADO DE IMPLEMENTACIÓN.

## Tests requeridos

- Parseo de respuesta premiumIndex (string→f64, funding→pct ×100).
- Símbolo custom vía env (test con `BYEBUT_BINANCE_FUNDING_SYMBOL`).
- Body sin `lastFundingRate` → error controlado.

## Verificación

1. `cargo test -p rust-prediction-sidecar finance_binance_funding`
2. `cargo check` limpio.
3. Reportar archivos + tests. NO redeployar el sidecar (lo hace el
   orquestador humano o Devin después).
