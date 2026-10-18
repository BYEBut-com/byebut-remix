# Protocolo Maestro: Agentes Externos como Entrenadores del Rust Sidecar

## Suite de Prompts Secuenciales — ByeBut Chain L1 (Proof-of-Impact)

> **Destinatario**: VS Code Copilot / Antigravity / Claude Code / Cursor.  
> **Rol del Agente Externo**: **Entrenador y Director de Orquesta** (_Coach_). No debe escribir código aislado ni alucinar librerías externas: debe activar, guiar y retroalimentar los motores nativos del `rust-sidecar` (Multiversos, Executor de 7 pasos, 7 Motores de Predicción, Learning Engine y Biological Healing).

---

### Arquitectura del Bucle de Entrenamiento (Feedback Loop)

```mermaid
graph TD
    A[Copilot / Agente Externo] -->|1. Inicia Tarea con Restricciones| B[Quantum Multiverse Router]
    B -->|2. Bifurca Estado CoW| C[Reality Branch / Sandbox]
    C -->|3. 7-Step Executor| D[Offline Code Generator + Anticipation]
    D -->|4. Predicción Pre-Ejecución| E[Prediction Engine: Risk/Cost/Confidence]
    E -->|5. Compilación & Tests| F[Rust Compiler: cargo test / cargo check]
    F -->|6a. Error: Reparación Automática| G[Biological Healing / Immune Loop]
    G -->|Reintento max 3x| D
    F -->|6b. Éxito: Registro de Métricas| H[Prediction Learning Engine]
    H -->|7. Varianza < 20% & Calibración| I[Supabase / Base de Datos]
    I -->|8. Colapso de Realidad Óptima| J[ByeBut Chain L1 Producción]
```

---

## FASE 1: NÚCLEO Y RESOLUCIÓN DE STUBS (Core Hardening)

### PROMPT 1: Reemplazo del Stub P2P con Gossip Tokio & Descubrimiento de Pares

- **Objetivo**: Transformar `p2p_network.rs` de un stub simulado a una capa de red asíncrona real con Tokio channels, gossip de bloques y anti-spam.
- **Archivos involucrados**: `rust-sidecar/src/modules/blockchain/p2p_network.rs`, `rust-sidecar/src/modules/blockchain/mod.rs`
- **Acción de aprendizaje**: Evaluar precisión de tiempo y costo antes de compilar y registrar resultados en `PredictionLearningEngine`.

```markdown
### ROL Y MISIÓN

Actúa como Entrenador Senior de Sistemas Distribuidos para el Rust Sidecar de ByeBut. Tu misión es guiar la implementación de la red P2P real de ByeBut Chain L1 sin usar dependencias externas innecesarias ni código desconectado.

### CONTEXTO DEL REPOSITORIO

1. Revisa `rust-sidecar/src/modules/blockchain/p2p_network.rs`. Actualmente tiene stubs con `#[allow(dead_code)]`.
2. Revisa `rust-sidecar/src/modules/blockchain/block.rs` y `rust-sidecar/src/modules/blockchain/consensus_engine.rs`.
3. Contamos con el motor de predicciones en `rust-sidecar/src/modules/prediction_learning.rs` (Dominio: Technology).

### INSTRUCCIONES DE EJECUCIÓN (7-STEP WORKFLOW)

1. **UNDERSTAND**: Evalúa el riesgo de buffers llenos y race conditions en el intercambio de bloques a sub-100ms.
2. **PLAN**: Diseña la arquitectura del bucle de eventos P2P:
   - Canal Tokio `mpsc::channel(10000)` para propagación de bloques (`publish_block`).
   - Mapeo concurrente `DashMap<PeerId, PeerInfo>` con tracking de latencia y spam score.
   - Bucle `tokio::spawn` para el listener de red con manejo de heartbeat cada 10 segundos.
   - Algoritmo de filtrado de pares maliciosos (blacklist temporal si spam_count > threshold).
3. **EXECUTE**: Actualiza `p2p_network.rs` eliminando el estado STUB e implementando:
   - `start(&mut self)` que corra el event loop asíncrono real.
   - `publish_block(&mut self, block: &Block)` que serialize el bloque y lo distribuya a los peers activos.
   - `handle_incoming_block(&self, block: Block)` con verificación criptográfica antes de emitir a consenso.
4. **VERIFY**: Ejecuta en terminal:
   `cargo check --lib`
   `cargo test modules::blockchain::p2p_network`
5. **FEEDBACK & LEARNING**:
   - Compara el tiempo y costo real de compilación con las métricas estimadas.
   - Si hubo errores del compilador de Rust (ownership, lifetimes en async closures), documéntalos como eventos inmunes para que el `LearningEngine` ajuste sus pesos de inferencia.
```

---

### PROMPT 2: Integración de Host Functions y Persistencia de Memoria en WASM VM

- **Objetivo**: Conectar el runtime WebAssembly en `wasm_vm.rs` con `state_db.rs` para que los smart contracts puedan leer y escribir estado persistentemente.
- **Archivos involucrados**: `rust-sidecar/src/modules/blockchain/wasm_vm.rs`, `rust-sidecar/src/modules/blockchain/state_db.rs`

```markdown
### ROL Y MISIÓN

Actúa como Entrenador de Ejecución Virtual y Compiladores para el Rust Sidecar. Tu objetivo es conectar el motor WASM (`wasmi 0.33`) con el almacenamiento de estado de la blockchain de forma determinista y segura.

### CONTEXTO DEL REPOSITORIO

1. En `rust-sidecar/src/modules/blockchain/wasm_vm.rs`, la función `execute` simula la salida (`return_value: vec![0x01]`) y `_register_host_functions` está pendiente.
2. En `rust-sidecar/src/modules/blockchain/state_db.rs`, existen las estructuras `StateDb`, `AccountState` y `ContractStorage`.

### INSTRUCCIONES DE EJECUCIÓN

1. **PLAN**: Define las 5 Host Functions canónicas de ByeBut Chain L1:
   - `host_get_block_number() -> u64`
   - `host_get_block_timestamp() -> u64`
   - `host_get_caller(ptr: i32, max_len: i32) -> i32`
   - `host_storage_read(key_ptr: i32, key_len: i32, out_ptr: i32, max_len: i32) -> i32`
   - `host_storage_write(key_ptr: i32, key_len: i32, val_ptr: i32, val_len: i32) -> i32`
2. **EXECUTE**:
   - Implementa `Linker` en `WasmVmRuntime` que enlace las host functions usando el `Store<ExecutionContext>`.
   - Conecta las mutaciones de `host_storage_write` al `state_changes: HashMap<Vec<u8>, Vec<u8>>` dentro de `ExecutionResult`.
   - Garantiza que si el consumo de gas supera `max_gas`, aborte inmediatamente con `WasmVmError::GasLimitExceeded`.
3. **VERIFY**:
   - Corre `cargo test modules::blockchain::wasm_vm`.
   - Agrega un test unitario donde un contrato de prueba almacene una clave-valor y verifique su recuperación.
4. **LEARNING RECORD**:
   - Reporta la latencia de ejecución observada (debe ser <100ms p95).
   - Registra en el log de predicciones la tasa de precisión del validador de gas.
```

---

### PROMPT 3: State DB Persistente con Snapshot y Rollback Atómico

- **Objetivo**: Asegurar que `state_db.rs` y `merkle_patricia_trie.rs` mantengan consistencia ACID transaccional durante reorganizaciones de bloques.
- **Archivos involucrados**: `rust-sidecar/src/modules/blockchain/state_db.rs`, `rust-sidecar/src/modules/blockchain/memtable.rs`

```markdown
### ROL Y MISIÓN

Sos el Entrenador de Arquitectura de Almacenamiento de Alto Rendimiento para ByeBut L1. Tu meta es garantizar cero pérdida de estado y commits atómicos con el Merkle Patricia Trie.

### CONTEXTO DEL REPOSITORIO

1. `rust-sidecar/src/modules/blockchain/state_db.rs` utiliza SQLite/in-memory para tests y contratos de cuenta.
2. Contamos con `MemTable` en `rust-sidecar/src/modules/blockchain/memtable.rs` para escrituras ultra-rápidas concurrentes.

### INSTRUCCIONES DE EJECUCIÓN

1. **PLAN**: Diseña el mecanismo de Snapshot & Commit:
   - Entrada: Bloque finalizado con transacciones y `impact_proofs`.
   - Flujo: Actualizar `MemTable` en memoria -> Computar nueva raíz MPT (`state_root`) -> Persistir en `StateDb` dentro de una transacción única de base de datos.
   - Rollback: En caso de fallo o bifurcación no ganadora, revertir los cambios sin alterar la timeline principal.
2. **EXECUTE**:
   - Agrega a `StateDb` el método `commit_block_atomic(&self, block: &Block, trie: &MerklePatriciaTrie) -> Result<[u8; 32], StateDbError>`.
   - Integra la verificación de que `block.header.state_root` coincide exactamente con la raíz computada por el Trie.
3. **VERIFY**:
   - Ejecuta: `cargo test modules::blockchain::state_db`
   - Verifica que el tiempo de guardado sea inferior a 10ms y lectura inferior a 5ms.
4. **EVALUACIÓN PREDICTIVA**:
   - Informa si la varianza de I/O fue menor al 20% respecto a la estimación basal.
```

---

### PROMPT 4: Integración Completa del Servidor JSON-RPC 2.0 con Actix-Web

- **Objetivo**: Montar las rutas JSON-RPC 2.0 de `rpc_server.rs` en el servidor principal de `rust-sidecar/src/main.rs`.
- **Archivos involucrados**: `rust-sidecar/src/modules/blockchain/rpc_server.rs`, `rust-sidecar/src/main.rs`, `rust-sidecar/src/api/mod.rs`

```markdown
### ROL Y MISIÓN

Actúa como Entrenador de Conectividad de Red y APIs. Tu objetivo es exponer las capacidades de ByeBut Chain L1 al exterior mediante endpoints JSON-RPC 2.0 y REST estandarizados.

### CONTEXTO DEL REPOSITORIO

1. Revisa `rust-sidecar/src/modules/blockchain/rpc_server.rs`. Los métodos `getBlockByNumber`, `getBlockByHash`, `getImpactScore`, `getPeerCount`, etc., están tipados y listos.
2. `rust-sidecar/src/main.rs` arranca Actix-Web en el puerto 8080.
3. El frontend de Next.js (`landing-next`) y los dashboards consultan la actividad de la red.

### INSTRUCCIONES DE EJECUCIÓN

1. **PLAN**:
   - Mapear la ruta `/api/v1/blockchain/rpc` (POST) para despachar métodos JSON-RPC 2.0 estándar (`eth_blockNumber`, `bye_getImpactScore`, `bye_getValidators`).
   - Mapear rutas REST de lectura rápida: `GET /api/v1/blockchain/block/:number`, `GET /api/v1/blockchain/status`.
2. **EXECUTE**:
   - En `rust-sidecar/src/api/`, crea o expande el módulo `blockchain.rs` enlazando `RpcServerState` con las instancias activas de `ProofOfImpactConsensus` y `StateDb`.
   - Registra el servicio en `rust-sidecar/src/main.rs` bajo el scope unificado `/api/v1/blockchain`.
3. **VERIFY**:
   - Ejecuta `cargo check --bin byebut-sidecar`.
   - Ejecuta un smoke test llamando localmente a la función RPC con un payload JSON de prueba.
4. **LEARNING UPDATE**:
   - Registra la latencia observada de respuesta (<50ms) en la tabla de predicciones.
```

---

## FASE 2: INTEGRACIÓN NATIVA DE IMPACTO Y ESG (Proof-of-Impact)

### PROMPT 5: Conexión de CO2 Tracker & ESG Engine al Consenso Proof-of-Impact

- **Objetivo**: Conectar los módulos existentes `co2_tracker.rs` y `esg_reporting_engine.rs` directamente con `consensus_engine.rs`.
- **Archivos involucrados**: `rust-sidecar/src/modules/co2_tracker.rs`, `rust-sidecar/src/modules/esg_reporting_engine.rs`, `rust-sidecar/src/modules/blockchain/consensus_engine.rs`

```markdown
### ROL Y MISIÓN

Sos el Entrenador de Lógica de Consenso e Impacto Criptográfico. Guiarás la unión entre las métricas de hardware/ESG del Rust Sidecar y la selección de validadores de la blockchain.

### CONTEXTO DEL REPOSITORIO

1. `rust-sidecar/src/modules/blockchain/consensus_engine.rs` implementa la fórmula de impacto:
   `score = (carbon * 0.30) + (esg * 0.25) + (energy * 0.20) + (wellness * 0.15) + (screen_time * 0.10)`.
2. `rust-sidecar/src/modules/co2_tracker.rs` calcula ahorro de CO2 en tiempo real.
3. `rust-sidecar/src/modules/esg_reporting_engine.rs` emite reportes auditados bajo estándares GRI/SASB/TCFD.

### INSTRUCCIONES DE EJECUCIÓN

1. **UNDERSTAND & PLAN**:
   - Proteger el consenso contra datos falsos de impacto.
   - Validar que cada `ImpactProof` entrante posea firma HMAC-SHA256 generada por un dispositivo registrado en la tabla canónica `devices_unified`.
2. **EXECUTE**:
   - En `consensus_engine.rs`, crea la función `verify_and_register_from_tracker(tracker_data: &Co2BatchResult, esg_report: &EsgScore) -> Result<ValidatorInfo>`.
   - Aplica la detección de clústeres Sybil: si un `owner_id` registra múltiples dispositivos en menos de 5 minutos, aplica una penalización del 50% al score de impacto.
3. **VERIFY**:
   - Corre `cargo test modules::blockchain::consensus_engine`.
   - Verifica que un atacante con múltiples dispositivos obtenga exactamente el 50% de penalización y no pueda dominar el validador set.
4. **FEEDBACK LOOP**:
   - Almacena el resultado del test en el `UniversalKnowledgeGraph` mediante el `CohesionBridge` (`AgentType::BlockchainConsensus -> Swarm decision loop`).
```

---

### PROMPT 6: Minting Nativo de Tokens $BYE por Prueba de Impacto

- **Objetivo**: Implementar la acuñación (_minting_) en el bloque genesis y transacciones del token $BYE nativo según el impacto ambiental y de bienestar comprobado.
- **Archivos involucrados**: `rust-sidecar/src/modules/blockchain/block.rs`, `rust-sidecar/src/modules/blockchain/genesis.rs`, `rust-sidecar/src/modules/blockchain/parallel_executor.rs`

```markdown
### ROL Y MISIÓN

Actúa como Entrenador de Tokenomics e Invariantes Económicas para ByeBut Chain L1.

### CONTEXTO DEL REPOSITORIO

1. La arquitectura estratégica de ByeBut L1 reemplaza Layer 2 por un token nativo soberano $BYE.
2. Cada bloque incluye `impact_proofs: Vec<ImpactProof>`.
3. 1 tCO2e ahorrado = ratio de $BYE prefijado; tiempo inactivo verificado = 0.00001 $BYE/30s.

### INSTRUCCIONES DE EJECUCIÓN

1. **PLAN**:
   - Especificar la transacción especial de bloque `Transaction::MintImpactReward`.
   - Garantizar que el minting no cause inflación descontrolada validando los límites de emisión diaria por dispositivo.
2. **EXECUTE**:
   - En `block.rs` y `parallel_executor.rs`, implementa la lógica que añade las recompensas calculadas a los balances de los validadores elegidos.
   - Integra la verificación de que la suma de tokens creados en el bloque sea estrictamente igual a la suma de pruebas de impacto válidas verificadas por el `BatchVerifier`.
3. **VERIFY**:
   - Ejecuta `cargo test modules::blockchain::parallel_executor`.
   - Ejecuta `cargo run --bin blockchain_integration_test` y confirma que los balances de los validadores aumenten de forma determinista.
4. **LEARNING RECORD**:
   - Registra en `PredictionLearningEngine` la tasa de throughput de transacciones paralelas sin conflictos.
```

---

## FASE 3: SMART CONTRACTS Y ECOSISTEMA (WASM Toolchain)

### PROMPT 7: Contrato WASM de Carbon Marketplace Nativo

- **Objetivo**: Crear el contrato inteligente nativo para compra, venta y retiro de créditos de carbono con verificación Merkle SHA-256.
- **Archivos involucrados**: `rust-sidecar/src/modules/blockchain/wasm_vm.rs`.

```markdown
### ROL Y MISIÓN

Actúa como Entrenador de Smart Contracts de Nueva Generación en Rust/WASM.

### INSTRUCCIONES DE EJECUCIÓN

1. **PLAN**:
   - Estructura del Smart Contract `CarbonMarketplace`:
     - `list_credit(credit_id, amount_tco2e, price_in_bye, merkle_cert_hash)`
     - `buy_credit(listing_id, buyer_address)`
     - `retire_credit(credit_id)` -> Emite evento de quema de crédito para cumplimiento ESG.
2. **EXECUTE**:
   - Escribe el código fuente en Rust compilable a target `wasm32-unknown-unknown`.
   - En `wasm_vm.rs`, implementa un test que compile este bytecode, lo despliegue vía `vm.deploy(...)` y ejecute `buy_credit`.
3. **VERIFY**:
   - Verifica que el gas consumido se mantenga dentro de los 10M de límite y que los estados queden inmutables en `ContractState`.
4. **FEEDBACK**:
   - Valida que la varianza entre el costo computacional predicho y el real sea menor a 20%.
```

---

## FASE 4: PUENTES Y CROSS-CHAIN (Interoperabilidad)

### PROMPT 8: Verificador Criptográfico de Estado para Puentes Cross-Chain

- **Objetivo**: Diseñar los relayers de prueba de estado Merkle Patricia Trie para permitir interoperabilidad con EVM y Solana sin custodios centralizados.
- **Archivos involucrados**: `rust-sidecar/src/modules/blockchain/merkle_patricia_trie.rs`, `rust-sidecar/src/modules/blockchain/crypto_batch.rs`

```markdown
### ROL Y MISIÓN

Sos el Entrenador de Criptografía Aplicada e Interoperabilidad Cross-Chain.

### INSTRUCCIONES DE EJECUCIÓN

1. **PLAN**:
   - Generación de pruebas de inclusión SPV (Simplified Payment Verification) usando la raíz `state_root` de ByeBut Chain.
2. **EXECUTE**:
   - En `merkle_patricia_trie.rs`, implementa `generate_proof(key: &[u8]) -> Vec<Vec<u8>>` y `verify_proof(root: &[u8; 32], key: &[u8], value: &[u8], proof: &[Vec<u8>]) -> bool`.
   - Demuestra la verificación de un recibo de transferencia de $BYE para su homologación en un contrato puente.
3. **VERIFY**:
   - Corre `cargo test modules::blockchain::merkle_patricia_trie`.
   - Comprueba que la generación de la prueba tarde < 5ms.
```

---

## FASE 5: PRUEBA DE CARGA MASIVA Y CONVERGENCIA MULTIVERSAL

### PROMPT 9: Test de Estrés de Alto Rendimiento (10,000 - 50,000 TPS) y Calibración Final

- **Objetivo**: Ejecutar la suite de carga masiva en paralelo con el `ParallelExecutor` y `MemTable`, cerrando el bucle de auto-aprendizaje del sistema.
- **Archivos involucrados**: `rust-sidecar/src/bin/blockchain_integration_test.rs`, `rust-sidecar/src/modules/prediction_learning.rs`

```markdown
### ROL Y MISIÓN

Actúa como Director del Testnet y Maestro de Calibración de la IA. Tu objetivo es someter la blockchain a su capacidad máxima y consolidar el aprendizaje del sistema.

### INSTRUCCIONES DE EJECUCIÓN

1. **EJECUCIÓN DEL BENCHMARK**:
   - En terminal, ejecuta:
     `cargo run --release --bin blockchain_integration_test`
2. **ANÁLISIS DE RESILIENCIA Y PERFORMANCE**:
   - Comprueba que los 18 tests pasen al 100%:
     - Parallel Executor: 1000 transacciones < 100ms.
     - MemTable: 1000 escrituras < 10ms.
     - Batch Verification: 5000 pruebas de impacto < 50ms.
     - Parallel Merkle Root: 10,000 hojas < 100ms.
     - TPS Proyectado: entre 10,000 y 50,000 TPS.
3. **ACTUALIZACIÓN DEL MOTOR DE PREDICCIONES**:
   - Ejecuta:
     `cargo run --bin test_generator_with_predictions`
   - Compara las varianzas observadas entre impacto, costo y tiempo.
   - Verifica que el `confidence_calibration` del dominio Technology se actualice y quede persistido en la base de datos Supabase.
4. **REPORTE FINAL**:
   - Si se detecta cualquier cuello de botella, formula la hipótesis de corrección e instaura el patrón en el `UniversalKnowledgeGraph`.
```
