# Spec: Oracle `finance_binance_breadth` — amplitud de mercado cripto (spike)

> Creado: 2026-12-27 · Estado: ✅ implementado y verificado live (2026-12-27)
> Nota: CodeGenerationAgent fue rechazado por silicon gate (bin_grade C<B);
> implementación directa por Devin + registro manual en mod.rs (el commit
> 5d2c4338 había dejado el archivo sin registrar). Verificado: 4/4 tests,
> blue-green deploy OK, pending real creado (breadth=50.0, top_n=100).
> Contexto: spike para validar el patrón Oracle grid con una fuente Binance
> nueva (hoy solo `finance_binance_btc` single-symbol legacy). Si funciona,
> habilita `finance_binance_funding` (funding/OI) y `BinanceSymbol` multi-activo.

## Objetivo

Nuevo oráculo en `rust-prediction-sidecar` que mide la **amplitud del mercado
spot de Binance**: qué % de los principales pares `*USDT` subieron en 24h.

- Endpoint: `GET https://api.binance.com/api/v3/ticker/24hr` (sin `symbols` →
  todos los pares en UNA llamada; response es array de ~2000 objetos).
- Filtrar pares que terminan en `USDT` (excluir `USDC`, `BUSD`, `TUSD`, etc. —
  match exacto sufijo `USDT` y `symbol` no contiene `UP`/`DOWN`/`BULL`/`BEAR`
  para excluir los futuros tokenizados tipo BTCUPUSDT).
- Ranking: tomar los `TOP_N` por `quoteVolume` (default 100, env
  `BYEBUT_BINANCE_BREADTH_TOP_N`).
- Scalar = **nivel** 0–100: `breadth = count(priceChangePercent > 0) / top_n * 100`.
  NO es un retorno % — es una métrica de nivel, mismo patrón que `metals_xau`.

## Contrato Oracle (trait en `api/oracles/mod.rs`)

| Método | Valor |
|---|---|
| `id()` | `"finance_binance_breadth"` |
| `domain()` | `DomainType::Finance` |
| `env_key()` | `"BINANCE_BREADTH"` |
| `delay_secs()` | `BYEBUT_BINANCE_BREADTH_DELAY_SECS`, default **3600** |
| `min_create_interval_secs()` | `Some(BYEBUT_BINANCE_BREADTH_MIN_INTERVAL_SECS.unwrap_or(3600))` |
| `predict()` | 1 `PredictionSpec`: `key="market_breadth"`, `reference_value=breadth` (0–100), `features={reference_breadth, oracle_kind=3.0, top_n}`, `meta={venue:"binance", top_n, universe:"binance_spot_usdt_topN"}` |
| `resolve()` | re-fetch ticker/24hr → breadth actual → devuelve el **valor absoluto** (no delta, no retorno) |
| `scalar_prediction()` | `Some(pending.reference_value)` — baseline de persistencia para métrica de nivel |
| `matches_legacy()` | `false` (oráculo nuevo, sin historia) |

## Env vars

- `BYEBUT_ORACLE_BINANCE_BREADTH_ENABLED` — flag on/off (convención `env_flag`, default on si el registry lo incluye; revisar cómo lo hacen los demás: algunos usan `*_ENABLED`).
- `BYEBUT_BINANCE_BREADTH_TOP_N` — default 100.
- `BYEBUT_BINANCE_BREADTH_DELAY_SECS` — default 3600.
- `BYEBUT_BINANCE_BREADTH_MIN_INTERVAL_SECS` — default 3600.
- `BYEBUT_BINANCE_BREADTH_BASE` — default `https://api.binance.com` (permite mock en tests).

## Archivos a tocar

1. **CREAR** `rust-prediction-sidecar/src/api/oracles/finance_binance_breadth.rs`
   — struct `FinanceBinanceBreadth`, helpers `fetch_24hr_tickers()` +
   `compute_breadth(tickers, top_n) -> f64` (función pura testeable).
   Estilo: copiar estructura de `finance_coingecko.rs` (mismo trait, mismo
   patrón warn_skip, mismo HashMap features/meta). Comentarios doc `//!` en
   español como el resto de oráculos.
2. **MODIFICAR** `rust-prediction-sidecar/src/api/oracles/mod.rs`
   - `pub mod finance_binance_breadth;` (orden alfabético con los demás `finance_*`/`fx_*`).
   - `Box::new(crate::api::oracles::finance_binance_breadth::FinanceBinanceBreadth)`
     **AL FINAL del vec!** del registry (después de `uy_indicators::*`) —
     convención: no correr `oracle_codes` de los existentes.
3. **MODIFICAR** `docs/ORACLE_CATALOG.md` — agregar fila en la tabla
   "ESTADO DE IMPLEMENTACIÓN" con estado ✅ y scalar descrito.

## Tests requeridos (en el mismo archivo, `#[cfg(test)]`)

- `compute_breadth` con array sintético de tickers (mezcla USDT/no-USDT,
  tokens UP/DOWN, quoteVolume desordenado) → verifica top-N, filtro y %.
- `compute_breadth` con `priceChangePercent` string → parseo numérico.
- Edge: menos tickers que top_n → usa los disponibles; array vacío → 0.0 o
  error controlado (decidir y documentar en el test).

## Verificación post-implementación (obligatoria, keep:honest)

1. `cargo test -p rust-prediction-sidecar finance_binance_breadth` (o el nombre
   del crate que corresponda — verificar en `rust-prediction-sidecar/Cargo.toml`).
2. `cargo check -p <crate>` limpio.
3. Live: `GET http://127.0.0.1:8087/oracles/status` (o el endpoint de status
   que exista — verificar en `api/mod.rs`/`main.rs`) muestra el nuevo oráculo.
   NO reiniciar el sidecar: el registry se compila — si el sidecar corre
   binario viejo, reportar que requiere rebuild blue-green (pm2) y NO hacerlo
   sin aprobación explícita del humano.
4. Reportar: archivos escritos, tests corridos y resultado, output del endpoint.

## Límites

- No tocar `binance.rs` (legacy) ni `finance_coingecko.rs`.
- No agregar dependencias nuevas (serde_json/reqwest ya están).
- Escritura solo en los archivos listados + spec. `allowed_files` acotado.
- Español rioplatense en comentarios/doc del archivo.
