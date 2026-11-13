# Auditoría Blockchain L1 — Estado Real del Código

**Fecha**: 2026-11-12 · **Alcance**: `rust-sidecar/src/modules/blockchain/` (50 archivos, ~34.3K líneas), `crates/byebut-chain-node`, `rust-sidecar-core`, `blockchain/` (Hardhat), `contracts/solidity/`, `server/routes/blockchain.ts`.
**Método**: verificación contra disco + compilación + ejecución real. Todo lo afirmado abajo fue comprobado ejecutando comandos, no inferido de documentación.

---

## 1. Verificación ejecutada (resultados reales)

| Check                                                       | Resultado                                                                                                                                                                                                                                             |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cargo check -p byebut-sidecar`                             | ✅ PASS — 0 errores, ~614 warnings (ninguno bloqueante en blockchain)                                                                                                                                                                                 |
| `cargo test -p byebut-chain-node`                           | ✅ 20/20 tests pass (0.04s)                                                                                                                                                                                                                           |
| `cargo test -p byebut-sidecar --lib`                        | ❌ **NO COMPILA** — 1 error E0599 en `src/autonomous/autonomous_learning.rs:992` (test llama `self_reflection()`, el método real es `self_reflect()`). **Ajeno a blockchain**, pero bloquea los ~414 tests unitarios inline de los módulos blockchain |
| `cargo build --bin blockchain_integration_test` + ejecución | ⚠️ Tests 1–16 PASS; **Test 17 FAIL**: batch verification de 5000 proofs tardó 225ms (22.222 proofs/sec) y el assert exige <50ms → panic `"Batch verification too slow"`. Además reportó `0 valid, 5000 invalid` (proofs de prueba dummy)              |

**Hallazgo crítico de testing**: los 414 tests inline de `modules/blockchain/` (consensus 15, merkle_patricia_trie 18, layer1_token_engine 15, etc.) **hoy no se pueden ejecutar** por el error de compilación en `autonomous_learning.rs`. Fix de una línea (`self_reflection` → `self_reflect`) los desbloquea todos.

---

## 2. Superficie API real (3 mounts en `main.rs`)

| Mount                     | Handlers                                                                                                                       | Estado                                                                                                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1/blockchain/*`    | 23 rutas (`configure_blockchain_rpc_routes`, `rpc_server.rs:978`) + 7 rutas duplicadas bajo scope `/api` (`main.rs:2040-2047`) | RPC L1: health, blocks, validators, impact scores, token $BYE (balance/supply/history/transfer/stake/unstake/mint), ESG reports, validator metrics                                                                          |
| `/api/v1/blockchain-l1/*` | ~75 handlers (`api/blockchain_l1.rs:1225-1324`)                                                                                | 20 módulos: ABI codec, atomic swaps HTLC, carbon marketplace, DHT, DAO, rollups, permissionless validators, Solana bridge, staking, bug bounty, HSM, MPC, formal verification, Solidity compiler, SPV, SVM, mainnet genesis |
| `/api/v1/esg-onchain/*`   | ~17 handlers (`api/blockchain_esg.rs`)                                                                                         | EsgOnchain, CarbonCreditsEngine, ImpactVerificationEngine, ZkProvingSystem sobre `StateDb` + `PredictionLearningEngine`                                                                                                     |

**Express**: `server/routes/blockchain.ts` + `RustSidecarBridge` (`rustBridge.ts:1756-2049`) proxea solo `/api/v1/blockchain/*` (health, chain-id, network-stats, validators, impact, block, token/*). **No expone** `/api/v1/blockchain-l1` ni `/api/v1/esg-onchain`.

---

## 3. Bug de wiring: estado RPC duplicado y sombreado

`main.rs` instancia **dos stacks blockchain RPC completos**:

1. **Instancia A** (`main.rs:~547-585`): `ProofOfImpactConsensus` + `P2PNetwork` (libp2p real, inicializado en `tokio::spawn`) + `ByeButChainRpcServer` → `rpc_state`.
2. **Instancia B** (`main.rs:1107-1115`): otro `ProofOfImpactConsensus` + `ByeButChainRpcServer` **sin P2P** (`None`) → `blockchain_rpc_state`.

Ambas se registran como `web::Data<RpcServerState>` — mismo tipo → la segunda (`.app_data` en `main.rs:2368`) **pisa a la primera** en el app-data global de Actix. Consecuencias:

- La instancia con P2P queda **inalcanzable**: la red libp2p se inicializa pero su `P2PNetwork` solo vive dentro del `RpcServerState` sombreado.
- Las 7 rutas bajo `/api/v1/blockchain` (`main.rs:2040`) y las 23 de `configure_blockchain_rpc_routes` (`main.rs:2368`) resuelven ambas al **mismo** `blockchain_rpc_state` (sin P2P).
- Hay **dos consensos Proof-of-Impact independientes** en memoria — los bloques/validadores de uno no existen en el otro.

**Recomendación**: eliminar la instancia A (o fusionar: una sola `RpcServerState` con P2P), y deduplicar las rutas `/api/v1/blockchain` (quedarse solo con `configure_blockchain_rpc_routes`).

---

## 4. Clasificación de los 50 módulos

### 4.1 Wireados a API y funcionales (lógica real)

| Módulo                                                                                                                                                                                                                                                                                                                                       | Evidencia                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `block.rs` (1K), `consensus_engine.rs` (1.6K)                                                                                                                                                                                                                                                                                                | PoI real: scoring 5 dimensiones, anti-Sybil, selección de validadores — verificado en vivo (10 validators → 5 seleccionados, 0ms) |
| `merkle_patricia_trie.rs` (741)                                                                                                                                                                                                                                                                                                              | MPT real con persistencia en StateDb (commit atómico verificado)                                                                  |
| `state_db.rs` (1.7K)                                                                                                                                                                                                                                                                                                                         | SQLite WAL real (`byebut_chain.db`), schema init, blocks/accounts/MPT nodes persistidos                                           |
| `rpc_server.rs` (1.25K)                                                                                                                                                                                                                                                                                                                      | 23 rutas + rate limiter + token engine endpoints                                                                                  |
| `layer1_token_engine.rs` (1.2K)                                                                                                                                                                                                                                                                                                              | $BYE nativo: transfer/stake/unstake/mint_for_impact, tx history, receipts                                                         |
| `mainnet_genesis.rs` (588)                                                                                                                                                                                                                                                                                                                   | Genesis mainnet (chain_id, supply, min stake)                                                                                     |
| `staking_contract.rs` (521), `impact_dao.rs` (581), `carbon_marketplace.rs` (640), `carbon_credits.rs` (610), `esg_onchain.rs` (421)                                                                                                                                                                                                         | Lógica in-memory/StateDb real, expuestos por API                                                                                  |
| `abi_codec.rs` (619), `atomic_cross_chain_swaps.rs` (866), `dht_storage.rs` (687), `bug_bounty.rs` (1K), `permissionless_validators.rs` (909), `solana_bridge.rs` (863), `spv_verification.rs` (821), `layer2_rollups.rs` (1K), `impact_verification.rs` (531), `impact_proof.rs` (496), `zk_proving_system.rs` (869, stats/circuits reales) | Wireados, tests inline presentes                                                                                                  |

### 4.2 Wireados pero SIMULADOS/PARCIALES (flags honestos en API)

| Módulo                         | Limitación real                                                                                                                                                                                                                                                                                                        |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `hsm_integration.rs` (890)     | **MEJORADO 2026-11-12**: Ed25519 sign/verify **reales** (`ed25519-dalek`) — claves en proceso, NO hardware HSM. Solo Ed25519 soportado; otros algoritmos → `OperationNotSupported`. Flag API: `"hardware_backed": false`                                                                                               |
| `mpc_key_management.rs` (886)  | **MEJORADO 2026-11-12**: Shamir **real** sobre GF(2²⁵⁵−19) (`num-bigint`, Horner + Lagrange con inversos modulares) + firma Ed25519 real. Limitación: reconstrucción single-process — no es MPC distribuido (sin MP-SPDZ/FROST). Flag API: `"distributed": false`                                                      |
| `svm_compatibility.rs` (467)   | Ejecución Solana **simulada** — sin intérprete SBF real                                                                                                                                                                                                                                                                |
| `formal_verification.rs` (756) | Type checking real sobre magic/version WASM; invariantes/model-check **parciales** (`"simulated_location"`)                                                                                                                                                                                                            |
| `solidity_compiler.rs` (643)   | Compilación **aproximación local** — no invoca solc                                                                                                                                                                                                                                                                    |
| `zk_proving_system.rs`         | Generación de proofs **simulada** (stats/circuits reales)                                                                                                                                                                                                                                                              |
| `layer2_rollups.rs`            | Fraud/validity proofs computados localmente; dispute game no wireado                                                                                                                                                                                                                                                   |
| `wasm_vm.rs` (565)             | **RESUELTO 2026-11-12**: ejecución real — bytecode persistido en `deploy`, `execute` compila+instancia+llama la función exportada vía wasmi, fuel metering real (gas_consumed = delta de fuel), args JSON→`Val`, errores de contrato → `ExecutionResult{success:false}`. Sin persistencia en StateDb (sigue in-memory) |

### 4.3 Solo tests / huérfanos de runtime (compilan, sin wiring en `main.rs`/`api/`)

| Módulo                                                                                                                                                                                                                                                                                | Estado                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `genesis.rs` (347), `crypto_batch.rs` (329), `parallel_executor.rs` (552), `memtable.rs` (360), `wasm_vm.rs`                                                                                                                                                                          | Usados por `src/bin/blockchain_integration_test.rs` — **test-only**                                                                                                        |
| `validator_onboarding.rs` (948), `launch_config.rs` (707), `impact_tracker_integration.rs` (615), `wasm_compiler.rs` (545), `contract_deployment.rs` (504), `eth_bridge.rs` (790), `polygon_bridge.rs` (803), `benchmark_suite.rs` (528), `stress_test.rs` (333), `profiler.rs` (308) | **Huérfanos totales**: cero referencias fuera de `modules/blockchain/`. Ojo: solo existe bridge de **Solana**; ETH y Polygon compilan pero no tienen superficie            |
| `p2p_network_new.rs` (378), `generated_code.rs` (64)                                                                                                                                                                                                                                  | **Archivos muertos**: ni siquiera declarados en `mod.rs` → no compilan. `p2p_network_new` solo se referencia como _path de template_ de codegen en `executor.rs:1175-1243` |
| `state_db.rs.backup2`                                                                                                                                                                                                                                                                 | Residuo de backup dentro de `src/`                                                                                                                                         |

### 4.4 Stubs/TODOs puntuales

- `wasm_compiler.rs`: gas estimation placeholder (líneas 63, 246, 309-311), TODO persistencia (410)
- `wasm_vm.rs`: TODO cargar bytecode real (325), TODO ejecutar módulo real (335), TODO persistir (243)
- `esg_onchain.rs:294`: Merkle proof devuelve placeholder sin batch context
- `rpc_server.rs:472,505`: TODO reportes/verificación ESG por entity
- `validator_onboarding.rs:404`: placeholder de integración con staking contract
- `formal_verification.rs:519`: `location: "simulated_location"`

---

## 5.5 Duplicación y implementaciones paralelas

| Pieza                                                                                        | Estado                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `crates/byebut-chain-node` (workspace member, ~1.7K líneas)                                  | MVP paralelo: Block/Header, Ed25519, Mempool, ConsensusEngine PoI, 20 tests ✅. **Sin P2P/storage/RPC**. Solapa con `modules/blockchain/` — la auditoría previa recomendó extraer blockchain como crate propio; este crate es el embrión pero diverge del monolito |
| `rust-sidecar-core/src/modules/blockchain_consensus.rs` + `blockchain_types.rs` (358 líneas) | **Tercer stack**: declarado en `modules/mod.rs` pero sin API (`api/mod.rs:13` dice "see rust-sidecar"). Versión simplificada y menos completa del mismo concepto — riesgo de confusión, candidato a eliminar o consolidar                                          |
| `contracts/solidity/` (`ByeButToken.sol` ERC-20, `ByeButCarbonNFT.sol`)                      | **Sin config de build** — directorio huérfano                                                                                                                                                                                                                      |
| `blockchain/` (Hardhat)                                                                      | `CarbonMarketplace.sol` + `CarbonNFT.sol`, `test/CarbonNFT.test.cjs`, `scripts/deploy.cjs`, redes polygonAmoy/baseSepolia configuradas — **sin `node_modules` ni `artifacts`: no verificable localmente**                                                          |

---

## 6. Drift de AGENTS.md

- §0.1.5 dice "solo ~10 módulos se instancian en main.rs" → **desactualizado**: hoy ~20 módulos wireados en 3 superficies (`/api/v1/blockchain`, `/blockchain-l1`, `/esg-onchain`), trabajo del 2026-11-11.
- Dice que rust-sidecar sirve L1 RPC en `/v1/blockchain/*` → la ruta real es `/api/v1/blockchain/*`.
- La lista de "huérfanos" de AGENTS.md (sharding, carbon_credits, impact_dao, rollups, zk, hsm, mpc, bridges) está **parcialmente resuelta**: sharding sigue huérfano, pero carbon/dao/rollups/zk/hsm/mpc/solana-bridge ya tienen API. Faltan: eth_bridge, polygon_bridge, sharding, validator_onboarding, launch_config, impact_tracker_integration, wasm_compiler, contract_deployment.

---

## 7. Recomendaciones priorizadas

1. **[P0] Fix `autonomous_learning.rs:992`** (`self_reflection` → `self_reflect`) — desbloquea los 414 tests blockchain.
2. **[P0] Deduplicar `RpcServerState`** en `main.rs` — una sola instancia con P2P; hoy la red libp2p es código muerto en runtime.
3. **[P1] Fix o relajar el assert de batch verification** (<50ms para 5000 proofs es ~110K proofs/sec; real: 22K/sec con HMAC-SHA256 — evaluar si el target es realista o el assert está mal).
4. **[P1] Borrar archivos muertos**: `p2p_network_new.rs`, `generated_code.rs`, `state_db.rs.backup2`, y decidir `contracts/solidity/` vs `blockchain/contracts/` (hay contratos duplicados entre ambos dirs).
5. **[P1] Consolidar stacks paralelos**: `rust-sidecar-core` blockchain_* (358 líneas) y `byebut-chain-node` vs. monolito de 34K líneas — elegir uno canónico (la auditoría previa ya recomendó extraer a `byebut-chain`).
6. **[P2] Completar stubs honestos**: WASM VM real (wasmi ya es dep), gas estimation, Merkle proof de ESG, o documentar como simulados en AGENTS.md.
7. **[P2] Exponer `/api/v1/blockchain-l1` y `/api/v1/esg-onchain` vía Express** si se quieren consumir desde el frontend — hoy solo `/api/v1/blockchain` está proxied.
8. **[P2] Wirear o archivar huérfanos**: eth_bridge, polygon_bridge, sharding, validator_onboarding, launch_config, impact_tracker_integration, contract_deployment, wasm_compiler.
9. **[P3] Correr `npm install && hardhat test` en `blockchain/`** para verificar los 2 contratos Solidity.
10. **[P3] Actualizar AGENTS.md §0.1.5** con el estado real de wiring (3 superficies, lista de huérfanos corregida).

---

## Addendum 2026-11-12 — Correcciones aplicadas post-auditoría

| Fix                                                                                                                                                                                   | Archivo                                                  | Resultado                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ----------------------------------------- |
| `self_reflection()` → `self_reflect()` (E0599 que bloqueaba los 414 tests)                                                                                                            | `rust-sidecar/src/autonomous/autonomous_learning.rs:992` | ✅ lib test compila y corre               |
| Eliminada la segunda `RpcServerState` (sin P2P) que sombreaba a la instancia con libp2p; `configure_blockchain_rpc_routes` ahora usa `rpc_state`                                      | `rust-sidecar/src/main.rs` (~1106, ~2360)                | ✅ una sola instancia RPC, P2P alcanzable |
| `abi_to_rust`: `Uint`/`Int` devuelven `Number` cuando entran en u64/i64 (String solo para valores grandes)                                                                            | `modules/blockchain/abi_codec.rs:511`                    | ✅ test pasa                              |
| `VulnerabilitySeverity`: `Ord` manual (Critical > High > Medium > Low > Info) — el `PartialOrd` derivado ordenaba al revés                                                            | `modules/blockchain/formal_verification.rs:456`          | ✅ test pasa                              |
| `validate_solidity_version`: acepta rangos/caret del pragma (`^0.8.20`, `>=0.8.0 <0.9.0`)                                                                                             | `modules/blockchain/solidity_compiler.rs:339`            | ✅ test pasa                              |
| ZK timings: `elapsed_ms_ceil` (redondeo hacia arriba) — las proofs simuladas tardan <1ms y `as_millis()` reportaba 0                                                                  | `modules/blockchain/zk_proving_system.rs` (5 sitios)     | ✅ 5 tests pasan                          |
| **Bug real**: `compute_proof_hash` iteraba `HashMap` sin ordenar → hash **no determinista** entre llamadas (order random por proceso). Keys ordenadas antes de hashear                | `modules/blockchain/crypto_batch.rs:156`                 | ✅ determinista                           |
| Test 17 del integration test ahora genera **proofs válidas** (hash real vía `compute_proof_hash`, ahora `pub`) — antes todas eran inválidas (`"hash_i"`) y el benchmark no medía nada | `src/bin/blockchain_integration_test.rs:370`             | ✅                                        |

**Test 17 resuelto**: `blockchain_integration_test` completo → **todos los tests pasan**. Batch verification: 5000 proofs **válidas** en 36ms (138.889 proofs/sec, target <50ms). Antes: 5000 inválidas en 225ms → panic. `cargo test --lib crypto_batch` → 3/3 pass.

---

## Addendum 2 2026-11-12 — Consolidación y limpieza de huérfanos

**Wiring nuevo**:

- `validator_onboarding` + `launch_config` ahora instanciados en `main.rs` vía `ByeButChainRpcServer::with_validator_onboarding` → los endpoints `/api/v1/blockchain/validator/{id}/info|metrics` y `/validator/list` dejan de responder "not configured".
- **Bug de estado dividido corregido**: había DOS `L1TokenEngine` (uno dentro de rpc_server, otro en `blockchain_l1_state`). Ahora `l1_token_engine_shared` se crea una vez y se comparte entre rpc_server, validator_onboarding, permissionless_validators, solana_bridge y la API L1.
- Express: bug de auth arreglado en `server/routes/blockchain.ts` (`authenticateUser` factory sin llamar → `extractJWT(), authenticateUser()` en `/token/{transfer,stake,unstake}` — esos endpoints quedaban colgados). Nuevo `server/routes/blockchain_l1.ts`: proxy autenticado de `/api/v1/blockchain-l1/*` y `/api/v1/esg-onchain/*`.

**Archivar a `rust-sidecar/_attic/blockchain/`** (git mv, recuperable): `eth_bridge`, `polygon_bridge`, `sharding`, `wasm_compiler`, `contract_deployment`, `benchmark_suite`, `stress_test`, `profiler` — 8 módulos, ~6.5K líneas. `solana_bridge` quedó (único bridge wireado); su test que dependía de polygon se reescribió.

**Eliminados**: `rust-sidecar-core/src/modules/blockchain_consensus.rs` + `blockchain_types.rs` (3er stack muerto, sin API ni referencias).

**Conservados como están**: `impact_tracker_integration` (plugin opcional de `consensus_engine` vía `set_impact_tracker` — activarlo requiere reordenar init en main.rs), `byebut-chain-node` (README marcado experimental/superado — semilla para futura extracción).

**Verificación post-limpieza**: `cargo check --lib --bins` ✅ · `cargo test --lib blockchain` → **361/361 pass** (los 55 tests de módulos archivados se fueron con ellos).

---

## Addendum 3 2026-11-12 — Stubs criptográficos convertidos en reales

| Antes                                                                                                                                                           | Ahora                                                                                                                                                                                                                                                                                                                        | Verificación                                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `wasm_vm.rs`: bytecode placeholder de 8 bytes, ejecución simulada con fuel fijo                                                                                 | `deploy` persiste bytecode en `contract_code`; `execute` compila+instancia+llama la función exportada real (wasmi 0.33), fuel = delta real, args JSON→`Val` (numbers→i64, bools→i32), errores de contrato → `ExecutionResult{success:false}` con `error`. `deploy` ahora preserva estado existente (era wipe en cada deploy) | `test_execute_real_wasm` (retorna 42i64 real), `test_execute_missing_method_fails`, integration test 13 con módulo WASM real exportando `test_method` (gas_consumed=2 real) ✅ |
| `parallel_executor.rs`: deployaba módulo vacío y "ejecutaba" cualquier tx                                                                                       | Tx sin payload WASM (`data` vacío) = no-op success (transferencias); con payload → ejecución real del método `"execute"`                                                                                                                                                                                                     | 2 tests que fallaban ahora pasan ✅                                                                                                                                            |
| `hsm_integration.rs`: `simulate_sign`/`simulate_verify` = SHA256(message‖"hsm_signature") — cualquiera puede falsificar                                         | Claves Ed25519 reales en proceso (`SigningKey::generate(OsRng)`), firma/verificación reales de 64B. Solo Ed25519; Secp256k1/P256/RSA → `OperationNotSupported`. `delete_key` limpia material de clave; `backup_key` hashea material real                                                                                     | 18 tests ✅ (incl. `test_verify_rejects_tampered_message`, `test_unsupported_algorithm_rejected`)                                                                              |
| `mpc_key_management.rs`: "Shamir" con `wrapping_mul` byte-a-byte + Lagrange con coeficientes i64 truncados + firma = SHA256(secret‖msg) — matemática incorrecta | Shamir **real** sobre GF(2²⁵⁵−19) con `num-bigint`: Horner para evaluación, Lagrange en x=0 con inversos modulares (Fermat), rejection sampling para elementos del campo. Firma = Ed25519 real (secreto reconstruido como seed)                                                                                              | 10 tests ✅ (`test_threshold_signing`, `test_key_rotation`, etc.)                                                                                                              |

**Flags API actualizados** (`api/blockchain_l1.rs`): HSM → `"hardware_backed": false, "backend": "local-ed25519"`; MPC → `"distributed": false` con nota explícita de que la reconstrucción es single-process. Ya no dicen `"simulated": true`.

**Nueva dependencia**: `num-bigint = "0.4"` en `rust-sidecar/Cargo.toml` (ya estaba en el lock como transitiva → sin deps nuevas en el grafo).

**Lo que sigue siendo simulado** (honesto): SVM execution, Solidity compiler (sin solc), ZK proof generation, formal verification (parcial), rollups dispute game, SecureEnclaveManager, y la persistencia de contratos WASM en StateDb (sigue en memoria — el bytecode se guarda en `contract_code` del runtime, no en SQLite).

**Verificación**: `cargo test --lib blockchain` → **365/365 pass** · integration test completo verde.

## Addendum 4 2026-11-12 — Los tres frentes "grandes" completados

### 1. Persistencia WASM en SQLite ✅

- `StateDb`: nuevos métodos `upsert_contract_code`/`get_contract_code` (accounts.contract_code) y `get_all_contract_storage` (contract_storage BLOB key/value).
- `WasmVmRuntime::with_state_db` / `with_default_config_and_db`: bytecode persistido en `deploy`, storage persistido tras cada `execute`, cold-start carga desde SQLite (memoria → DB fallback).
- Wiring: `main.rs` instancia `WasmVmRuntime::with_default_config_and_db(state_db)` — mismo `byebut_chain.db` que el resto del estado.
- Test: deploy en una instancia → execute en OTRA instancia con la misma DB (verificado).

### 2. Toolchain real ✅

- **Solidity**: `solc-compile.js` (bridge Node→`solc-js --standard-json`, solc 0.8.26 en `blockchain/node_modules`) invocado como subprocess; ABI+bytecode reales, diagnósticos reales, error explícito si solc no está. Sin bytes aleatorios.
- **SVM**: ejecución real de bytecode eBPF/Solana vía `solana_rbpf` (el intérprete del runtime de Solana): ELF load, verify, JIT/interpreter, compute units reales. `"simulated": false`.
- **ZK**: Schnorr proof-of-knowledge real sobre Ristretto255 con Fiat-Shamir — proof bytes reales, verificación criptográfica, rechazo de pruebas forjadas. NO es un zk-SNARK/STARK de propósito general (declarado).
- **Formal verification**: `wasmparser` 0.263 — validación formal completa del módulo + scan de opcodes (unreachable, div/rem traps, call_indirect, loops `br` a sí mismos, memory sin máximo). Invariantes de dominio reportadas honestamente como "no evaluable sobre WASM crudo". Ya no hay "all satisfied" hardcodeado.

### 3. Cripto avanzada ✅ (con límites honestos)

- **MPC FROST**: `frost-ed25519` 3.0 (RFC 9591) — DKG trusted-dealer con VSS real, signing en 2 rounds (commitments → signature shares → aggregate) donde **el secreto del grupo nunca se reconstruye** (mejora de seguridad real vs. Shamir+reconstrucción). Firma = Schnorr/Ed25519 de 64B verificable estándar. Endpoints `/mpc/dkg-frost`, `/mpc/sign-frost/{id}`, `/mpc/verify-frost/{id}`. Límite: participantes en-proceso, sin transporte de red ni DKG descentralizado → `"distributed": false`.
- **HSM PKCS#11**: `pkcs11_hsm.rs` con `cryptoki` 0.12 — carga librería real (`BYEBUT_PKCS11_LIB`), slot/token (`BYEBUT_PKCS11_SLOT`), login (`BYEBUT_HSM_PIN`), keygen Ed25519 (CKK_EC_EDWARDS + CKM_EDDSA) **dentro del token**, sign/verify/list/destroy por CKA_LABEL. Sin fallback silencioso: si se configura y falla → error. `get_stats()` expone `hardware_backed`, `backend`, `token_label`; la API ya no hardcodea `false`.

### Dependencias nuevas

`solana_rbpf`, `curve25519-dalek` (+`digest`,`rand_core`), `wasmparser 0.263`, `frost-core 3.0` + `frost-ed25519 3.0` (+`frost-rerandomized`), `cryptoki 0.12` (+`cryptoki-sys`,`libloading`,`secrecy`), `num-bigint`.

### Lo que sigue sin ser "full"

- SVM: ejecuta eBPF real pero sin runtime Solana completo (syscalls, CU pricing exacto de Agave, account model completo).
- ZK: Schnorr PoK real, no zk-SNARK/STARK circuit backend.
- Formal verification: análisis estático real, no proof-carrying code ni verificación de dominio.
- MPC: protocolo FROST real pero single-process (sin red).
- HSM: PKCS#11 real listo para token; en esta máquina sin `BYEBUT_PKCS11_LIB` usa backend software honesto.
