# ByeBut Chain Node

> **ESTADO (2026-11-12)**: MVP experimental. La implementación canónica y en
> producción es `rust-sidecar/src/modules/blockchain/` (~34K líneas, 3 APIs
> `/api/v1/blockchain*`, 416 tests). Este crate se conserva como semilla para
> una futura extracción a `byebut-chain` — ver
> `reports/BLOCKCHAIN_L1_AUDIT_2026-11-12.md`. No wirear features nuevas acá.

Core blockchain implementation for ByeBut Chain L1 with Proof-of-Impact (PoI) consensus.

## Overview

This crate implements the foundational components of ByeBut Chain, a Layer 1 blockchain designed specifically for digital wellbeing, energy savings, and carbon-negative operations.

### Key Features

- **Proof-of-Impact (PoI) Consensus**: Validators must demonstrate real impact (CO2 saved, screen time reduced) rather than just computational work or capital stake
- **Zero Gas Fees**: Carbon-negative operation with no transaction costs
- **Ed25519 Cryptography**: Secure signature verification for blocks and transactions
- **Concurrent Mempool**: Thread-safe transaction queue with priority ordering for impact transactions
- **SHA-256 Hashing**: Merkle tree-compatible block structure

## Architecture

### Components

#### Block Structure (`block.rs`)

- `BlockHeader`: Contains parent hash, block number, timestamp, impact score, validator address, state root, and validator signature
- `Block`: Contains header, transactions, impact proofs, and transactions Merkle root
- `ImpactProof`: Certifies impact with type, amount, timestamp, verifier, Merkle root, methodology, and evidence URL

#### Consensus Engine (`consensus.rs`)

- Validates Ed25519 signatures from validators
- Verifies impact proofs against minimum requirements
- Weighted validator selection based on accumulated impact points
- Block integrity validation

#### Mempool (`mempool.rs`)

- Concurrent transaction queue using Tokio RwLock
- Priority ordering (impact transactions get highest priority)
- Automatic expiration of old transactions
- Deduplication by transaction hash

#### Transaction Types (`transaction.rs`)

- `Transfer`: $BYE token transfers
- `Mint`: Authorized token minting
- `Burn`: Token burning
- `StakeImpact`/`UnstakeImpact`: Validator staking
- `RecordImpact`: Proof-of-Impact transactions
- `MintCarbonCredit`: Carbon credit minting
- `ContractCall`/`ContractDeploy`: Smart contract operations

## Usage

### Creating a Genesis Block

```rust
use byebut_chain_node::{Block, BlockHeader, ConsensusEngine, Validator};
use ed25519_dalek::SigningKey;
use rand::rngs::OsRng;

let mut rng = OsRng {};
let signing_key = SigningKey::generate(&mut rng);

let validator = Validator {
    address: [1u8; 32],
    impact_points: 10000,
    verifying_key: signing_key.verifying_key(),
};

let header = BlockHeader::new(
    [0u8; 32], // Genesis has no parent
    0,
    Utc::now(),
    0,
    validator.address,
    [0u8; 32],
    vec![],
);

let mut block = Block::new(header, vec![], vec![]);
let engine = ConsensusEngine::new(0, 300);
let signed_header = engine.sign_block_header(block.header.clone(), &signing_key)?;
block.header = signed_header;
```

### Validating Blocks

```rust
let engine = ConsensusEngine::new(100, 300);
engine.register_validator(validator);

let result = engine.validate_block(&block, &parent_hash, expected_number)?;
assert!(matches!(result, ValidationResult::Valid));
```

### Using the Mempool

```rust
let mempool = Mempool::default();

mempool.add_transaction(tx)?;
let next_tx = mempool.get_next_transaction()?;
let batch = mempool.get_batch(100);
```

## Testing

Run the test suite:

```bash
cargo test -p byebut-chain-node
```

### Integration Tests

The crate includes comprehensive integration tests:

- `test_genesis_block_creation`: Validates genesis block structure
- `test_three_block_chain_validation`: Tests chain of 3 blocks with PoI
- `test_mempool_integration`: Validates mempool operations
- `test_validator_selection`: Tests weighted validator selection
- `test_invalid_block_rejection`: Ensures invalid blocks are rejected

## Next Steps

This is the foundational crate for ByeBut Chain L1. Future development includes:

1. **P2P Network**: libp2p integration for block propagation
2. **State Storage**: Merkle Patricia Trie + RocksDB
3. **WASM Runtime**: Smart contract execution
4. **RPC Server**: JSON-RPC API for external clients
5. **ESG Engine**: Full GRI/SASB/TCFD/ESRS compliance

## References

- [ByeBut Blockchain L1 Architecture](../../../docs/BYEBUT_BLOCKCHAIN_L1_ARCHITECTURE_2026-10-14.md)
- [Ecosystem Fusion Engine](../../../rust-sidecar/src/modules/ecosystem_fusion_engine.rs)

## License

Copyright © 2026 ByeBut. All rights reserved.
