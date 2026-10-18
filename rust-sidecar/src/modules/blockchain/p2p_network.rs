//! P2P block propagation for ByeBut Chain L1.

use crate::modules::blockchain::block::Block;
use anyhow::Result;
use chrono::{DateTime, Duration as ChronoDuration, Utc};
use dashmap::DashMap;
use futures::StreamExt;
use instant::Instant;
use libp2p::{
    gossipsub::{self, IdentTopic, MessageAuthenticity},
    identity,
    multiaddr::Protocol,
    noise, ping,
    swarm::{NetworkBehaviour, SwarmEvent},
    tcp, yamux, Multiaddr, PeerId, Swarm, SwarmBuilder,
};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::{
    collections::HashSet,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    time::Duration,
};
use thiserror::Error;
use tokio::sync::mpsc;
use tracing::{error, info, warn};

const BLOCK_TOPIC: &str = "byebut/blocks/1";
const BLOCK_CHANNEL_CAPACITY: usize = 10_000;
const COMMAND_CHANNEL_CAPACITY: usize = 128;
const HEARTBEAT_INTERVAL: Duration = Duration::from_secs(10);
const GOSSIP_HEARTBEAT_INTERVAL: Duration = Duration::from_millis(100);

#[derive(NetworkBehaviour)]
#[behaviour(to_swarm = "P2PBehaviourEvent")]
struct P2PBehaviour {
    gossipsub: gossipsub::Behaviour,
    ping: ping::Behaviour,
}

enum P2PBehaviourEvent {
    Gossipsub(gossipsub::Event),
    Ping(ping::Event),
}

impl From<gossipsub::Event> for P2PBehaviourEvent {
    fn from(event: gossipsub::Event) -> Self {
        Self::Gossipsub(event)
    }
}

impl From<ping::Event> for P2PBehaviourEvent {
    fn from(event: ping::Event) -> Self {
        Self::Ping(event)
    }
}

enum NetworkCommand {
    Subscribe(String),
}

#[derive(Debug, Error)]
pub enum P2PError {
    #[error("Swarm error: {0}")]
    SwarmError(String),
    #[error("Network error: {0}")]
    NetworkError(String),
    #[error("Rate limit exceeded for peer {peer_id}: {reason}")]
    RateLimitExceeded { peer_id: String, reason: String },
    #[error("Peer blacklisted: {peer_id}")]
    PeerBlacklisted { peer_id: String },
    #[error("Configuration error: {0}")]
    ConfigError(String),
    #[error("Serialization error: {0}")]
    SerializationError(String),
    #[error("Connection error: {0}")]
    ConnectionError(String),
    #[error("Block integrity validation failed: {0}")]
    BlockValidationError(String),
    #[error("P2P queue is full; block was not accepted")]
    Backpressure,
    #[error("P2P network has not been started")]
    NotStarted,
}

#[derive(Clone, Debug)]
pub struct PeerInfo {
    pub peer_id: PeerId,
    pub addresses: Vec<Multiaddr>,
    pub reputation_score: i32,
    pub spam_count: u32,
    pub last_block_time: Instant,
    pub blocks_received_per_sec: f64,
    pub last_seen: DateTime<Utc>,
    pub is_validator: bool,
    pub blacklisted_until: Option<DateTime<Utc>>,
    pub latency_ms: u64,
}

#[derive(Clone, Debug)]
pub struct PeerRateLimit {
    pub peer_id: PeerId,
    pub blocks_received: u32,
    pub last_reset: Instant,
    pub spam_score: u32,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct NetworkStats {
    pub connected_peers: usize,
    pub total_blocks_gossiped: u64,
    pub messages_per_sec: f64,
    pub average_peer_latency_ms: f64,
    pub blacklisted_peers: usize,
}

#[derive(Clone, Debug)]
pub struct P2PConfig {
    pub local_peer_id: PeerId,
    pub local_keypair: identity::Keypair,
    pub listen_addrs: Vec<Multiaddr>,
    pub bootstrap_peers: Vec<(PeerId, Vec<Multiaddr>)>,
    pub max_peers: usize,
    pub max_block_size_bytes: usize,
    pub block_rate_limit_per_peer: u32,
    pub global_rate_limit: u32,
    pub peer_spam_threshold: u32,
    pub blacklist_duration_secs: u64,
    pub target_peers: usize,
    pub peer_discovery_interval_secs: u64,
}

impl Default for P2PConfig {
    fn default() -> Self {
        let local_keypair = identity::Keypair::generate_ed25519();
        Self {
            local_peer_id: local_keypair.public().to_peer_id(),
            local_keypair,
            listen_addrs: vec!["/ip4/127.0.0.1/tcp/0".parse().expect("valid TCP multiaddr")],
            bootstrap_peers: Vec::new(),
            max_peers: 50,
            max_block_size_bytes: 4 * 1024 * 1024,
            block_rate_limit_per_peer: 100,
            global_rate_limit: 10_000,
            peer_spam_threshold: 100,
            blacklist_duration_secs: 300,
            target_peers: 10,
            peer_discovery_interval_secs: 30,
        }
    }
}

struct GlobalRateWindow {
    period_started: Instant,
    blocks_received: u32,
}

pub struct P2PNetwork {
    local_peer_id: PeerId,
    peers: Arc<DashMap<PeerId, PeerInfo>>,
    rate_limits: Arc<DashMap<PeerId, PeerRateLimit>>,
    blacklist: Arc<DashMap<PeerId, DateTime<Utc>>>,
    stats: Arc<Mutex<NetworkStats>>,
    config: P2PConfig,
    block_sender: mpsc::Sender<Vec<u8>>,
    block_receiver: Option<mpsc::Receiver<Vec<u8>>>,
    incoming_block_sender: mpsc::Sender<Block>,
    incoming_block_receiver: Option<mpsc::Receiver<Block>>,
    command_sender: mpsc::Sender<NetworkCommand>,
    command_receiver: Option<mpsc::Receiver<NetworkCommand>>,
    swarm: Option<Swarm<P2PBehaviour>>,
    subscriptions: HashSet<String>,
    listen_addresses: Arc<DashMap<Multiaddr, ()>>,
    global_rate: Arc<Mutex<GlobalRateWindow>>,
    message_count: Arc<AtomicU64>,
}

impl P2PNetwork {
    pub async fn new(config: P2PConfig) -> Result<Self> {
        if config.local_peer_id != config.local_keypair.public().to_peer_id() {
            return Err(P2PError::ConfigError(
                "local_peer_id must match the peer ID derived from local_keypair".to_string(),
            )
            .into());
        }
        if config.max_peers == 0
            || config.max_block_size_bytes == 0
            || config.block_rate_limit_per_peer == 0
            || config.global_rate_limit == 0
        {
            return Err(P2PError::ConfigError(
                "peer, block-size, and rate limits must be greater than zero".to_string(),
            )
            .into());
        }

        let local_peer_id = config.local_peer_id;
        let gossip_config = gossipsub::ConfigBuilder::default()
            .heartbeat_interval(GOSSIP_HEARTBEAT_INTERVAL)
            .max_transmit_size(config.max_block_size_bytes)
            .build()
            .map_err(|error| P2PError::ConfigError(error.to_string()))?;
        let gossipsub = gossipsub::Behaviour::new(
            MessageAuthenticity::Signed(config.local_keypair.clone()),
            gossip_config,
        )
        .map_err(|error| P2PError::NetworkError(error.to_string()))?;
        let behaviour = P2PBehaviour {
            gossipsub,
            ping: ping::Behaviour::new(ping::Config::new().with_interval(HEARTBEAT_INTERVAL)),
        };
        let swarm = SwarmBuilder::with_existing_identity(config.local_keypair.clone())
            .with_tokio()
            .with_tcp(
                tcp::Config::default(),
                noise::Config::new,
                yamux::Config::default,
            )?
            .with_behaviour(|_| behaviour)?
            .with_swarm_config(|config| {
                config.with_idle_connection_timeout(Duration::from_secs(30))
            })
            .build();

        let (block_sender, block_receiver) = mpsc::channel(BLOCK_CHANNEL_CAPACITY);
        let (incoming_block_sender, incoming_block_receiver) =
            mpsc::channel(BLOCK_CHANNEL_CAPACITY);
        let (command_sender, command_receiver) = mpsc::channel(COMMAND_CHANNEL_CAPACITY);
        let mut network = Self {
            local_peer_id,
            peers: Arc::new(DashMap::new()),
            rate_limits: Arc::new(DashMap::new()),
            blacklist: Arc::new(DashMap::new()),
            stats: Arc::new(Mutex::new(NetworkStats {
                connected_peers: 0,
                total_blocks_gossiped: 0,
                messages_per_sec: 0.0,
                average_peer_latency_ms: 0.0,
                blacklisted_peers: 0,
            })),
            config,
            block_sender,
            block_receiver: Some(block_receiver),
            incoming_block_sender,
            incoming_block_receiver: Some(incoming_block_receiver),
            command_sender,
            command_receiver: Some(command_receiver),
            swarm: Some(swarm),
            subscriptions: HashSet::new(),
            listen_addresses: Arc::new(DashMap::new()),
            global_rate: Arc::new(Mutex::new(GlobalRateWindow {
                period_started: Instant::now(),
                blocks_received: 0,
            })),
            message_count: Arc::new(AtomicU64::new(0)),
        };
        network.subscribe_topic(BLOCK_TOPIC)?;
        info!("Initialized P2P network for peer {local_peer_id}");
        Ok(network)
    }

    /// Start listening, dial configured bootstrap addresses, then run the swarm in a Tokio task.
    pub async fn start(&mut self) -> Result<()> {
        let mut swarm = self.swarm.take().ok_or(P2PError::NotStarted)?;
        for address in &self.config.listen_addrs {
            swarm
                .listen_on(address.clone())
                .map_err(|error| P2PError::ConnectionError(error.to_string()))?;
        }
        for (peer_id, addresses) in &self.config.bootstrap_peers {
            for address in addresses {
                let mut address = address.clone();
                if !matches!(address.iter().last(), Some(Protocol::P2p(_))) {
                    address.push(Protocol::P2p((*peer_id).into()));
                }
                swarm
                    .dial(address)
                    .map_err(|error| P2PError::ConnectionError(error.to_string()))?;
            }
        }

        let block_receiver = self.block_receiver.take().ok_or(P2PError::NotStarted)?;
        let command_receiver = self.command_receiver.take().ok_or(P2PError::NotStarted)?;
        let args = EventLoopArgs {
            swarm,
            block_receiver,
            command_receiver,
            incoming_block_sender: self.incoming_block_sender.clone(),
            peers: Arc::clone(&self.peers),
            rate_limits: Arc::clone(&self.rate_limits),
            blacklist: Arc::clone(&self.blacklist),
            stats: Arc::clone(&self.stats),
            config: self.config.clone(),
            global_rate: Arc::clone(&self.global_rate),
            message_count: Arc::clone(&self.message_count),
            listen_addresses: Arc::clone(&self.listen_addresses),
        };
        tokio::spawn(async move {
            if let Err(error) = run_event_loop(args).await {
                error!(error = %error, "P2P event loop stopped");
            }
        });
        Ok(())
    }

    pub fn subscribe_topic(&mut self, topic: &str) -> Result<()> {
        if topic.trim().is_empty() {
            return Err(P2PError::ConfigError("gossip topic cannot be empty".to_string()).into());
        }
        if !self.subscriptions.insert(topic.to_string()) {
            return Ok(());
        }

        if let Some(swarm) = &mut self.swarm {
            swarm
                .behaviour_mut()
                .gossipsub
                .subscribe(&IdentTopic::new(topic))
                .map_err(|error| P2PError::NetworkError(error.to_string()))?;
        } else {
            self.command_sender
                .try_send(NetworkCommand::Subscribe(topic.to_string()))
                .map_err(|_| P2PError::Backpressure)?;
        }
        Ok(())
    }

    /// Queue an integrity-checked block for gossip. A full queue fails immediately.
    pub async fn publish_block(&mut self, block: &Block) -> Result<()> {
        if self.swarm.is_some() {
            return Err(P2PError::NotStarted.into());
        }
        block
            .validate()
            .map_err(|error| P2PError::BlockValidationError(error.to_string()))?;
        let encoded = block
            .to_bincode()
            .map_err(|error| P2PError::SerializationError(error.to_string()))?;
        if encoded.len() > self.config.max_block_size_bytes {
            return Err(P2PError::SerializationError(format!(
                "block is {} bytes; maximum is {} bytes",
                encoded.len(),
                self.config.max_block_size_bytes
            ))
            .into());
        }
        self.block_sender
            .try_send(encoded)
            .map_err(|error| match error {
                mpsc::error::TrySendError::Full(_) => P2PError::Backpressure,
                mpsc::error::TrySendError::Closed(_) => {
                    P2PError::NetworkError("P2P event loop is no longer available".to_string())
                }
            })?;
        Ok(())
    }

    /// Validate block structure and committed Merkle roots, then enqueue it for consensus.
    /// This does not authenticate validator signatures; consumers must treat it as a candidate.
    pub async fn handle_incoming_block(&self, block: Block) -> Result<()> {
        block
            .validate()
            .map_err(|error| P2PError::BlockValidationError(error.to_string()))?;
        self.incoming_block_sender
            .try_send(block)
            .map_err(|error| match error {
                mpsc::error::TrySendError::Full(_) => P2PError::Backpressure,
                mpsc::error::TrySendError::Closed(_) => P2PError::NetworkError(
                    "consensus candidate receiver has been dropped".to_string(),
                ),
            })?;
        Ok(())
    }

    /// Transfer the single-consumer queue for integrity-checked candidate blocks to consensus.
    pub fn take_incoming_blocks(&mut self) -> Result<mpsc::Receiver<Block>> {
        self.incoming_block_receiver.take().ok_or_else(|| {
            P2PError::ConfigError("incoming block receiver already taken".to_string()).into()
        })
    }

    pub fn local_peer_id(&self) -> PeerId {
        self.local_peer_id
    }

    pub fn get_listen_addresses(&self) -> Vec<Multiaddr> {
        self.listen_addresses
            .iter()
            .map(|address| address.key().clone())
            .collect()
    }

    pub fn connected_peer_count(&self) -> usize {
        self.peers.len()
    }

    pub fn get_connected_peers(&self) -> Vec<PeerInfo> {
        self.peers
            .iter()
            .map(|entry| entry.value().clone())
            .collect()
    }

    pub fn get_validators(&self) -> Vec<PeerInfo> {
        self.peers
            .iter()
            .filter(|entry| entry.value().is_validator)
            .map(|entry| entry.value().clone())
            .collect()
    }

    pub fn get_stats(&self) -> NetworkStats {
        self.stats.lock().clone()
    }

    pub fn is_blacklisted(&self, peer_id: &PeerId) -> bool {
        self.blacklist
            .get(peer_id)
            .is_some_and(|until| *until > Utc::now())
    }

    pub async fn learn_and_configure_from_roadmap(
        &mut self,
        roadmap_learner: &crate::modules::roadmap_auto_learner::RoadmapAutoLearner,
    ) -> std::result::Result<
        crate::modules::neural_learning_types::RoadmapGuidance,
        crate::modules::neural_learning_types::LearningError,
    > {
        let context = crate::modules::neural_learning_types::RoadmapContext {
            roadmap_id: "blockchain-roadmap".to_string(),
            current_step: "p2p-network".to_string(),
            completed_steps: vec!["setup".to_string(), "consensus-engine".to_string()],
            pending_steps: vec!["block-structure".to_string()],
            execution_metrics: std::collections::HashMap::new(),
            last_execution_result: None,
        };

        let guidance = roadmap_learner
            .ask_roadmap_guidance("blockchain-roadmap", "p2p-network", &context)
            .await?;
        info!(
            "[P2PNetwork] Roadmap guidance received: step={}, next_steps={:?}, confidence={:.2}",
            guidance.current_step, guidance.next_steps, guidance.confidence
        );
        Ok(guidance)
    }
}

struct EventLoopArgs {
    swarm: Swarm<P2PBehaviour>,
    block_receiver: mpsc::Receiver<Vec<u8>>,
    command_receiver: mpsc::Receiver<NetworkCommand>,
    incoming_block_sender: mpsc::Sender<Block>,
    peers: Arc<DashMap<PeerId, PeerInfo>>,
    rate_limits: Arc<DashMap<PeerId, PeerRateLimit>>,
    blacklist: Arc<DashMap<PeerId, DateTime<Utc>>>,
    stats: Arc<Mutex<NetworkStats>>,
    config: P2PConfig,
    global_rate: Arc<Mutex<GlobalRateWindow>>,
    message_count: Arc<AtomicU64>,
    listen_addresses: Arc<DashMap<Multiaddr, ()>>,
}

async fn run_event_loop(mut args: EventLoopArgs) -> Result<()> {
    let mut heartbeat = tokio::time::interval(HEARTBEAT_INTERVAL);
    heartbeat.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    heartbeat.tick().await;
    let mut blocks_open = true;
    let mut commands_open = true;

    loop {
        tokio::select! {
            encoded = args.block_receiver.recv(), if blocks_open => {
                match encoded {
                    Some(encoded) => {
                        let topic = IdentTopic::new(BLOCK_TOPIC);
                        match args.swarm.behaviour_mut().gossipsub.publish(topic, encoded) {
                            Ok(_) => {
                                args.stats.lock().total_blocks_gossiped += 1;
                            }
                            Err(error) => warn!(error = %error, "Block gossip publish failed"),
                        }
                    }
                    None => blocks_open = false,
                }
            }
            command = args.command_receiver.recv(), if commands_open => {
                match command {
                    Some(NetworkCommand::Subscribe(topic)) => {
                        if let Err(error) = args.swarm.behaviour_mut().gossipsub.subscribe(&IdentTopic::new(topic)) {
                            warn!(error = %error, "Gossip topic subscription failed");
                        }
                    }
                    None => commands_open = false,
                }
            }
            event = args.swarm.select_next_some() => {
                handle_swarm_event(event, &mut args).await;
            }
            _ = heartbeat.tick() => {
                refresh_network_stats(&args);
            }
        }

        if !blocks_open && !commands_open {
            break;
        }
    }
    Ok(())
}

async fn handle_swarm_event(event: SwarmEvent<P2PBehaviourEvent>, args: &mut EventLoopArgs) {
    match event {
        SwarmEvent::NewListenAddr { address, .. } => {
            info!(%address, "P2P listening");
            args.listen_addresses.insert(address, ());
        }
        SwarmEvent::ExpiredListenAddr { address, .. } => {
            args.listen_addresses.remove(&address);
        }
        SwarmEvent::ConnectionEstablished {
            peer_id, endpoint, ..
        } => {
            if peer_id == args.config.local_peer_id {
                return;
            }
            if !args.peers.contains_key(&peer_id) && args.peers.len() >= args.config.max_peers {
                let _ = args.swarm.disconnect_peer_id(peer_id);
                return;
            }
            let address = endpoint.get_remote_address().clone();
            args.peers
                .entry(peer_id)
                .and_modify(|peer| {
                    if !peer.addresses.contains(&address) {
                        peer.addresses.push(address.clone());
                    }
                    peer.last_seen = Utc::now();
                })
                .or_insert_with(|| new_peer_info(peer_id, address));
            info!(%peer_id, "P2P peer connected");
        }
        SwarmEvent::ConnectionClosed {
            peer_id,
            cause,
            num_established,
            ..
        } => {
            info!(%peer_id, ?cause, num_established, "P2P peer disconnected");
            args.peers.remove(&peer_id);
            args.rate_limits.remove(&peer_id);
        }
        SwarmEvent::Behaviour(P2PBehaviourEvent::Ping(event)) => {
            if let Ok(latency) = event.result {
                if let Some(mut peer) = args.peers.get_mut(&event.peer) {
                    peer.latency_ms = latency.as_millis().min(u64::MAX as u128) as u64;
                    peer.last_seen = Utc::now();
                }
            }
        }
        SwarmEvent::Behaviour(P2PBehaviourEvent::Gossipsub(gossipsub::Event::Message {
            propagation_source,
            message,
            ..
        })) => {
            args.message_count.fetch_add(1, Ordering::Relaxed);
            if is_blacklisted(&args.blacklist, &propagation_source) {
                let _ = args.swarm.disconnect_peer_id(propagation_source);
                return;
            }
            if !check_rate_limit(
                &args.global_rate,
                &args.rate_limits,
                propagation_source,
                &args.config,
            ) {
                record_spam(args, propagation_source, "block rate limit exceeded");
                return;
            }
            if message.data.len() > args.config.max_block_size_bytes {
                record_spam(args, propagation_source, "block exceeds maximum size");
                return;
            }
            let block = match Block::from_bincode(&message.data) {
                Ok(block) => block,
                Err(error) => {
                    record_spam(
                        args,
                        propagation_source,
                        &format!("invalid block encoding: {error}"),
                    );
                    return;
                }
            };
            if let Err(error) = block.validate() {
                record_spam(
                    args,
                    propagation_source,
                    &format!("block integrity check failed: {error}"),
                );
                return;
            }
            if let Err(error) = args.incoming_block_sender.try_send(block) {
                warn!(peer_id = %propagation_source, %error, "Consensus candidate queue is full; dropping block");
                return;
            }
            if let Some(mut peer) = args.peers.get_mut(&propagation_source) {
                peer.last_block_time = Instant::now();
                peer.last_seen = Utc::now();
                peer.blocks_received_per_sec += 1.0;
            }
        }
        SwarmEvent::OutgoingConnectionError { peer_id, error, .. } => {
            warn!(?peer_id, %error, "P2P outbound connection failed");
        }
        SwarmEvent::IncomingConnectionError { error, .. } => {
            warn!(%error, "P2P inbound connection failed");
        }
        _ => {}
    }
}

fn new_peer_info(peer_id: PeerId, address: Multiaddr) -> PeerInfo {
    PeerInfo {
        peer_id,
        addresses: vec![address],
        reputation_score: 0,
        spam_count: 0,
        last_block_time: Instant::now(),
        blocks_received_per_sec: 0.0,
        last_seen: Utc::now(),
        is_validator: false,
        blacklisted_until: None,
        latency_ms: 0,
    }
}

fn is_blacklisted(blacklist: &DashMap<PeerId, DateTime<Utc>>, peer_id: &PeerId) -> bool {
    blacklist
        .get(peer_id)
        .is_some_and(|until| *until > Utc::now())
}

fn check_rate_limit(
    global_rate: &Mutex<GlobalRateWindow>,
    rate_limits: &DashMap<PeerId, PeerRateLimit>,
    peer_id: PeerId,
    config: &P2PConfig,
) -> bool {
    let now = Instant::now();
    let peer_allowed = {
        let mut limit = rate_limits.entry(peer_id).or_insert_with(|| PeerRateLimit {
            peer_id,
            blocks_received: 0,
            last_reset: now,
            spam_score: 0,
        });
        if limit.last_reset.elapsed() >= Duration::from_secs(1) {
            limit.blocks_received = 0;
            limit.last_reset = now;
        }
        if limit.blocks_received >= config.block_rate_limit_per_peer {
            limit.spam_score = limit.spam_score.saturating_add(1);
            false
        } else {
            limit.blocks_received += 1;
            true
        }
    };
    if !peer_allowed {
        return false;
    }

    let mut global = global_rate.lock();
    if global.period_started.elapsed() >= Duration::from_secs(1) {
        global.period_started = now;
        global.blocks_received = 0;
    }
    if global.blocks_received >= config.global_rate_limit {
        false
    } else {
        global.blocks_received += 1;
        true
    }
}

fn record_spam(args: &mut EventLoopArgs, peer_id: PeerId, reason: &str) {
    let spam_count = args
        .peers
        .entry(peer_id)
        .and_modify(|peer| {
            peer.spam_count = peer.spam_count.saturating_add(1);
            peer.last_seen = Utc::now();
        })
        .or_insert_with(|| {
            let mut peer = new_peer_info(peer_id, Multiaddr::empty());
            peer.spam_count = 1;
            peer
        })
        .spam_count;

    if spam_count > args.config.peer_spam_threshold {
        let until =
            Utc::now() + ChronoDuration::seconds(args.config.blacklist_duration_secs as i64);
        args.blacklist.insert(peer_id, until);
        if let Some(mut peer) = args.peers.get_mut(&peer_id) {
            peer.blacklisted_until = Some(until);
            peer.reputation_score = peer.reputation_score.saturating_sub(10);
        }
        let _ = args.swarm.disconnect_peer_id(peer_id);
        warn!(%peer_id, spam_count, %until, reason, "Temporarily blacklisted noisy peer");
    } else {
        warn!(%peer_id, spam_count, reason, "Rejected peer message");
    }
}

fn refresh_network_stats(args: &EventLoopArgs) {
    let now = Utc::now();
    args.blacklist.retain(|_, until| *until > now);
    for mut peer in args.peers.iter_mut() {
        peer.blocks_received_per_sec = 0.0;
        peer.spam_count = peer.spam_count.saturating_sub(1);
        if peer.blacklisted_until.is_some_and(|until| until <= now) {
            peer.blacklisted_until = None;
        }
    }
    let latency_total: u128 = args.peers.iter().map(|peer| peer.latency_ms as u128).sum();
    let connected_peers = args.peers.len();
    let mut stats = args.stats.lock();
    stats.connected_peers = connected_peers;
    stats.blacklisted_peers = args.blacklist.len();
    stats.average_peer_latency_ms = if connected_peers == 0 {
        0.0
    } else {
        latency_total as f64 / connected_peers as f64
    };
    stats.messages_per_sec =
        args.message_count.swap(0, Ordering::Relaxed) as f64 / HEARTBEAT_INTERVAL.as_secs_f64();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn valid_block() -> Block {
        Block::builder(1, [0; 32], 0)
            .build()
            .expect("empty block has valid roots")
    }

    #[test]
    fn test_p2p_config_defaults() {
        let config = P2PConfig::default();
        assert_eq!(config.max_peers, 50);
        assert_eq!(config.block_rate_limit_per_peer, 100);
        assert_eq!(config.peer_spam_threshold, 100);
        assert_eq!(config.blacklist_duration_secs, 300);
        assert_eq!(config.target_peers, 10);
        assert_eq!(
            config.local_peer_id,
            config.local_keypair.public().to_peer_id()
        );
    }

    #[tokio::test]
    async fn test_validated_incoming_block_is_delivered_to_consensus_queue() {
        let mut network = P2PNetwork::new(P2PConfig::default())
            .await
            .expect("network initializes");
        let mut candidates = network
            .take_incoming_blocks()
            .expect("receiver is available");
        let block = valid_block();

        network
            .handle_incoming_block(block.clone())
            .await
            .expect("valid block is queued");

        assert_eq!(
            candidates
                .recv()
                .await
                .expect("candidate is delivered")
                .header
                .block_number,
            block.header.block_number
        );
    }

    #[tokio::test]
    async fn test_invalid_incoming_block_is_not_delivered() {
        let mut network = P2PNetwork::new(P2PConfig::default())
            .await
            .expect("network initializes");
        let mut candidates = network
            .take_incoming_blocks()
            .expect("receiver is available");
        let mut block = valid_block();
        block.header.transactions_root[0] ^= 0xff;

        assert!(network.handle_incoming_block(block).await.is_err());
        assert!(matches!(
            candidates.try_recv(),
            Err(mpsc::error::TryRecvError::Empty)
        ));
    }

    #[tokio::test]
    async fn test_publish_requires_started_network() {
        let mut network = P2PNetwork::new(P2PConfig::default())
            .await
            .expect("network initializes");
        assert!(network.publish_block(&valid_block()).await.is_err());
    }

    #[tokio::test(flavor = "multi_thread", worker_threads = 2)]
    async fn test_two_nodes_gossip_block_to_consensus_candidate_queue() {
        let mut publisher = P2PNetwork::new(P2PConfig::default())
            .await
            .expect("publisher initializes");
        publisher.start().await.expect("publisher starts");
        let listen_address = tokio::time::timeout(Duration::from_secs(5), async {
            loop {
                if let Some(address) = publisher.get_listen_addresses().into_iter().next() {
                    break address;
                }
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .expect("publisher listener becomes ready");

        let mut subscriber_config = P2PConfig::default();
        subscriber_config
            .bootstrap_peers
            .push((publisher.local_peer_id(), vec![listen_address]));
        let mut subscriber = P2PNetwork::new(subscriber_config)
            .await
            .expect("subscriber initializes");
        let mut candidates = subscriber
            .take_incoming_blocks()
            .expect("consensus receiver is available");
        subscriber.start().await.expect("subscriber starts");

        let connected = tokio::time::timeout(Duration::from_secs(15), async {
            while publisher.connected_peer_count() == 0 || subscriber.connected_peer_count() == 0 {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
            tokio::time::sleep(Duration::from_millis(500)).await;
        })
        .await;
        assert!(
            connected.is_ok(),
            "nodes failed to connect: publisher={} count={} addresses={:?}, subscriber={} count={} peers={:?}",
            publisher.local_peer_id(),
            publisher.connected_peer_count(),
            publisher.get_listen_addresses(),
            subscriber.local_peer_id(),
            subscriber.connected_peer_count(),
            subscriber.get_connected_peers()
        );

        let expected = valid_block();
        publisher
            .publish_block(&expected)
            .await
            .expect("publisher accepts block");
        let received = tokio::time::timeout(Duration::from_secs(5), candidates.recv())
            .await
            .expect("gossiped block reaches candidate queue")
            .expect("candidate channel remains open");
        assert_eq!(received.header.block_number, expected.header.block_number);
    }
}
