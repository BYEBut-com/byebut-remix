//! Blockchain L1 Extended API — wires the 17 previously orphaned
//! `modules/blockchain/*` submodules to HTTP under `/api/v1/blockchain-l1`.
//!
//! Mounted in `main.rs` next to `/api/v1/esg-onchain` (same pattern).
//!
//! ## Honesty notes
//!
//! - `hsm_integration`: Ed25519 sign/verify are REAL. Backend PKCS#11 real
//!   (cryptoki) when `BYEBUT_PKCS11_LIB` is set — keys live inside the token;
//!   otherwise software Ed25519 in-process (`"hardware_backed": false`).
//! - `mpc_key_management`: two real paths — legacy Shamir GF(2^255-19)+Ed25519
//!   (single-process reconstruction) AND FROST(Ed25519,SHA-512) RFC 9591
//!   threshold signing where the group secret is NEVER reconstructed
//!   (`/mpc/dkg-frost`, `/mpc/sign-frost/{id}`, `/mpc/verify-frost/{id}`).
//!   FROST uses trusted-dealer DKG + in-process participants — no network
//!   transport. Flagged `"distributed": false`.
//! - `formal_verification`: real static analysis via wasmparser — full module
//!   validation + opcode scan. NOT full formal verification: domain invariants
//!   (balance/supply/owner) aren't WASM-expressible.
//! - `svm_compatibility`: real eBPF execution via solana_rbpf (Solana syscalls not implemented).
//! - `solidity_compiler`: compilation is a local approximation (no solc binary).
//! - `layer2_rollups` fraud/validity proofs are computed locally; challenge
//!   resolution is not wired to a real dispute game.
//! Everything else uses real in-memory/StateDb logic.

use crate::modules::blockchain::{
    abi_codec::{AbiCodec, AbiType, AbiValue},
    atomic_cross_chain_swaps::{AtomicCrossChainSwaps, AtomicSwap},
    block::Block,
    bridge_common::ChainId,
    bug_bounty::{BugBountySystem, Severity, VulnerabilityCategory},
    carbon_marketplace::CarbonMarketplace,
    dht_storage::DhtStorage,
    formal_verification::FormalVerifier,
    hsm_integration::{
        CryptoAlgorithm as HsmAlgorithm, HsmClient, HsmKeyMetadata, KeyPurpose, SecurityLevel,
    },
    impact_dao::{ImpactDao, ProposalType},
    layer1_token_engine::L1TokenEngine,
    layer2_rollups::{L2Transaction, Layer2Rollups, RollupBatch},
    mainnet_genesis::MainnetGenesisBlock,
    mpc_key_management::{CryptoAlgorithm as MpcAlgorithm, MpcKeyManager, MpcKeyMetadata},
    permissionless_validators::{
        PermissionlessValidator, PermissionlessValidators, SlashingType as PvSlashingType,
    },
    solana_bridge::SolanaBridge,
    solidity_compiler::SolidityCompiler,
    spv_verification::{BlockHeader as SpvBlockHeader, MerkleProof as SpvMerkleProof, SpvVerifier},
    staking_contract::StakingContract,
    state_db::StateDb,
    svm_compatibility::{SvmAccount, SvmCompatibilityLayer, SvmTransaction},
    wasm_vm::{ExecutionContext, WasmVmRuntime},
};
use actix_web::{web, HttpResponse, Responder};
use serde::Deserialize;
use std::sync::Arc;
use tokio::sync::Mutex;
use tracing::info;

/// Shared state for the extended L1 surface.
pub struct BlockchainL1State {
    pub abi_codec: Arc<Mutex<AbiCodec>>,
    pub swaps: Arc<Mutex<AtomicCrossChainSwaps>>,
    pub bounty: Arc<BugBountySystem>,
    pub marketplace: Arc<Mutex<CarbonMarketplace>>,
    pub dht: Arc<Mutex<DhtStorage>>,
    pub formal: Arc<FormalVerifier>,
    pub hsm: Arc<Mutex<HsmClient>>,
    pub dao: Arc<Mutex<ImpactDao>>,
    pub rollups: Arc<Mutex<Layer2Rollups>>,
    pub genesis: Arc<MainnetGenesisBlock>,
    pub mpc: Arc<Mutex<MpcKeyManager>>,
    pub validators: Arc<Mutex<PermissionlessValidators>>,
    pub solana_bridge: Arc<Mutex<SolanaBridge>>,
    pub compiler: Arc<SolidityCompiler>,
    pub spv: Arc<Mutex<SpvVerifier>>,
    pub staking: Arc<Mutex<StakingContract>>,
    pub svm: Arc<Mutex<SvmCompatibilityLayer>>,
    pub wasm_vm: Arc<WasmVmRuntime>,
    pub token_engine: Arc<L1TokenEngine>,
    pub state_db: Arc<StateDb>,
}

// ─── Helpers ────────────────────────────────────────────────────────────

fn err_json(e: impl std::fmt::Display) -> HttpResponse {
    HttpResponse::InternalServerError().json(serde_json::json!({
        "error": "internal_error",
        "message": e.to_string(),
    }))
}

fn bad_req(e: impl std::fmt::Display) -> HttpResponse {
    HttpResponse::BadRequest().json(serde_json::json!({
        "error": "bad_request",
        "message": e.to_string(),
    }))
}

fn unhex(s: &str) -> Result<Vec<u8>, String> {
    hex::decode(s.trim_start_matches("0x")).map_err(|e| format!("invalid hex: {}", e))
}

fn hash32_hex(s: &str) -> Result<[u8; 32], String> {
    let b = unhex(s)?;
    let mut arr = [0u8; 32];
    if b.len() != 32 {
        return Err(format!("expected 32 bytes, got {}", b.len()));
    }
    arr.copy_from_slice(&b);
    Ok(arr)
}

fn hex_encode(b: &[u8]) -> String {
    hex::encode(b)
}

// ============================================================================
// ABI CODEC
// ============================================================================

#[derive(Deserialize)]
struct AbiEncodeReq {
    values: Vec<AbiValue>,
}

#[actix_web::post("/abi/encode")]
async fn abi_encode(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<AbiEncodeReq>,
) -> impl Responder {
    let codec = state.abi_codec.lock().await;
    match codec.encode(&req.values) {
        Ok(bytes) => HttpResponse::Ok().json(serde_json::json!({ "data_hex": hex_encode(&bytes) })),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct AbiDecodeReq {
    data_hex: String,
    types: Vec<AbiType>,
}

#[actix_web::post("/abi/decode")]
async fn abi_decode(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<AbiDecodeReq>,
) -> impl Responder {
    let codec = state.abi_codec.lock().await;
    match unhex(&req.data_hex) {
        Ok(data) => match codec.decode(&data, &req.types) {
            Ok(values) => HttpResponse::Ok().json(serde_json::json!({ "values": values })),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct AbiSelectorReq {
    name: String,
    inputs: Vec<AbiType>,
}

#[actix_web::post("/abi/selector")]
async fn abi_selector(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<AbiSelectorReq>,
) -> impl Responder {
    let codec = state.abi_codec.lock().await;
    HttpResponse::Ok().json(serde_json::json!({
        "selector": codec.compute_selector(&req.name, &req.inputs),
    }))
}

#[derive(Deserialize)]
struct AbiEventReq {
    topics_hex: Vec<String>,
    data_hex: String,
}

#[actix_web::post("/abi/event")]
async fn abi_parse_event(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<AbiEventReq>,
) -> impl Responder {
    let codec = state.abi_codec.lock().await;
    let topics: Result<Vec<Vec<u8>>, _> = req.topics_hex.iter().map(|t| unhex(t)).collect();
    let data = match unhex(&req.data_hex) {
        Ok(d) => d,
        Err(e) => return bad_req(e),
    };
    match topics {
        Ok(topics) => match codec.parse_event_log(&topics, &data) {
            Ok(log) => HttpResponse::Ok().json(log),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

// ============================================================================
// ATOMIC CROSS-CHAIN SWAPS (HTLC)
// ============================================================================

#[derive(Deserialize)]
struct InitiateSwapReq {
    initiator: String,
    counterparty: String,
    amount: u64,
    source_chain: ChainId,
    destination_chain: ChainId,
    token_address: Option<String>,
}

#[actix_web::post("/swaps")]
async fn swap_initiate(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<InitiateSwapReq>,
) -> impl Responder {
    let mut swaps = state.swaps.lock().await;
    match swaps.initiate_swap(
        &req.initiator,
        &req.counterparty,
        req.amount,
        req.source_chain,
        req.destination_chain,
        req.token_address.clone(),
    ) {
        Ok(res) => {
            info!(swap_id = %res.swap_id, "Atomic swap initiated via API");
            HttpResponse::Ok().json(res)
        }
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/swaps")]
async fn swap_list(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let swaps = state.swaps.lock().await;
    let all: Vec<&AtomicSwap> = swaps.get_all_swaps();
    HttpResponse::Ok().json(serde_json::json!({
        "count": all.len(),
        "swaps": all,
    }))
}

#[actix_web::get("/swaps/stats")]
async fn swap_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let swaps = state.swaps.lock().await;
    HttpResponse::Ok().json(swaps.get_stats())
}

#[actix_web::get("/swaps/{id}")]
async fn swap_get(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let swaps = state.swaps.lock().await;
    match swaps.get_swap(&path.into_inner()) {
        Some(s) => HttpResponse::Ok().json(s),
        None => HttpResponse::NotFound().json(serde_json::json!({ "error": "swap_not_found" })),
    }
}

#[derive(Deserialize)]
struct ClaimSwapReq {
    hash_preimage_hex: String,
}

#[actix_web::post("/swaps/{id}/claim")]
async fn swap_claim(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<ClaimSwapReq>,
) -> impl Responder {
    let mut swaps = state.swaps.lock().await;
    match hash32_hex(&req.hash_preimage_hex) {
        Ok(preimage) => match swaps.claim_swap(&path.into_inner(), preimage) {
            Ok(res) => HttpResponse::Ok().json(res),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/swaps/{id}/refund")]
async fn swap_refund(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut swaps = state.swaps.lock().await;
    match swaps.refund_swap(&path.into_inner()) {
        Ok(res) => HttpResponse::Ok().json(res),
        Err(e) => bad_req(e),
    }
}

// ============================================================================
// CARBON MARKETPLACE
// ============================================================================

#[derive(Deserialize)]
struct OrderReq {
    credit_id: String,
    amount_tonnes: f64,
    price_per_tonne: f64,
    maker_address: String,
    expires_at: Option<i64>,
}

#[actix_web::post("/marketplace/bids")]
async fn marketplace_bid(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<OrderReq>,
) -> impl Responder {
    let mut m = state.marketplace.lock().await;
    match m.create_bid(
        req.credit_id.clone(),
        req.amount_tonnes,
        req.price_per_tonne,
        req.maker_address.clone(),
        req.expires_at,
    ) {
        Ok(order) => HttpResponse::Ok().json(order),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/marketplace/asks")]
async fn marketplace_ask(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<OrderReq>,
) -> impl Responder {
    let mut m = state.marketplace.lock().await;
    match m.create_ask(
        req.credit_id.clone(),
        req.amount_tonnes,
        req.price_per_tonne,
        req.maker_address.clone(),
        req.expires_at,
    ) {
        Ok(order) => HttpResponse::Ok().json(order),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct CancelOrderReq {
    maker_address: String,
}

#[actix_web::post("/marketplace/orders/{id}/cancel")]
async fn marketplace_cancel(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<CancelOrderReq>,
) -> impl Responder {
    let mut m = state.marketplace.lock().await;
    match m.cancel_order(&path.into_inner(), &req.maker_address) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "cancelled": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/marketplace/orders")]
async fn marketplace_orders(
    state: web::Data<Arc<BlockchainL1State>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let m = state.marketplace.lock().await;
    if let Some(addr) = query.get("maker") {
        let orders = m.get_orders_by_address(addr);
        HttpResponse::Ok().json(serde_json::json!({ "count": orders.len(), "orders": orders }))
    } else {
        HttpResponse::BadRequest().json(serde_json::json!({ "error": "missing_query_param", "message": "?maker=<address> required" }))
    }
}

#[actix_web::get("/marketplace/trades")]
async fn marketplace_trades(
    state: web::Data<Arc<BlockchainL1State>>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> impl Responder {
    let m = state.marketplace.lock().await;
    if let Some(addr) = query.get("address") {
        HttpResponse::Ok().json(serde_json::json!({ "trades": m.get_trades_by_address(addr) }))
    } else {
        HttpResponse::Ok().json(serde_json::json!({ "trades": m.get_trades() }))
    }
}

// ============================================================================
// DHT STORAGE
// ============================================================================

#[derive(Deserialize)]
struct DhtPutReq {
    data_hex: String,
}

#[actix_web::post("/dht/put")]
async fn dht_put(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<DhtPutReq>,
) -> impl Responder {
    let mut dht = state.dht.lock().await;
    match unhex(&req.data_hex) {
        Ok(data) => match dht.put(data) {
            Ok(res) => HttpResponse::Ok().json(res),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/dht/get/{cid}")]
async fn dht_get(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut dht = state.dht.lock().await;
    match dht.get(&path.into_inner()) {
        Ok(res) => HttpResponse::Ok().json(res),
        Err(e) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "dht_error",
            "message": e.to_string(),
        })),
    }
}

#[actix_web::get("/dht/stats")]
async fn dht_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let dht = state.dht.lock().await;
    HttpResponse::Ok().json(dht.get_stats())
}

// ============================================================================
// IMPACT DAO
// ============================================================================

#[derive(Deserialize)]
struct DaoMemberReq {
    address: String,
    impact_score: f64,
}

#[actix_web::post("/dao/members")]
async fn dao_register_member(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<DaoMemberReq>,
) -> impl Responder {
    let mut dao = state.dao.lock().await;
    dao.register_member(req.address.clone(), req.impact_score);
    HttpResponse::Ok().json(serde_json::json!({ "registered": true, "address": req.address }))
}

#[derive(Deserialize)]
struct DaoProposalReq {
    proposal_type: ProposalType,
    title: String,
    description: String,
    proposer_address: String,
    voting_duration_hours: u64,
    quorum_requirement: f64,
}

#[actix_web::post("/dao/proposals")]
async fn dao_create_proposal(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<DaoProposalReq>,
) -> impl Responder {
    let mut dao = state.dao.lock().await;
    match dao.create_proposal(
        req.proposal_type.clone(),
        req.title.clone(),
        req.description.clone(),
        req.proposer_address.clone(),
        req.voting_duration_hours,
        req.quorum_requirement,
    ) {
        Ok(p) => HttpResponse::Ok().json(p),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct DaoVoteReq {
    voter_address: String,
    vote: bool,
}

#[actix_web::post("/dao/proposals/{id}/vote")]
async fn dao_vote(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<DaoVoteReq>,
) -> impl Responder {
    let mut dao = state.dao.lock().await;
    match dao.cast_vote(&path.into_inner(), &req.voter_address, req.vote) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "voted": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/dao/proposals/{id}/execute")]
async fn dao_execute(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut dao = state.dao.lock().await;
    match dao.execute_proposal(&path.into_inner()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "executed": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/dao/proposals/{id}/finalize")]
async fn dao_finalize(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut dao = state.dao.lock().await;
    match dao.finalize_proposal(&path.into_inner()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "finalized": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/dao/proposals/active")]
async fn dao_active_proposals(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let dao = state.dao.lock().await;
    let proposals = dao.get_active_proposals();
    HttpResponse::Ok().json(serde_json::json!({
        "count": proposals.len(),
        "proposals": proposals,
    }))
}

#[actix_web::get("/dao/proposals/{id}/votes")]
async fn dao_proposal_votes(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let dao = state.dao.lock().await;
    match dao.get_votes(&path.into_inner()) {
        Some(votes) => HttpResponse::Ok().json(serde_json::json!({
            "count": votes.len(),
            "votes": votes,
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({ "error": "proposal_not_found" })),
    }
}

// ============================================================================
// LAYER 2 ROLLUPS
// ============================================================================

#[derive(Deserialize)]
struct RollupTxReq {
    from: String,
    to: String,
    amount: u64,
    nonce: u64,
    data_hex: String,
}

#[actix_web::post("/rollups/tx")]
async fn rollup_create_tx(
    _state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<RollupTxReq>,
) -> impl Responder {
    match unhex(&req.data_hex) {
        Ok(data) => {
            let tx = Layer2Rollups::create_l2_transaction(
                &req.from, &req.to, req.amount, req.nonce, data,
            );
            HttpResponse::Ok().json(tx)
        }
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct RollupBatchReq {
    transactions: Vec<L2Transaction>,
    prev_state_root_hex: String,
}

#[actix_web::post("/rollups/batches")]
async fn rollup_submit_batch(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<RollupBatchReq>,
) -> impl Responder {
    let mut r = state.rollups.lock().await;
    match hash32_hex(&req.prev_state_root_hex) {
        Ok(root) => match r.submit_batch(req.transactions.clone(), root) {
            Ok(res) => HttpResponse::Ok().json(res),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/rollups/batches/{id}/commit")]
async fn rollup_commit(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut r = state.rollups.lock().await;
    match r.commit_batch(&path.into_inner()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "committed": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/rollups/batches/{id}/finalize")]
async fn rollup_finalize(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut r = state.rollups.lock().await;
    match r.finalize_batch(&path.into_inner()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "finalized": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/rollups/batches")]
async fn rollup_list_batches(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let r = state.rollups.lock().await;
    let batches: Vec<&RollupBatch> = r.get_all_batches();
    HttpResponse::Ok().json(serde_json::json!({
        "count": batches.len(),
        "batches": batches,
    }))
}

#[actix_web::get("/rollups/stats")]
async fn rollup_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let r = state.rollups.lock().await;
    HttpResponse::Ok().json(r.get_stats())
}

// ============================================================================
// PERMISSIONLESS VALIDATORS
// ============================================================================

#[derive(Deserialize)]
struct RegisterValidatorReq {
    address: String,
    stake_amount: u64,
    public_key_hex: String,
}

#[actix_web::post("/validators/register")]
async fn validator_register(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<RegisterValidatorReq>,
) -> impl Responder {
    let mut v = state.validators.lock().await;
    match unhex(&req.public_key_hex) {
        Ok(pk) => match v.register_validator(&req.address, req.stake_amount, pk) {
            Ok(res) => HttpResponse::Ok().json(res),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/validators/{id}/unbond")]
async fn validator_unbond(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut v = state.validators.lock().await;
    match v.unbond_validator(&path.into_inner()) {
        Ok(res) => HttpResponse::Ok().json(res),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct SlashValidatorReq {
    slashing_type: PvSlashingType,
    reporter: String,
    evidence_hex: String,
}

#[actix_web::post("/validators/{id}/slash")]
async fn validator_slash(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<SlashValidatorReq>,
) -> impl Responder {
    let mut v = state.validators.lock().await;
    match unhex(&req.evidence_hex) {
        Ok(evidence) => match v.slash_validator(
            &path.into_inner(),
            req.slashing_type,
            &req.reporter,
            evidence,
        ) {
            Ok(res) => HttpResponse::Ok().json(res),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/validators")]
async fn validator_list(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let v = state.validators.lock().await;
    let all: Vec<&PermissionlessValidator> = v.get_all_validators();
    HttpResponse::Ok().json(serde_json::json!({
        "count": all.len(),
        "validators": all,
    }))
}

#[actix_web::get("/validators/stats")]
async fn validator_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let v = state.validators.lock().await;
    HttpResponse::Ok().json(v.get_stats())
}

// ============================================================================
// SOLANA BRIDGE
// ============================================================================

#[derive(Deserialize)]
struct BridgeTransferReq {
    sender: String,
    recipient: String,
    amount: u64,
}

#[actix_web::post("/bridge/solana/lock")]
async fn solana_lock(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<BridgeTransferReq>,
) -> impl Responder {
    let mut b = state.solana_bridge.lock().await;
    match b.lock(&req.sender, &req.recipient, req.amount) {
        Ok(res) => HttpResponse::Ok().json(res),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/bridge/solana/unlock")]
async fn solana_unlock(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<BridgeTransferReq>,
) -> impl Responder {
    let mut b = state.solana_bridge.lock().await;
    match b.unlock(&req.sender, &req.recipient, req.amount) {
        Ok(res) => HttpResponse::Ok().json(res),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/bridge/solana/mint/{tx_id}")]
async fn solana_mint(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut b = state.solana_bridge.lock().await;
    match b.mint(&path.into_inner()) {
        Ok(res) => HttpResponse::Ok().json(res),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/bridge/solana/burn/{tx_id}")]
async fn solana_burn(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut b = state.solana_bridge.lock().await;
    match b.burn(&path.into_inner()) {
        Ok(res) => HttpResponse::Ok().json(res),
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/bridge/solana/pending")]
async fn solana_pending(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let b = state.solana_bridge.lock().await;
    match b.get_pending_transactions() {
        Ok(txs) => {
            HttpResponse::Ok().json(serde_json::json!({
                "count": txs.len(),
                "transactions": txs,
                "simulated": true,
                "note": "Bridge simulado — los tx hashes no corresponden a transacciones on-chain reales",
            }))
        }
        Err(e) => err_json(e),
    }
}

#[actix_web::get("/bridge/solana/stats")]
async fn solana_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let b = state.solana_bridge.lock().await;
    let stats = b.stats().clone();
    HttpResponse::Ok().json(serde_json::json!({
        "stats": stats,
        "simulated": true,
        "note": "Bridge simulado — las estadísticas reflejan operaciones locales sin efecto on-chain",
    }))
}

#[actix_web::post("/bridge/solana/pause")]
async fn solana_pause(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let mut b = state.solana_bridge.lock().await;
    b.pause();
    HttpResponse::Ok().json(serde_json::json!({ "paused": true }))
}

#[actix_web::post("/bridge/solana/resume")]
async fn solana_resume(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let mut b = state.solana_bridge.lock().await;
    b.resume();
    HttpResponse::Ok().json(serde_json::json!({ "paused": false }))
}

// ============================================================================
// STAKING CONTRACT
// ============================================================================

#[derive(Deserialize)]
struct StakeReq {
    staker_address: String,
    amount_bye: f64,
    impact_score: f64,
}

#[actix_web::post("/staking/stake")]
async fn staking_stake(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<StakeReq>,
) -> impl Responder {
    let mut s = state.staking.lock().await;
    match s.stake(req.staker_address.clone(), req.amount_bye, req.impact_score) {
        Ok(position) => HttpResponse::Ok().json(position),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/staking/unstake/{stake_id}")]
async fn staking_unstake(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut s = state.staking.lock().await;
    match s.unstake(&path.into_inner()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "unstaking": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/staking/withdraw/{stake_id}")]
async fn staking_withdraw(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let mut s = state.staking.lock().await;
    match s.withdraw(&path.into_inner()) {
        Ok(amount) => HttpResponse::Ok().json(serde_json::json!({ "withdrawn_bye": amount })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/staking/total")]
async fn staking_total(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let s = state.staking.lock().await;
    HttpResponse::Ok().json(serde_json::json!({ "total_staked_bye": s.get_total_staked() }))
}

#[actix_web::get("/staking/apy/{impact_score}")]
async fn staking_apy(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<f64>,
) -> impl Responder {
    let s = state.staking.lock().await;
    let impact_score = path.into_inner();
    HttpResponse::Ok().json(serde_json::json!({
        "impact_score": impact_score,
        "effective_apy_pct": s.calculate_effective_apy(impact_score),
    }))
}

#[actix_web::get("/staking/{address}")]
async fn staking_by_address(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let s = state.staking.lock().await;
    let stakes = s.get_stakes_by_address(&path.into_inner());
    HttpResponse::Ok().json(serde_json::json!({
        "count": stakes.len(),
        "stakes": stakes,
    }))
}

// ============================================================================
// BUG BOUNTY
// ============================================================================

#[derive(Deserialize)]
struct BountyReportReq {
    researcher_id: String,
    title: String,
    description: String,
    severity: Severity,
    category: VulnerabilityCategory,
    affected_component: String,
    reproduction_steps: Vec<String>,
    poc: Option<String>,
    expected_impact: String,
}

#[actix_web::post("/bounty/report")]
async fn bounty_report(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<BountyReportReq>,
) -> impl Responder {
    match state.bounty.report_vulnerability(
        req.researcher_id.clone(),
        req.title.clone(),
        req.description.clone(),
        req.severity,
        req.category.clone(),
        req.affected_component.clone(),
        req.reproduction_steps.clone(),
        req.poc.clone(),
        req.expected_impact.clone(),
    ) {
        Ok(report_id) => HttpResponse::Ok().json(serde_json::json!({ "report_id": report_id })),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct BountyValidateReq {
    security_notes: String,
}

#[actix_web::post("/bounty/{id}/validate")]
async fn bounty_validate(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<BountyValidateReq>,
) -> impl Responder {
    match state
        .bounty
        .validate_vulnerability(&path.into_inner(), req.security_notes.clone())
    {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "validated": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/bounty/{id}")]
async fn bounty_get(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    match state.bounty.get_report(&path.into_inner()) {
        Some(report) => HttpResponse::Ok().json(report),
        None => HttpResponse::NotFound().json(serde_json::json!({ "error": "report_not_found" })),
    }
}

#[actix_web::get("/bounty/stats")]
async fn bounty_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    HttpResponse::Ok().json(state.bounty.get_vulnerability_stats())
}

#[actix_web::get("/bounty/reports")]
async fn bounty_reports(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let reports = state.bounty.get_all_reports();
    HttpResponse::Ok().json(serde_json::json!({
        "count": reports.len(),
        "reports": reports,
    }))
}

// ============================================================================
// HSM (local software Ed25519 backend — real signatures, no hardware)
// ============================================================================

#[actix_web::post("/hsm/connect")]
async fn hsm_connect(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let mut hsm = state.hsm.lock().await;
    match hsm.connect().await {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "connected": true })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/hsm/disconnect")]
async fn hsm_disconnect(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let mut hsm = state.hsm.lock().await;
    match hsm.disconnect().await {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "connected": false })),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct HsmKeyReq {
    algorithm: HsmAlgorithm,
    label: String,
    purpose: KeyPurpose,
    security_level: SecurityLevel,
}

#[actix_web::post("/hsm/keys")]
async fn hsm_generate_key(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<HsmKeyReq>,
) -> impl Responder {
    let mut hsm = state.hsm.lock().await;
    let stats = hsm.get_stats();
    match hsm.generate_key(req.algorithm, req.label.clone(), req.purpose, req.security_level).await {
        Ok(res) => HttpResponse::Ok().json(serde_json::json!({
            "result": res,
            "hardware_backed": stats.hardware_backed,
            "backend": stats.backend,
            "token_label": stats.token_label,
            "note": if stats.hardware_backed {
                "Key generated inside a real PKCS#11 token — private key never leaves the device."
            } else {
                "Software backend: real Ed25519 in-process, NOT hardware-backed. Only Ed25519 is supported."
            },
        })),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct HsmSignReq {
    message_hex: String,
}

#[actix_web::post("/hsm/sign/{key_id}")]
async fn hsm_sign(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<HsmSignReq>,
) -> impl Responder {
    let hsm = state.hsm.lock().await;
    let stats = hsm.get_stats();
    match unhex(&req.message_hex) {
        Ok(msg) => match hsm.sign(&path.into_inner(), &msg).await {
            Ok(res) => HttpResponse::Ok().json(serde_json::json!({
                "result": res,
                "hardware_backed": stats.hardware_backed,
                "backend": stats.backend,
            })),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct HsmVerifyReq {
    message_hex: String,
    signature_hex: String,
}

#[actix_web::post("/hsm/verify/{key_id}")]
async fn hsm_verify(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<HsmVerifyReq>,
) -> impl Responder {
    let hsm = state.hsm.lock().await;
    let msg = match unhex(&req.message_hex) {
        Ok(m) => m,
        Err(e) => return bad_req(e),
    };
    let sig = match unhex(&req.signature_hex) {
        Ok(s) => s,
        Err(e) => return bad_req(e),
    };
    match hsm.verify(&path.into_inner(), &msg, &sig).await {
        Ok(res) => {
            let stats = hsm.get_stats();
            HttpResponse::Ok().json(serde_json::json!({
                "result": res,
                "hardware_backed": stats.hardware_backed,
                "backend": stats.backend,
            }))
        }
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/hsm/keys")]
async fn hsm_list_keys(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let hsm = state.hsm.lock().await;
    let keys: Vec<HsmKeyMetadata> = hsm.list_keys();
    HttpResponse::Ok().json(serde_json::json!({ "count": keys.len(), "keys": keys }))
}

#[actix_web::get("/hsm/stats")]
async fn hsm_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let hsm = state.hsm.lock().await;
    HttpResponse::Ok().json(hsm.get_stats())
}

// ============================================================================
// MPC KEY MANAGEMENT (real Shamir GF(p) + Ed25519, single-process — see module docs)
// ============================================================================

#[derive(Deserialize)]
struct MpcDkgReq {
    algorithm: MpcAlgorithm,
    node_ids: Vec<String>,
}

#[actix_web::post("/mpc/dkg")]
async fn mpc_dkg(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<MpcDkgReq>,
) -> impl Responder {
    let mut mpc = state.mpc.lock().await;
    match mpc.execute_dkg(req.algorithm, req.node_ids.clone()).await {
        Ok(res) => HttpResponse::Ok().json(serde_json::json!({
            "result": res,
            "distributed": false,
            "note": "Real Shamir secret sharing over GF(2^255-19) and real Ed25519 signatures, but reconstruction happens in a single process — not a distributed MPC protocol.",
        })),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct MpcSignReq {
    message_hex: String,
    participating_shards: Vec<String>,
}

#[actix_web::post("/mpc/sign/{key_id}")]
async fn mpc_sign(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<MpcSignReq>,
) -> impl Responder {
    let mpc = state.mpc.lock().await;
    match unhex(&req.message_hex) {
        Ok(msg) => match mpc
            .threshold_sign(&path.into_inner(), &msg, req.participating_shards.clone())
            .await
        {
            Ok(res) => HttpResponse::Ok().json(serde_json::json!({
                "result": res,
                "distributed": false,
            })),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/mpc/keys")]
async fn mpc_list_keys(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let mpc = state.mpc.lock().await;
    let keys: Vec<MpcKeyMetadata> = mpc.list_keys();
    HttpResponse::Ok().json(serde_json::json!({ "count": keys.len(), "keys": keys }))
}

#[actix_web::get("/mpc/stats")]
async fn mpc_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let mpc = state.mpc.lock().await;
    HttpResponse::Ok().json(mpc.get_stats())
}

// ============================================================================
// MPC FROST — threshold Schnorr real (RFC 9591), secret never reconstructed.
// Participants run in-process; no network transport — see module docs.
// ============================================================================

#[derive(Deserialize)]
struct MpcFrostSignReq {
    message_hex: String,
    /// node_ids de los participantes (>= threshold)
    participants: Vec<String>,
}

#[actix_web::post("/mpc/dkg-frost")]
async fn mpc_dkg_frost(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<MpcDkgReq>,
) -> impl Responder {
    let mut mpc = state.mpc.lock().await;
    match mpc.execute_dkg_frost(req.algorithm, req.node_ids.clone()).await {
        Ok(res) => HttpResponse::Ok().json(serde_json::json!({
            "result": res,
            "protocol": "FROST(Ed25519, SHA-512)",
            "distributed": false,
            "note": "Real FROST threshold signing (RFC 9591) with trusted-dealer DKG. The group secret is NEVER reconstructed — signatures are aggregated Schnorr shares. Participants are simulated in-process: no network transport or decentralized DKG.",
        })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/mpc/sign-frost/{key_id}")]
async fn mpc_sign_frost(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<MpcFrostSignReq>,
) -> impl Responder {
    let mpc = state.mpc.lock().await;
    match unhex(&req.message_hex) {
        Ok(msg) => match mpc.frost_threshold_sign(&path.into_inner(), &msg, &req.participants).await {
            Ok(res) => HttpResponse::Ok().json(serde_json::json!({
                "result": res,
                "protocol": "FROST(Ed25519, SHA-512)",
                "distributed": false,
                "note": "Real 2-round FROST signing; group secret never reconstructed. Ed25519-compatible 64-byte signature.",
            })),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct MpcFrostVerifyReq {
    message_hex: String,
    signature_hex: String,
}

#[actix_web::post("/mpc/verify-frost/{key_id}")]
async fn mpc_verify_frost(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
    req: web::Json<MpcFrostVerifyReq>,
) -> impl Responder {
    let mpc = state.mpc.lock().await;
    let msg = match unhex(&req.message_hex) {
        Ok(m) => m,
        Err(e) => return bad_req(e),
    };
    let sig = match unhex(&req.signature_hex) {
        Ok(s) => s,
        Err(e) => return bad_req(e),
    };
    match mpc.frost_verify(&path.into_inner(), &msg, &sig) {
        Ok(valid) => HttpResponse::Ok().json(serde_json::json!({
            "valid": valid,
            "protocol": "FROST(Ed25519, SHA-512)",
        })),
        Err(e) => bad_req(e),
    }
}

// ============================================================================
// FORMAL VERIFICATION
// ============================================================================

#[derive(Deserialize)]
struct FormalVerifyReq {
    wasm_hex: String,
}

#[actix_web::post("/formal/verify")]
async fn formal_verify(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<FormalVerifyReq>,
) -> impl Responder {
    match unhex(&req.wasm_hex) {
        Ok(wasm) => match state.formal.verify_contract(&wasm) {
            Ok(results) => {
                let stats = state.formal.get_stats(&results);
                HttpResponse::Ok().json(serde_json::json!({
                    "results": results,
                    "stats": stats,
                    "simulated": false,
                    "note": "Real static analysis via wasmparser (full module validation, opcode scan, memory bounds). NOT full formal verification — domain invariants (balance/supply/owner) are not WASM-expressible.",
                }))
            }
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/formal/verify-types")]
async fn formal_verify_types(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<FormalVerifyReq>,
) -> impl Responder {
    match unhex(&req.wasm_hex) {
        Ok(wasm) => match state.formal.verify_types(&wasm) {
            Ok(res) => HttpResponse::Ok().json(res),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

// ============================================================================
// SOLIDITY COMPILER (real solc — binary or solc-js via Node; errors if unavailable)
// ============================================================================

#[derive(Deserialize)]
struct SolidityCompileReq {
    source_code: String,
}

#[actix_web::post("/solidity/compile")]
async fn solidity_compile(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<SolidityCompileReq>,
) -> impl Responder {
    match state.compiler.compile(&req.source_code) {
        Ok(res) => HttpResponse::Ok().json(serde_json::json!({
            "result": res,
            "simulated": false,
            "note": "Real solc compilation (bytecode + ABI from solc standard-json)",
        })),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct GasEstimateReq {
    function_name: String,
    input_data_hex: String,
}

#[actix_web::post("/solidity/gas")]
async fn solidity_gas(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<GasEstimateReq>,
) -> impl Responder {
    match unhex(&req.input_data_hex) {
        Ok(data) => match state
            .compiler
            .estimate_function_gas(&req.function_name, &data)
        {
            Ok(res) => HttpResponse::Ok().json(res),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

// ============================================================================
// SPV VERIFICATION
// ============================================================================

#[actix_web::post("/spv/verify-proof")]
async fn spv_verify_proof(
    state: web::Data<Arc<BlockchainL1State>>,
    proof: web::Json<SpvMerkleProof>,
) -> impl Responder {
    let spv = state.spv.lock().await;
    HttpResponse::Ok().json(serde_json::json!({
        "valid": spv.verify_merkle_proof(&proof.into_inner()),
    }))
}

#[derive(Deserialize)]
struct SpvHeaderReq {
    header: SpvBlockHeader,
    parent_header: Option<SpvBlockHeader>,
}

#[actix_web::post("/spv/verify-header")]
async fn spv_verify_header(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<SpvHeaderReq>,
) -> impl Responder {
    let spv = state.spv.lock().await;
    match spv.verify_block_header(&req.header, req.parent_header.as_ref()) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({ "valid": true })),
        Err(e) => HttpResponse::Ok().json(serde_json::json!({
            "valid": false,
            "error": e.to_string(),
        })),
    }
}

#[derive(Deserialize)]
struct SpvTxReq {
    chain_id: ChainId,
    tx_hash_hex: String,
    proof: SpvMerkleProof,
    header: SpvBlockHeader,
    current_block_height: u64,
}

#[actix_web::post("/spv/verify-tx")]
async fn spv_verify_tx(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<SpvTxReq>,
) -> impl Responder {
    let spv = state.spv.lock().await;
    match hash32_hex(&req.tx_hash_hex) {
        Ok(tx_hash) => match spv.verify_transaction_spv(
            req.chain_id,
            tx_hash,
            &req.proof,
            &req.header,
            req.current_block_height,
        ) {
            Ok(res) => HttpResponse::Ok().json(res),
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/spv/proof/{tx_hash}/{merkle_root}")]
async fn spv_generate_proof(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<(String, String)>,
) -> impl Responder {
    let (tx_hash, merkle_root) = path.into_inner();
    let spv = state.spv.lock().await;
    match (hash32_hex(&tx_hash), hash32_hex(&merkle_root)) {
        (Ok(t), Ok(m)) => HttpResponse::Ok().json(spv.generate_merkle_proof(t, m)),
        (Err(e), _) | (_, Err(e)) => bad_req(e),
    }
}

#[actix_web::get("/spv/cache-stats")]
async fn spv_cache_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let spv = state.spv.lock().await;
    HttpResponse::Ok().json(spv.get_cache_stats())
}

// ============================================================================
// SVM COMPATIBILITY (simulated execution)
// ============================================================================

#[actix_web::post("/svm/execute")]
async fn svm_execute(
    state: web::Data<Arc<BlockchainL1State>>,
    tx: web::Json<SvmTransaction>,
) -> impl Responder {
    let svm = state.svm.lock().await;
    match svm.execute_transaction(tx.into_inner()) {
        Ok(res) => HttpResponse::Ok().json(serde_json::json!({
            "result": res,
            "simulated": false,
            "note": "Real eBPF execution via solana_rbpf (same VM as Solana runtime). Solana syscalls (sol_log_, sol_memcpy_) NOT implemented — programs calling them fail explicitly.",
        })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::post("/svm/simulate")]
async fn svm_simulate(
    state: web::Data<Arc<BlockchainL1State>>,
    tx: web::Json<SvmTransaction>,
) -> impl Responder {
    let svm = state.svm.lock().await;
    match svm.simulate_transaction(tx.into_inner()) {
        Ok(res) => HttpResponse::Ok().json(serde_json::json!({
            "result": res,
            "simulated": false,
        })),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct SvmDeployReq {
    bytecode_hex: String,
}

#[actix_web::post("/svm/programs")]
async fn svm_deploy(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<SvmDeployReq>,
) -> impl Responder {
    let mut svm = state.svm.lock().await;
    match unhex(&req.bytecode_hex) {
        Ok(bytecode) => match svm.deploy_program(bytecode) {
            Ok(program_id) => {
                HttpResponse::Ok().json(serde_json::json!({ "program_id": program_id }))
            }
            Err(e) => bad_req(e),
        },
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/svm/accounts")]
async fn svm_accounts(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let svm = state.svm.lock().await;
    let accounts: Vec<SvmAccount> = svm.list_accounts();
    HttpResponse::Ok().json(serde_json::json!({
        "count": accounts.len(),
        "accounts": accounts,
    }))
}

#[actix_web::get("/svm/stats")]
async fn svm_stats(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    let svm = state.svm.lock().await;
    HttpResponse::Ok().json(svm.get_stats())
}

// ============================================================================
// MAINNET GENESIS
// ============================================================================

#[actix_web::get("/genesis/generate")]
async fn genesis_generate(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    match state.genesis.generate() {
        Ok(block) => HttpResponse::Ok().json(serde_json::json!({
            "genesis_block": block,
            "expected_hash": state.genesis.expected_hash(),
        })),
        Err(e) => err_json(e),
    }
}

#[actix_web::get("/genesis/expected-hash")]
async fn genesis_expected_hash(state: web::Data<Arc<BlockchainL1State>>) -> impl Responder {
    HttpResponse::Ok().json(serde_json::json!({
        "expected_hash": state.genesis.expected_hash(),
        "chain_id": crate::modules::blockchain::mainnet_genesis::MAINNET_CHAIN_ID,
    }))
}

#[derive(Deserialize)]
struct GenesisVerifyReq {
    block: Block,
}

#[actix_web::post("/genesis/verify")]
async fn genesis_verify(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<GenesisVerifyReq>,
) -> impl Responder {
    match state.genesis.verify_genesis(&req.block) {
        Ok(valid) => HttpResponse::Ok().json(serde_json::json!({ "valid": valid })),
        Err(e) => bad_req(e),
    }
}

// ============================================================================
// ROUTER CONFIGURATION
// ============================================================================

/// Register all extended L1 routes. Mounted under `/api/v1/blockchain-l1`.
// ============================================================================
// WASM VM (real wasmi execution, bytecode + storage persisted in StateDb)
// ============================================================================

#[derive(Deserialize)]
struct WasmDeployReq {
    /// Contract address as hex (with or without 0x)
    address_hex: String,
    /// Compiled WASM bytecode as hex
    wasm_hex: String,
}

#[actix_web::post("/wasm/deploy")]
async fn wasm_deploy(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<WasmDeployReq>,
) -> impl Responder {
    let address = match unhex(&req.address_hex) {
        Ok(a) => a,
        Err(e) => return bad_req(e),
    };
    let wasm = match unhex(&req.wasm_hex) {
        Ok(w) => w,
        Err(e) => return bad_req(e),
    };
    match state.wasm_vm.deploy(address.clone(), &wasm).await {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({
            "deployed": true,
            "address": req.address_hex,
            "wasm_size": wasm.len(),
            "persisted": state.wasm_vm.has_state_db(),
        })),
        Err(e) => bad_req(e),
    }
}

#[derive(Deserialize)]
struct WasmExecuteReq {
    address_hex: String,
    method: String,
    #[serde(default)]
    args: Vec<serde_json::Value>,
    #[serde(default)]
    gas: Option<u64>,
    #[serde(default)]
    caller_hex: Option<String>,
}

#[actix_web::post("/wasm/execute")]
async fn wasm_execute(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<WasmExecuteReq>,
) -> impl Responder {
    let address = match unhex(&req.address_hex) {
        Ok(a) => a,
        Err(e) => return bad_req(e),
    };
    let caller = match req.caller_hex.as_deref().map(unhex).transpose() {
        Ok(c) => c.unwrap_or_default(),
        Err(e) => return bad_req(e),
    };
    let ctx = ExecutionContext {
        block_number: 0,
        block_timestamp: chrono::Utc::now().timestamp() as u64,
        caller,
        contract_address: address.clone(),
        gas_remaining: req.gas.unwrap_or(10_000_000),
    };
    match state.wasm_vm.execute(address.clone(), &req.method, req.args.clone(), ctx).await {
        Ok(res) => HttpResponse::Ok().json(serde_json::json!({
            "success": res.success,
            "return_value_hex": hex_encode(&res.return_value),
            "gas_consumed": res.gas_consumed,
            "state_changes": res.state_changes.iter()
                .map(|(k, v)| (hex_encode(k), hex_encode(v)))
                .collect::<std::collections::HashMap<String, String>>(),
            "error": res.error,
            "simulated": false,
            "note": "Real WASM execution via wasmi — bytecode compiled+instantiated, fuel metering real",
        })),
        Err(e) => bad_req(e),
    }
}

#[actix_web::get("/wasm/state/{address_hex}")]
async fn wasm_state(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let address = match unhex(&path) {
        Ok(a) => a,
        Err(e) => return bad_req(e),
    };
    match state.wasm_vm.get_state(&address).await {
        Some(s) => HttpResponse::Ok().json(serde_json::json!({
            "address": path.into_inner(),
            "balance": s.balance.to_string(),
            "storage_entries": s.storage.len(),
        })),
        None => HttpResponse::NotFound().json(serde_json::json!({"error": "contract_not_found"})),
    }
}

/// GET /v1/blockchain-l1/vai — Value Anchor Index (Pilar 4: Anti-Frinkcoin)
///
/// v2 (2026-12-14): proxy al motor medido en rust-prediction-sidecar :8087
/// (`GET /api/v1/predictions/vai`). El cálculo legacy por env vars
/// (`value_anchor_index.rs`) queda como referencia histórica — una sola
/// fuente de verdad evita dos VAI divergentes. Si :8087 no responde,
/// 503 honesto — nunca números de calibración disfrazados de medición.
#[actix_web::get("/vai")]
pub async fn get_value_anchor_index() -> impl Responder {
    let base = std::env::var("RUST_PREDICTION_SIDECAR_URL")
        .or_else(|_| std::env::var("PREDICTION_SIDECAR_URL"))
        .unwrap_or_else(|_| "http://127.0.0.1:8087".to_string());

    let client = match reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return HttpResponse::ServiceUnavailable().json(serde_json::json!({
                "error": "vai_engine_unavailable",
                "message": format!("http client init failed: {}", e),
            }));
        }
    };

    let mut req = client.get(format!("{}/api/v1/predictions/vai", base.trim_end_matches('/')));
    if let Ok(key) = std::env::var("SIDECAR_API_KEY") {
        if !key.is_empty() {
            req = req.header("x-sidecar-key", key);
        }
    }
    let req = rust_shared_modules::sidecar_auth::sign_reqwest(
        req,
        "GET",
        "/api/v1/predictions/vai",
    );

    match req.send().await {
        Ok(resp) => {
            let status = resp.status();
            match resp.json::<serde_json::Value>().await {
                Ok(body) if status.is_success() => HttpResponse::Ok().json(body),
                Ok(body) => HttpResponse::build(
                    actix_web::http::StatusCode::from_u16(status.as_u16())
                        .unwrap_or(actix_web::http::StatusCode::BAD_GATEWAY),
                )
                .json(body),
                Err(e) => HttpResponse::BadGateway().json(serde_json::json!({
                    "error": "vai_upstream_bad_response",
                    "message": e.to_string(),
                })),
            }
        }
        Err(e) => HttpResponse::ServiceUnavailable().json(serde_json::json!({
            "error": "vai_engine_unavailable",
            "message": format!("prediction sidecar unreachable: {}", e),
            "upstream": base,
        })),
    }
}

// ============================================================================
// ATTESTATIONS (generic verifiable anchors)
// ============================================================================
// POST /anchor {kind, ref_id, payload} → persists {kind, ref_id, sha256} in
// StateDb.attestations. Idempotent on payload hash. Kinds in use:
// esg_certificate, esg_report, factcheck_report, diploma, carbon_nft.
// Chain is single-node: this is a verifiable private ledger, not a
// decentralized network — responses say so via "finality": "local".

#[derive(Deserialize)]
struct AnchorCreateReq {
    kind: String,
    ref_id: String,
    payload: serde_json::Value,
}

fn attestation_json(
    rec: &crate::modules::blockchain::state_db::AttestationRecord,
) -> serde_json::Value {
    serde_json::json!({
        "anchor_id": rec.anchor_id,
        "kind": rec.kind,
        "ref_id": rec.ref_id,
        "hash": hex_encode(&rec.hash),
        "payload": serde_json::from_slice::<serde_json::Value>(&rec.payload).unwrap_or(serde_json::Value::Null),
        "created_at": rec.created_at,
        "finality": "local",
        "note": "Anchored in ByeBut Chain L1 state DB (single-node ledger). Hash is recomput-able via GET /anchor/verify/{hash}.",
    })
}

#[actix_web::post("/anchor")]
async fn anchor_create(
    state: web::Data<Arc<BlockchainL1State>>,
    req: web::Json<AnchorCreateReq>,
) -> impl Responder {
    let kind = req.kind.trim();
    let ref_id = req.ref_id.trim();
    if kind.is_empty() || kind.len() > 64 || ref_id.is_empty() || ref_id.len() > 256 {
        return bad_req("kind (1-64 chars) and ref_id (1-256 chars) are required");
    }
    if !kind
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return bad_req("kind may only contain [a-zA-Z0-9_-]");
    }
    let payload_bytes = match serde_json::to_vec(&req.payload) {
        Ok(b) => b,
        Err(e) => return bad_req(format!("payload serialization failed: {}", e)),
    };
    if payload_bytes.len() > 256 * 1024 {
        return bad_req("payload exceeds 256KB limit");
    }
    match state
        .state_db
        .insert_attestation(kind, ref_id, &payload_bytes)
    {
        Ok(rec) => HttpResponse::Ok().json(serde_json::json!({
            "anchored": true,
            "attestation": attestation_json(&rec),
        })),
        Err(e) => err_json(e),
    }
}

#[actix_web::get("/anchor/{kind}/{ref_id}")]
async fn anchor_get(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<(String, String)>,
) -> impl Responder {
    let (kind, ref_id) = path.into_inner();
    match state.state_db.get_attestations(&kind, &ref_id) {
        Ok(records) => HttpResponse::Ok().json(serde_json::json!({
            "kind": kind,
            "ref_id": ref_id,
            "count": records.len(),
            "attestations": records.iter().map(attestation_json).collect::<Vec<_>>(),
        })),
        Err(e) => err_json(e),
    }
}

#[actix_web::get("/anchor/verify/{hash}")]
async fn anchor_verify(
    state: web::Data<Arc<BlockchainL1State>>,
    path: web::Path<String>,
) -> impl Responder {
    let hash_hex = path.into_inner();
    match state.state_db.get_attestation_by_hash(&hash_hex) {
        Ok(Some(rec)) => {
            // Recompute hash from stored fields — proof the record wasn't tampered
            let recomputed = crate::modules::blockchain::state_db::attestation_hash(
                &rec.kind,
                &rec.ref_id,
                &rec.payload,
            );
            let valid = recomputed == rec.hash;
            HttpResponse::Ok().json(serde_json::json!({
                "valid": valid,
                "attestation": attestation_json(&rec),
            }))
        }
        Ok(None) => HttpResponse::NotFound().json(serde_json::json!({
            "error": "attestation_not_found",
            "hash": hash_hex,
        })),
        Err(e) => bad_req(e.to_string()),
    }
}

pub fn configure_blockchain_l1_routes(cfg: &mut web::ServiceConfig) {
    cfg.service(get_value_anchor_index)
        .service(abi_encode)
        .service(abi_decode)
        .service(abi_selector)
        .service(abi_parse_event)
        // Atomic swaps
        .service(swap_initiate)
        .service(swap_list)
        .service(swap_stats)
        .service(swap_get)
        .service(swap_claim)
        .service(swap_refund)
        // Carbon marketplace
        .service(marketplace_bid)
        .service(marketplace_ask)
        .service(marketplace_cancel)
        .service(marketplace_orders)
        .service(marketplace_trades)
        // DHT
        .service(dht_put)
        .service(dht_get)
        .service(dht_stats)
        // DAO
        .service(dao_register_member)
        .service(dao_create_proposal)
        .service(dao_active_proposals)
        .service(dao_vote)
        .service(dao_execute)
        .service(dao_finalize)
        .service(dao_proposal_votes)
        // Rollups
        .service(rollup_create_tx)
        .service(rollup_submit_batch)
        .service(rollup_list_batches)
        .service(rollup_commit)
        .service(rollup_finalize)
        .service(rollup_stats)
        // Permissionless validators
        .service(validator_register)
        .service(validator_unbond)
        .service(validator_slash)
        .service(validator_list)
        .service(validator_stats)
        // Solana bridge
        .service(solana_lock)
        .service(solana_unlock)
        .service(solana_mint)
        .service(solana_burn)
        .service(solana_pending)
        .service(solana_stats)
        .service(solana_pause)
        .service(solana_resume)
        // Staking
        .service(staking_stake)
        .service(staking_unstake)
        .service(staking_withdraw)
        .service(staking_total)
        .service(staking_apy)
        .service(staking_by_address)
        // Bug bounty
        .service(bounty_report)
        .service(bounty_validate)
        .service(bounty_stats)
        .service(bounty_reports)
        .service(bounty_get)
        // HSM
        .service(hsm_connect)
        .service(hsm_disconnect)
        .service(hsm_generate_key)
        .service(hsm_sign)
        .service(hsm_verify)
        .service(hsm_list_keys)
        .service(hsm_stats)
        // MPC
        .service(mpc_dkg)
        .service(mpc_sign)
        .service(mpc_list_keys)
        .service(mpc_stats)
        .service(mpc_dkg_frost)
        .service(mpc_sign_frost)
        .service(mpc_verify_frost)
        // Formal verification
        .service(formal_verify)
        .service(formal_verify_types)
        // Solidity compiler
        .service(solidity_compile)
        .service(solidity_gas)
        // SPV
        .service(spv_verify_proof)
        .service(spv_verify_header)
        .service(spv_verify_tx)
        .service(spv_generate_proof)
        .service(spv_cache_stats)
        // SVM
        .service(svm_execute)
        .service(svm_simulate)
        .service(svm_deploy)
        .service(svm_accounts)
        .service(svm_stats)
        // WASM VM (real execution)
        .service(wasm_deploy)
        .service(wasm_execute)
        .service(wasm_state)
        // Genesis
        .service(genesis_generate)
        .service(genesis_expected_hash)
        .service(genesis_verify)
        // Attestations (generic verifiable anchors).
        // ORDER MATTERS: /anchor/verify/{hash} must be registered before
        // /anchor/{kind}/{ref_id} or "verify" matches as a dynamic kind.
        .service(anchor_create)
        .service(anchor_verify)
        .service(anchor_get);
}
